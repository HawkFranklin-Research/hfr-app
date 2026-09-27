import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch
} from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { db, storage } from '../config/firebase'

export const ADMIN_EMAILS = [
  'admin@hawkfranklin.in',
  'vatsal@hawkfranklin.in',
  'admin@hawkfranklin.org'
]

export const VERIFICATION_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected'
}

const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024

export function isAdminEmail(email) {
  return ADMIN_EMAILS.includes(String(email || '').toLowerCase())
}

export function normalizeVerificationStatus(profile) {
  if (!profile) return null
  const status = String(profile.verificationStatus || '').toLowerCase()
  if (status === VERIFICATION_STATUS.APPROVED || profile.isVerified === true) return VERIFICATION_STATUS.APPROVED
  if (status === VERIFICATION_STATUS.REJECTED) return VERIFICATION_STATUS.REJECTED
  if (status === VERIFICATION_STATUS.PENDING || profile.activeApplicationId) return VERIFICATION_STATUS.PENDING
  return profile.uid ? VERIFICATION_STATUS.PENDING : null
}

export function isApprovedClinician(profile) {
  return normalizeVerificationStatus(profile) === VERIFICATION_STATUS.APPROVED
}

export function displayNameForProfile(profile, fallback = 'Clinician') {
  return profile?.fullName || profile?.displayName || profile?.email || fallback
}

function safeFileName(name) {
  return String(name || 'credential')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120) || 'credential'
}

function validateCredentialFile(file) {
  if (!file) throw new Error('Credential document is required.')
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error('Credential file must be under 15MB.')
  const type = String(file.type || '').toLowerCase()
  if (!(type.startsWith('image/') || type === 'application/pdf')) {
    throw new Error('Credential must be a PDF or image file.')
  }
}

async function nextAttemptNumber(uid) {
  const applicationsQuery = query(
    collection(db, 'clinicianApplications'),
    where('uid', '==', uid)
  )
  const snapshot = await getDocs(applicationsQuery)
  return snapshot.docs.reduce((maxAttempt, docSnap) => {
    const attempt = Number(docSnap.data()?.attemptNumber || 0)
    return Math.max(maxAttempt, attempt)
  }, 0) + 1
}

export async function submitClinicianApplication({ user, email, profile, file }) {
  const uid = user?.uid
  if (!uid) throw new Error('Authentication is required before submitting credentials.')
  validateCredentialFile(file)

  const normalizedEmail = user?.email || email
  const attemptNumber = await nextAttemptNumber(uid)
  const applicationRef = doc(collection(db, 'clinicianApplications'))
  const documentRef = doc(collection(db, 'clinicianApplications', applicationRef.id, 'documents'))
  const filename = safeFileName(file.name)
  const storagePath = `clinician-applications/${uid}/${applicationRef.id}/${documentRef.id}_${filename}`
  const uploadedAtIso = new Date().toISOString()

  await uploadBytes(ref(storage, storagePath), file, {
    contentType: file.type || 'application/octet-stream'
  })

  const documentPayload = {
    id: documentRef.id,
    uid,
    applicationId: applicationRef.id,
    documentType: 'credential',
    fileName: filename,
    storagePath,
    contentType: file.type || 'application/octet-stream',
    size: file.size,
    uploadedAt: serverTimestamp()
  }
  const applicationDocumentPayload = {
    ...documentPayload,
    uploadedAt: uploadedAtIso
  }

  const applicationPayload = {
    id: applicationRef.id,
    uid,
    email: normalizedEmail,
    fullName: profile.fullName,
    age: Number(profile.age) || null,
    phone: profile.phone,
    qualification: profile.qualification,
    isDoctor: profile.isDoctor,
    affiliation: profile.affiliation || '',
    status: VERIFICATION_STATUS.PENDING,
    attemptNumber,
    documentIds: [documentRef.id],
    documents: [applicationDocumentPayload],
    submittedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    reviewedAt: null,
    reviewedBy: null,
    rejectionReason: null,
    supersededByApplicationId: null
  }

  const userPayload = {
    uid,
    email: normalizedEmail,
    fullName: profile.fullName,
    age: String(profile.age || ''),
    phone: profile.phone,
    qualification: profile.qualification,
    isDoctor: profile.isDoctor,
    affiliation: profile.affiliation || '',
    role: isAdminEmail(normalizedEmail) ? 'admin' : 'clinician',
    verificationStatus: VERIFICATION_STATUS.PENDING,
    isVerified: false,
    activeApplicationId: applicationRef.id,
    rejectionReason: null,
    certificateUrl: storagePath,
    caseCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }

  const batch = writeBatch(db)
  batch.set(applicationRef, applicationPayload)
  batch.set(documentRef, documentPayload)
  batch.set(doc(db, 'users', uid), userPayload, { merge: true })
  await batch.commit()

  return {
    id: applicationRef.id,
    ...applicationPayload,
    documents: [documentPayload]
  }
}

export async function listApplications() {
  const snapshot = await getDocs(query(
    collection(db, 'clinicianApplications'),
    orderBy('submittedAt', 'desc')
  ))
  return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
}

export async function listResponses() {
  const snapshot = await getDocs(collection(db, 'responses'))
  return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
}

export async function listResponseRevisions() {
  const snapshot = await getDocs(collection(db, 'responseRevisions'))
  return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
}

export async function listAuditLogs() {
  const snapshot = await getDocs(query(
    collection(db, 'adminAuditLogs'),
    orderBy('createdAt', 'desc')
  ))
  return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
}

export async function listUsers() {
  const snapshot = await getDocs(collection(db, 'users'))
  return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
}

export async function reviewClinicianApplication({ application, action, reason, adminUser }) {
  if (!application?.id || !application?.uid) throw new Error('Missing application metadata.')
  const approved = action === 'approve'
  const rejected = action === 'reject'
  if (!approved && !rejected) throw new Error('Review action must be approve or reject.')
  if (rejected && !String(reason || '').trim()) throw new Error('A rejection reason is required.')

  const status = approved ? VERIFICATION_STATUS.APPROVED : VERIFICATION_STATUS.REJECTED
  const reviewPayload = {
    status,
    reviewedAt: serverTimestamp(),
    reviewedBy: adminUser?.uid || adminUser?.email || 'admin',
    updatedAt: serverTimestamp(),
    rejectionReason: rejected ? String(reason).trim() : null
  }

  const userReviewPayload = {
    verificationStatus: status,
    isVerified: approved,
    role: 'clinician',
    updatedAt: serverTimestamp(),
    rejectionReason: rejected ? String(reason).trim() : null,
    approvedAt: approved ? serverTimestamp() : null,
    approvedBy: approved ? (adminUser?.uid || adminUser?.email || 'admin') : null,
    rejectedAt: rejected ? serverTimestamp() : null,
    rejectedBy: rejected ? (adminUser?.uid || adminUser?.email || 'admin') : null
  }

  const batch = writeBatch(db)
  const auditRef = doc(collection(db, 'adminAuditLogs'))
  batch.update(doc(db, 'clinicianApplications', application.id), reviewPayload)
  batch.set(doc(db, 'users', application.uid), userReviewPayload, { merge: true })
  batch.set(auditRef, {
    actorUid: adminUser?.uid || null,
    actorEmail: adminUser?.email || null,
    action: approved ? 'approve_application' : 'reject_application',
    targetUid: application.uid,
    applicationId: application.id,
    reason: rejected ? String(reason).trim() : null,
    createdAt: serverTimestamp()
  })
  await batch.commit()
}

export async function fetchCredentialDownloadUrl(documentMeta) {
  if (!documentMeta?.storagePath) return ''
  return getDownloadURL(ref(storage, documentMeta.storagePath))
}

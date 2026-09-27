import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const DEFAULT_PROJECT_ID = 'hfr-app-6c756'
const ADMIN_EMAILS = [
  'admin@hawkfranklin.in',
  'vatsal@hawkfranklin.in',
  'admin@hawkfranklin.org'
]

const args = new Set(process.argv.slice(2))
const commit = args.has('--commit')
const adminEmailArg = process.argv.find(arg => arg.startsWith('--admin-email='))
const adminPasswordArg = process.argv.find(arg => arg.startsWith('--admin-password='))
const adminEmail = (adminEmailArg?.split('=')[1] || process.env.HFR_ADMIN_EMAIL || 'vatsal@hawkfranklin.in').trim()
const adminPassword = adminPasswordArg?.split('=')[1] || process.env.HFR_ADMIN_PASSWORD || ''
const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || DEFAULT_PROJECT_ID

initializeApp({
  credential: applicationDefault(),
  projectId
})

const db = getFirestore()
const auth = getAuth()

function statusForUser(user) {
  const explicit = String(user.verificationStatus || '').toLowerCase()
  if (explicit === 'approved' || user.isVerified === true) return 'approved'
  if (explicit === 'rejected') return 'rejected'
  return 'pending'
}

function appIdForUser(uid) {
  return `legacy_${String(uid).replace(/[^A-Za-z0-9_-]+/g, '_')}`
}

function clean(value) {
  return value == null ? null : value
}

function legacyDocumentForUser(user, applicationId) {
  if (!user.certificateUrl) return null
  const raw = String(user.certificateUrl)
  const uploadedAt = clean(user.createdAt) || new Date()
  return {
    id: 'legacy_credential',
    uid: user.uid,
    applicationId,
    documentType: 'legacy_credential',
    fileName: 'Legacy credential',
    storagePath: raw.startsWith('clinician-applications/') ? raw : null,
    legacyUrl: raw.startsWith('http') ? raw : null,
    contentType: null,
    size: null,
    uploadedAt
  }
}

async function seedAdminUser() {
  if (!adminEmail) return
  let authUser = null
  try {
    authUser = await auth.getUserByEmail(adminEmail)
  } catch (err) {
    if (!adminPassword) {
      console.log(`[dry-run:${!commit}] Admin auth user ${adminEmail} does not exist and no password was provided.`)
      return
    }
    console.log(`${commit ? 'Creating' : 'Would create'} Firebase Auth admin user: ${adminEmail}`)
    if (commit) {
      authUser = await auth.createUser({
        email: adminEmail,
        password: adminPassword,
        emailVerified: true
      })
    }
  }

  const uid = authUser?.uid
  if (!uid) return

  const payload = {
    uid,
    email: adminEmail,
    role: 'admin',
    isAdmin: true,
    isVerified: true,
    verificationStatus: 'approved',
    updatedAt: FieldValue.serverTimestamp(),
    createdAt: FieldValue.serverTimestamp()
  }

  console.log(`${commit ? 'Upserting' : 'Would upsert'} admin user doc: users/${uid}`)
  if (commit) {
    await db.collection('users').doc(uid).set(payload, { merge: true })
    await auth.setCustomUserClaims(uid, { role: 'admin' })
  }
}

async function migrateUsers() {
  const usersSnapshot = await db.collection('users').get()
  let planned = 0
  let skippedAdmins = 0

  for (const docSnap of usersSnapshot.docs) {
    const user = { id: docSnap.id, ...docSnap.data() }
    const uid = user.uid || docSnap.id
    if (!uid) continue

    const isAdmin = ADMIN_EMAILS.includes(String(user.email || '').toLowerCase()) || user.role === 'admin' || user.isAdmin === true
    if (isAdmin) {
      skippedAdmins += 1
      continue
    }

    const applicationId = user.activeApplicationId || appIdForUser(uid)
    const appRef = db.collection('clinicianApplications').doc(applicationId)
    const appSnap = await appRef.get()
    const status = statusForUser(user)
    const documentMeta = legacyDocumentForUser({ ...user, uid }, applicationId)
    const existingApplication = appSnap.exists

    const applicationPayload = {
      id: applicationId,
      uid,
      email: user.email || null,
      fullName: user.fullName || user.displayName || '',
      age: user.age || null,
      phone: user.phone || '',
      qualification: user.qualification || '',
      isDoctor: user.isDoctor || 'yes',
      affiliation: user.affiliation || '',
      status,
      attemptNumber: user.attemptNumber || 1,
      documentIds: documentMeta ? [documentMeta.id] : [],
      documents: documentMeta ? [documentMeta] : [],
      submittedAt: clean(user.createdAt) || FieldValue.serverTimestamp(),
      createdAt: clean(user.createdAt) || FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      reviewedAt: user.verifiedAt || user.approvedAt || user.rejectedAt || null,
      reviewedBy: user.verifiedBy || user.approvedBy || user.rejectedBy || null,
      rejectionReason: user.rejectionReason || null,
      supersededByApplicationId: null,
      migratedFromLegacyUser: true
    }

    const userPayload = {
      uid,
      email: user.email || null,
      role: user.role || 'clinician',
      verificationStatus: status,
      isVerified: status === 'approved',
      activeApplicationId: applicationId,
      rejectionReason: status === 'rejected' ? (user.rejectionReason || 'Application was rejected before migration.') : null,
      updatedAt: FieldValue.serverTimestamp()
    }

    planned += 1
    console.log(`${commit ? 'Migrating' : 'Would migrate'} users/${uid} -> clinicianApplications/${applicationId}${existingApplication ? ' (merge existing)' : ''}`)

    if (!commit) continue

    await appRef.set(applicationPayload, { merge: true })
    if (documentMeta) {
      await appRef.collection('documents').doc(documentMeta.id).set(documentMeta, { merge: true })
    }
    await db.collection('users').doc(uid).set(userPayload, { merge: true })
    await db.collection('adminAuditLogs').add({
      actorUid: 'migration',
      actorEmail: adminEmail || null,
      action: 'migration_backfill_application',
      targetUid: uid,
      applicationId,
      reason: null,
      createdAt: FieldValue.serverTimestamp()
    })
  }

  console.log(`${commit ? 'Migrated' : 'Planned'} ${planned} clinician user records. Skipped ${skippedAdmins} admin records.`)
}

console.log(`Project: ${projectId}`)
console.log(`Mode: ${commit ? 'COMMIT' : 'DRY RUN'}${commit ? '' : ' (add --commit to write changes)'}`)

await seedAdminUser()
await migrateUsers()

import { addDoc, collection, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { db } from '../config/firebase'
import { normalizeVerificationStatus } from './clinicianApplications'
import { buildResponseState } from './studyState'

export function responseDocId(uid, projectId, questionId) {
  return `${uid}_${projectId}_${questionId}`
}

export async function fetchStudyResponses(uid, projectId) {
  if (!uid) return new Map()
  const [responseSnapshot, revisionSnapshot] = await Promise.all([
    getDocs(query(collection(db, 'responses'), where('uid', '==', uid))),
    getDocs(query(collection(db, 'responseRevisions'), where('uid', '==', uid)))
  ])
  const responses = responseSnapshot.docs.map(item => ({ id: item.id, ...item.data() }))
  const revisions = revisionSnapshot.docs.map(item => ({ id: item.id, ...item.data() }))
  return buildResponseState(responses, revisions, projectId)
}

export async function saveStudyResponse({ uid, currentUser, userProfile, projectId, card, index, total, answer, previous }) {
  if (previous) {
    await addDoc(collection(db, 'responseRevisions'), {
      responseId: previous.id,
      uid,
      projectId,
      questionId: card.id,
      answer,
      submittedAt: serverTimestamp()
    })
    return { revised: true, responseId: previous.id }
  }

  await setDoc(doc(db, 'responses', responseDocId(uid, projectId, card.id)), {
    uid,
    clinicianEmail: currentUser?.email || userProfile?.email || null,
    clinicianName: userProfile?.fullName || currentUser?.displayName || currentUser?.email || 'Clinician',
    verificationSnapshot: {
      status: normalizeVerificationStatus(userProfile),
      activeApplicationId: userProfile?.activeApplicationId || null,
      approvedAt: userProfile?.approvedAt || null,
      approvedBy: userProfile?.approvedBy || null
    },
    projectId,
    questionId: card.id,
    questionTitle: card.q,
    answer,
    caseOrderIndex: index,
    caseOrderTotal: total,
    clientVersion: 'react-web',
    submittedAt: serverTimestamp(),
    createdAt: serverTimestamp()
  })
  return { revised: false, responseId: responseDocId(uid, projectId, card.id) }
}

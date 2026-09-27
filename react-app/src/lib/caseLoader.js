import { collection, getDocs } from 'firebase/firestore'
import { seededShuffle } from './seededShuffle'

export function projectIdFromProject(project) {
  return typeof project === 'string' ? project : project?.id || null
}

function normalizeCase(docSnap) {
  const data = docSnap.data()
  return {
    id: docSnap.id,
    q: data.prompt,
    title: data.title || docSnap.id,
    desc: data.helper,
    image: data.imageUrl || null,
    images: data.images || [],
    options: data.options || [],
    type: data.type || 'multiple_choice',
    patientCode: data.patientCode || null
  }
}

export async function fetchQuestionnaireCases(db, projectId) {
  if (!projectId) throw new Error('A study project ID is required.')
  const querySnapshot = await getDocs(collection(db, `projects/${projectId}/questionnaire`))
  return querySnapshot.docs
    .map(normalizeCase)
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
}

export function orderCasesForUser(cases, uid, projectId) {
  return seededShuffle(cases, `${uid || 'anonymous'}:${projectId}`)
}

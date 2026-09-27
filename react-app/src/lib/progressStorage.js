const PROGRESS_VERSION = 1

function storageKey(uid, projectId) {
  return `hfr-progress:v${PROGRESS_VERSION}:${uid || 'anonymous'}:${projectId}`
}

function canUseStorage() {
  return typeof window !== 'undefined' && 'localStorage' in window
}

export function loadProgress(uid, projectId) {
  if (!canUseStorage()) return { currentIndex: 0, submittedQuestionIds: [] }

  try {
    const raw = window.localStorage.getItem(storageKey(uid, projectId))
    if (!raw) return { currentIndex: 0, submittedQuestionIds: [] }
    const parsed = JSON.parse(raw)
    return {
      currentIndex: Number.isInteger(parsed.currentIndex) ? parsed.currentIndex : 0,
      submittedQuestionIds: Array.isArray(parsed.submittedQuestionIds) ? parsed.submittedQuestionIds : []
    }
  } catch (err) {
    return { currentIndex: 0, submittedQuestionIds: [] }
  }
}

export function saveProgress(uid, projectId, progress) {
  if (!canUseStorage()) return

  const payload = {
    currentIndex: Math.max(0, progress.currentIndex || 0),
    submittedQuestionIds: Array.from(new Set(progress.submittedQuestionIds || [])),
    updatedAt: new Date().toISOString()
  }

  try {
    window.localStorage.setItem(storageKey(uid, projectId), JSON.stringify(payload))
  } catch (err) {
    // Local progress is a convenience layer; submission still persists to Firestore.
  }
}

export function clearProgress(uid, projectId) {
  if (!canUseStorage()) return

  try {
    window.localStorage.removeItem(storageKey(uid, projectId))
  } catch (err) {
    // No-op.
  }
}

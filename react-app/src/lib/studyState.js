export const MIN_STUDY_TOTAL = 90
export const MAX_STUDY_TOTAL = 105

export function isValidStudyTotal(total) {
  return Number.isFinite(total) && total >= MIN_STUDY_TOTAL && total <= MAX_STUDY_TOTAL
}

function timestampMillis(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  const millis = new Date(value).getTime()
  return Number.isFinite(millis) ? millis : 0
}

export function firstUnsubmittedIndex(cards, responses, startIndex = 0) {
  for (let index = Math.max(0, startIndex); index < cards.length; index += 1) {
    if (!responses.has(cards[index].id)) return index
  }
  return cards.length
}

export function buildResponseState(responses, revisions, projectId) {
  const byQuestionId = new Map()
  for (const response of responses) {
    if (response.projectId !== projectId || !response.questionId) continue
    const existing = byQuestionId.get(response.questionId)
    if (!existing || timestampMillis(response.submittedAt || response.createdAt) > timestampMillis(existing.submittedAt || existing.createdAt)) {
      byQuestionId.set(response.questionId, { ...response, latestAnswer: response.answer, latestAt: response.submittedAt || response.createdAt, revisionCount: 0 })
    }
  }

  for (const revision of [...revisions].sort((a, b) => timestampMillis(a.submittedAt) - timestampMillis(b.submittedAt) || String(a.id).localeCompare(String(b.id)))) {
    const response = byQuestionId.get(revision.questionId)
    if (revision.projectId !== projectId || !response || revision.responseId !== response.id) continue
    byQuestionId.set(revision.questionId, {
      ...response,
      latestAnswer: revision.answer,
      latestAt: revision.submittedAt,
      revisionCount: response.revisionCount + 1
    })
  }
  return byQuestionId
}

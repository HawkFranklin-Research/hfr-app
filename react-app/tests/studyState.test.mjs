import test from 'node:test'
import assert from 'node:assert/strict'
import { buildResponseState, firstUnsubmittedIndex, isValidStudyTotal } from '../src/lib/studyState.js'

test('submission accepts totals from 90 through 105 only', () => {
  for (const total of [89, 89.9, 105.1, 106, NaN]) assert.equal(isValidStudyTotal(total), false)
  for (const total of [90, 95, 100, 105]) assert.equal(isValidStudyTotal(total), true)
})

test('resume uses submitted server responses, including legacy random document IDs', () => {
  const cards = Array.from({ length: 5 }, (_, index) => ({ id: `case-${index + 1}` }))
  const responses = buildResponseState([
    { id: 'legacy-random-a', projectId: 'sd198_25class', questionId: 'case-1', answer: { A: 50 } },
    { id: 'legacy-random-b', projectId: 'sd198_25class', questionId: 'case-2', answer: { A: 60 } },
    { id: 'legacy-random-c', projectId: 'sd198_25class', questionId: 'case-3', answer: { A: 70 } },
    { id: 'other-study', projectId: 'derma_ai', questionId: 'case-4', answer: { A: 80 } }
  ], [], 'sd198_25class')

  assert.equal(firstUnsubmittedIndex(cards, responses), 3)
  assert.equal(firstUnsubmittedIndex(cards, responses, 4), 4)
})

test('latest matching revision becomes the displayed answer while the original stays intact', () => {
  const original = { id: 'response-1', projectId: 'sd198_25class', questionId: 'case-1', answer: { A: 25 }, submittedAt: '2026-09-01T00:00:00Z' }
  const state = buildResponseState([original], [
    { id: 'revision-2', responseId: 'response-1', projectId: 'sd198_25class', questionId: 'case-1', answer: { A: 70 }, submittedAt: '2026-09-03T00:00:00Z' },
    { id: 'revision-1', responseId: 'response-1', projectId: 'sd198_25class', questionId: 'case-1', answer: { A: 40 }, submittedAt: '2026-09-02T00:00:00Z' },
    { id: 'foreign', responseId: 'other-response', projectId: 'sd198_25class', questionId: 'case-1', answer: { A: 100 }, submittedAt: '2026-09-04T00:00:00Z' }
  ], 'sd198_25class')

  assert.deepEqual(original.answer, { A: 25 })
  assert.deepEqual(state.get('case-1').latestAnswer, { A: 70 })
  assert.equal(state.get('case-1').revisionCount, 2)
  assert.equal(firstUnsubmittedIndex([{ id: 'case-1' }], state), 1)
})

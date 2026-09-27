import React from 'react'
import { isValidStudyTotal, MAX_STUDY_TOTAL, MIN_STUDY_TOTAL } from '../../lib/studyState'

export default function StudyActionBar({
  total,
  onSubmit,
  submitting,
  isRevision,
  hasUnsavedChanges,
  revisionCount = 0,
  error,
  notice
}) {
  const valid = isValidStudyTotal(total)
  const saved = isRevision && !hasUnsavedChanges
  const label = submitting ? 'Saving' : saved ? 'Saved' : isRevision ? 'Update' : 'Submit'
  const cue = total < MIN_STUDY_TOTAL
    ? `+${MIN_STUDY_TOTAL - total}% to submit`
    : total > MAX_STUDY_TOTAL ? `-${total - MAX_STUDY_TOTAL}% to submit` : null

  const savedMessage = saved
    ? (revisionCount > 0 ? `✓ Saved (Rev. ${revisionCount})` : '✓ Recorded in database')
    : null

  const editPrompt = (isRevision && hasUnsavedChanges && valid)
    ? 'Tap Update to save revision'
    : null

  const submittingMessage = submitting ? 'Saving to database...' : null
  const displayMessage = error || submittingMessage || notice || cue || editPrompt || savedMessage
  const isSuccess = !error && !cue && (Boolean(notice) || Boolean(savedMessage))

  return (
    <div className="study-action-bar">
      {displayMessage && (
        <span
          className={`study-action-bar__message ${error ? 'study-action-bar__message--error' : ''} ${isSuccess ? 'study-action-bar__message--success' : ''}`}
          role={error ? 'alert' : 'status'}
        >
          {displayMessage}
        </span>
      )}
      <button
        type="button"
        className="study-action-bar__button"
        onClick={onSubmit}
        disabled={submitting || !valid || saved}
        aria-label={`${label} evaluation, total ${total} percent`}
        title={`Accepted total: ${MIN_STUDY_TOTAL}-${MAX_STUDY_TOTAL}%`}
      >
        <span>{label}</span>
        <strong key={total} className="study-action-bar__total">{total}%</strong>
      </button>
    </div>
  )
}


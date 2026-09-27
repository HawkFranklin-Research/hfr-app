import React, { useEffect, useLayoutEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, CheckCircle, ChevronDown, Loader2 } from 'lucide-react'
import { db, auth } from '../../config/firebase'
import { fetchQuestionnaireCases, orderCasesForUser, projectIdFromProject } from '../../lib/caseLoader'
import { preloadCaseImages, preloadImages } from '../../lib/imagePreload'
import { fetchStudyResponses, saveStudyResponse } from '../../lib/studyResponses'
import { firstUnsubmittedIndex, isValidStudyTotal } from '../../lib/studyState'
import ClinicalImageViewer from './ClinicalImageViewer'
import CasePicker from './CasePicker'
import ProbabilityScorer from './ProbabilityScorer'
import StudyActionBar from './StudyActionBar'
import './clinicalStudy.css'

function imageListForCard(card) {
  return card?.images?.length ? card.images : (card?.image ? [card.image] : [])
}

function answerForCard(card, savedAnswer) {
  return Object.fromEntries((card?.options || []).map(option => [option, Number(savedAnswer?.[option]) || 0]))
}

export default function FlashcardEngine({ project, user, userProfile = null, isVerified = false, onExit }) {
  const projectId = projectIdFromProject(project)
  const currentUser = user || auth.currentUser
  const uid = currentUser?.uid

  const [index, setIndex] = useState(0)
  const [cards, setCards] = useState([])
  const [responses, setResponses] = useState(new Map())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [submitError, setSubmitError] = useState(null)
  const [submitNotice, setSubmitNotice] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [activeImgIndex, setActiveImgIndex] = useState(0)
  const [probabilities, setProbabilities] = useState({})

  useEffect(() => {
    let isActive = true
    const fetchCases = async () => {
      setLoading(true)
      setLoadError(null)
      setCompleted(false)
      try {
        const fetchedCases = await fetchQuestionnaireCases(db, projectId)
        const orderedCases = orderCasesForUser(fetchedCases, uid, projectId)
        if (!orderedCases.length) {
          if (isActive) setLoadError('This study has no cases yet.')
          return
        }
        const savedResponses = await fetchStudyResponses(uid, projectId)
        if (!isActive) return
        const resumeIndex = firstUnsubmittedIndex(orderedCases, savedResponses)
        setResponses(savedResponses)
        setCards(orderedCases)
        setIndex(resumeIndex < orderedCases.length ? resumeIndex : 0)
        setCompleted(resumeIndex >= orderedCases.length)
      } catch (err) {
        console.error('Error fetching study:', err)
        if (isActive) setLoadError('Unable to load this study. Please check your connection and retry.')
      } finally {
        if (isActive) setLoading(false)
      }
    }
    fetchCases()
    return () => { isActive = false }
  }, [projectId, uid])

  useLayoutEffect(() => {
    setActiveImgIndex(0)
    setSubmitError(null)
    setSubmitNotice(null)
    const card = cards[index]
    setProbabilities(answerForCard(card, responses.get(card?.id)?.latestAnswer))
  }, [cards[index]?.id, projectId])

  const card = cards[index]
  const currentImages = imageListForCard(card)
  const isSd198Study = projectId === 'sd198_25class'
  const savedResponse = responses.get(card?.id)
  const totalProb = Object.values(probabilities).reduce((sum, value) => sum + value, 0)
  const savedAnswer = answerForCard(card, savedResponse?.latestAnswer)
  const hasUnsavedChanges = JSON.stringify(probabilities) !== JSON.stringify(savedAnswer)

  const selectCase = (selectedIndex) => {
    if (hasUnsavedChanges && !window.confirm('Discard unsaved score changes?')) return
    setIndex(selectedIndex)
    setCompleted(false)
    setPickerOpen(false)
  }

  const handleExit = () => {
    if (hasUnsavedChanges && !window.confirm('Discard unsaved score changes?')) return
    onExit()
  }

  const handleSubmit = async () => {
    if (!uid) return setSubmitError('Please sign in again before submitting.')
    if (!isVerified) return setSubmitError('Clinician verification is required before submitting.')
    if (!card || submitting || !isValidStudyTotal(totalProb)) return
    if (savedResponse && !hasUnsavedChanges) return setSubmitNotice('Change a score to update.')

    setSubmitting(true)
    setSubmitError(null)
    setSubmitNotice(null)
    try {
      const result = await saveStudyResponse({
        uid, currentUser, userProfile, projectId, card, index, total: cards.length,
        answer: { ...probabilities }, previous: savedResponse
      })
      const nextResponses = new Map(responses)
      const nextRevisionCount = (savedResponse?.revisionCount || 0) + (result.revised ? 1 : 0)
      nextResponses.set(card.id, {
        ...(savedResponse || {}), id: result.responseId, uid, projectId, questionId: card.id,
        latestAnswer: { ...probabilities }, latestAt: new Date(),
        revisionCount: nextRevisionCount
      })
      setResponses(nextResponses)
      if (result.revised) {
        setSubmitNotice(`✓ Score updated (Rev. ${nextRevisionCount})`)
      } else {
        let nextIndex = firstUnsubmittedIndex(cards, nextResponses, index + 1)
        if (nextIndex >= cards.length) nextIndex = firstUnsubmittedIndex(cards, nextResponses)
        if (nextIndex >= cards.length) setCompleted(true)
        else setIndex(nextIndex)
      }
    } catch (err) {
      console.error('Unable to save evaluation:', err)
      setSubmitError('Save failed. Please retry.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading || loadError || !isVerified) {
    return (
      <div className="study-center">
        {loading ? <Loader2 className="animate-spin" size={38} /> : <AlertCircle size={38} />}
        <p>{loading ? 'Preparing your study and saved progress...' : !isVerified ? 'Your clinician verification is pending. An admin must approve your credentials before you can evaluate cases.' : loadError}</p>
        {!loading && <button type="button" className="btn-secondary" onClick={onExit}>Back to Dashboard</button>}
      </div>
    )
  }

  if (completed) {
    return (
      <main className="view-container study-center">
        <div className="glass-panel study-complete">
          <CheckCircle size={52} color="#10B981" />
          <h2>Evaluation complete</h2>
          <p>All {cards.length} cases have saved evaluations. You can review and revise your scores.</p>
          <button type="button" className="btn-primary" onClick={() => { setIndex(0); setCompleted(false) }}>Review cases</button>
          <button type="button" className="btn-secondary" onClick={onExit}>Return to Dashboard</button>
        </div>
      </main>
    )
  }

  return (
    <main className="view-container study-shell">
      <header className="study-header">
        <button type="button" className="study-header__back" onClick={handleExit} aria-label="Back to dashboard"><ArrowLeft size={23} /></button>
        <button type="button" className="study-header__case" onClick={() => setPickerOpen(true)} aria-label={`Choose a case, current case ${index + 1} of ${cards.length}`}>
          Case {index + 1} / {cards.length} <ChevronDown size={17} />
        </button>
        <span className="study-header__count">{responses.size} done</span>
      </header>

      <article className="glass-panel study-card">
        <ClinicalImageViewer
          images={currentImages}
          activeIndex={activeImgIndex}
          onActiveIndexChange={setActiveImgIndex}
          onImageReady={() => {
            preloadImages(currentImages.filter((_, viewIndex) => viewIndex !== activeImgIndex))
            preloadCaseImages(cards, index + 1, 2)
          }}
        />
        {isSd198Study ? <h1 className="sr-only">Score case {index + 1}</h1> : (
          <div className="study-card__body">
            {savedResponse && <div className="study-card__saved"><CheckCircle size={16} /> Submitted{savedResponse.revisionCount ? ` · Revised ${savedResponse.revisionCount} time${savedResponse.revisionCount > 1 ? 's' : ''}` : ''}</div>}
            <h1>{card.q}</h1>
            {card.desc && <p className="study-card__description">{card.desc}</p>}
          </div>
        )}
      </article>

      <StudyActionBar
        total={totalProb}
        onSubmit={handleSubmit}
        submitting={submitting}
        isRevision={Boolean(savedResponse)}
        hasUnsavedChanges={hasUnsavedChanges}
        revisionCount={savedResponse?.revisionCount || 0}
        error={submitError}
        notice={submitNotice}
      />

      <section className="glass-panel study-score-card" aria-label="Diagnosis scoring">
        <ProbabilityScorer
          key={card.id}
          options={card.options}
          values={probabilities}
          onChange={(option, value) => {
            setProbabilities(previous => ({ ...previous, [option]: value }))
            setSubmitError(null)
            setSubmitNotice(null)
          }}
        />
      </section>
      {pickerOpen && <CasePicker cards={cards} currentIndex={index} responses={responses} onSelect={selectCase} onClose={() => setPickerOpen(false)} />}
    </main>
  )
}

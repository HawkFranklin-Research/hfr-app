import React, { useEffect, useRef, useState } from 'react'
import { Check, Search, X } from 'lucide-react'

export default function CasePicker({ cards, currentIndex, responses, onSelect, onClose }) {
  const [search, setSearch] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const visible = cards.map((card, index) => ({ card, index }))
    .filter(({ index }) => !search || String(index + 1).includes(search.trim()))

  return (
    <div className="case-picker__backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="case-picker" role="dialog" aria-modal="true" aria-label="Choose a case">
        <header className="case-picker__header">
          <div>
            <p className="case-picker__eyebrow">STUDY NAVIGATION</p>
            <h2>Choose a case</h2>
          </div>
          <button type="button" className="case-picker__close" onClick={onClose} aria-label="Close case picker"><X size={22} /></button>
        </header>
        <p className="case-picker__progress">{responses.size} of {cards.length} submitted. You can revisit any case.</p>
        <label className="case-picker__search">
          <Search size={18} />
          <input ref={inputRef} type="search" inputMode="numeric" placeholder="Find case number" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <div className="case-picker__grid">
          {visible.map(({ card, index }) => {
            const response = responses.get(card.id)
            return (
              <button
                key={card.id}
                type="button"
                className={`case-picker__case ${index === currentIndex ? 'case-picker__case--current' : ''} ${response ? 'case-picker__case--submitted' : ''}`}
                aria-label={`Case ${index + 1}, ${response ? 'submitted' : 'not submitted'}${index === currentIndex ? ', current' : ''}`}
                aria-current={index === currentIndex ? 'step' : undefined}
                onClick={() => onSelect(index)}
              >
                <span>{index + 1}</span>
                {response && <Check size={13} strokeWidth={3} />}
              </button>
            )
          })}
        </div>
        {!visible.length && <p className="case-picker__empty">No matching case number.</p>}
        <div className="case-picker__legend"><span>● Current</span><span>✓ Submitted</span><span>○ To do</span></div>
      </section>
    </div>
  )
}

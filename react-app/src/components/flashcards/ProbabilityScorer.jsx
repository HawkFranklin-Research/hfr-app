import React, { useState } from 'react'
import { Search } from 'lucide-react'

export default function ProbabilityScorer({ options, values, onChange }) {
  const [search, setSearch] = useState('')
  const compact = options.length > 12
  const scored = options.filter(option => Number(values[option]) > 0)
  const visible = options.filter(option => option.toLowerCase().includes(search.trim().toLowerCase()))
  const update = (option, raw) => onChange(option, Math.max(0, Math.min(100, Number(raw) || 0)))

  return (
    <div className="probability-scorer">
      {compact && (
        <>
          {scored.length > 0 && <div className="probability-scorer__selected">{scored.map(option => <span key={option}>{option} <b>{values[option]}%</b></span>)}</div>}
          <label className="probability-scorer__search"><Search size={18} /><input type="search" placeholder="Search diagnoses" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        </>
      )}
      <div className={compact ? 'probability-scorer__list probability-scorer__list--compact' : 'probability-scorer__list'}>
        {visible.map(option => (
          <div className="probability-scorer__row" key={option}>
            <div className="probability-scorer__row-head">
              <span className="probability-scorer__label">{option}</span>
              <label>
                <span className="sr-only">{option} probability</span>
                <input type="number" inputMode="numeric" min="0" max="100" value={values[option] ?? 0} onChange={(event) => update(option, event.target.value)} />
                <span>%</span>
              </label>
            </div>
            <input type="range" min="0" max="100" step="1" aria-label={`${option} probability slider`} value={values[option] ?? 0} onChange={(event) => update(option, event.target.value)} />
          </div>
        ))}
        {!visible.length && <p className="probability-scorer__empty">No matching class.</p>}
      </div>
    </div>
  )
}

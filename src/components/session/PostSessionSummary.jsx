// src/components/session/PostSessionSummary.jsx
// Shown the moment a guided session is finished: what you did, exercise by
// exercise, next to what to aim for next time.

import React from 'react'
import { CheckCircle2, Sparkles, TrendingUp } from 'lucide-react'
import { suggestNext } from '../../lib/suggest'
import { formatSet } from '../../lib/exercises'
import { titleFor } from '../../lib/program'
import { ExerciseThumb } from '../exercise/ExercisePhoto'

export default function PostSessionSummary({
  workoutType,
  loggedRows,   // the sets just logged
  rows,         // the whole log, including them
  exercises,    // the workout's exercises
  durationSec,
  onDone,
}) {
  const byExercise = {}
  for (const r of loggedRows) (byExercise[r.exercise] ||= []).push(r)

  const items = exercises
    .filter(ex => byExercise[ex.name]?.length)
    .map(ex => {
      const sets = byExercise[ex.name]
      const top = sets.reduce((best, s) => {
        const better = (Number(s.weight_kg) || 0) > (Number(best.weight_kg) || 0) ||
          ((Number(s.weight_kg) || 0) === (Number(best.weight_kg) || 0) && (Number(s.reps) || 0) > (Number(best.reps) || 0))
        return better ? s : best
      }, sets[0])
      return { ex, sets, top, suggestion: suggestNext(ex, rows) }
    })

  const volume = loggedRows.reduce((sum, r) => sum + (Number(r.weight_kg) || 0) * (Number(r.reps) || 0), 0)
  const mins = Math.max(1, Math.round((durationSec || 0) / 60))

  return (
    <div className="fixed inset-0 z-50 bg-bg flex flex-col">
      <div className="px-5 pt-8 pb-4 flex-shrink-0">
        <CheckCircle2 size={36} className="text-success" />
        <h2 className="text-white font-bold text-2xl mt-3">Workout done</h2>
        <p className="text-txt-secondary text-sm mt-0.5">{titleFor(workoutType)}</p>
        <div className="grid grid-cols-3 gap-2 mt-4">
          <Stat label="Time" value={`${mins} min`} />
          <Stat label="Sets" value={loggedRows.length} />
          <Stat label="Volume" value={volume >= 1000 ? `${(volume / 1000).toFixed(1)}t` : `${Math.round(volume)}kg`} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
        {items.map(({ ex, sets, top, suggestion }) => (
          <div key={ex.name} className="flex gap-3 bg-bg-1 border border-bg-3 rounded-xl p-3">
            <ExerciseThumb name={ex.name} size={48} />
            <div className="flex-1 min-w-0">
              <div className="text-white font-semibold text-sm truncate">{ex.name}</div>
              <div className="text-xs text-txt-secondary tabular-nums mt-0.5">
                {sets.length} set{sets.length !== 1 ? 's' : ''} · best {formatSet(ex, top.weight_kg, top.reps)}
              </div>
              <div className={`flex items-start gap-1 text-xs mt-1.5 leading-snug ${suggestion.plateau ? 'text-warn' : 'text-accent-light'}`}>
                {suggestion.plateau ? <TrendingUp size={12} className="mt-0.5 flex-shrink-0" /> : <Sparkles size={12} className="mt-0.5 flex-shrink-0" />}
                <span><span className="font-semibold">Next: </span>{suggestion.headline}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex-shrink-0 px-3 py-3 bg-bg-1 border-t border-bg-3">
        <button onClick={onDone} className="w-full bg-accent active:bg-accent-dark text-white font-bold rounded-2xl py-3.5">
          Done
        </button>
      </div>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="bg-bg-1 border border-bg-3 rounded-xl px-3 py-2.5">
      <div className="text-[10px] uppercase tracking-wider text-txt-muted">{label}</div>
      <div className="text-white font-bold text-lg tabular-nums">{value}</div>
    </div>
  )
}

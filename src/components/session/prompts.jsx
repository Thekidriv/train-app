// src/components/session/prompts.jsx
// The two questions a finished workout can raise, shared by Guided Session
// and Quick Log, plus the hook that asks them one at a time.

import React, { useState } from 'react'
import {
  getTrialStatus, setTrialStatus, setRecalibratedWeight,
  recordOverrideOutcome, shouldPromptRecalibrate,
} from '../../lib/settings'

/**
 * Work out which follow-ups a set of saved rows calls for, and record how
 * closely each exercise followed its suggestion.
 * Returns a queue of { kind: 'trial' | 'recal', ... } prompts.
 */
export function followUpsFor({ loggedRows, exercises, suggestions, phase }) {
  const byExercise = {}
  for (const r of loggedRows) (byExercise[r.exercise] ||= []).push(r)

  const queue = []
  for (const name of Object.keys(byExercise)) {
    const def = exercises.find(e => e.name === name)
    const trial = getTrialStatus(phase, name)
    if (def?.trial && (!trial || trial.status === 'pending')) {
      queue.push({ kind: 'trial', exerciseName: name, phase })
    }
  }
  for (const [name, sets] of Object.entries(byExercise)) {
    const suggestion = suggestions[name]
    if (!suggestion || suggestion.coldStart) continue
    const top = sets.reduce((acc, s) => {
      const w = Number(s.weight_kg) || 0
      return w > acc.w ? { w, r: Number(s.reps) || 0 } : acc
    }, { w: 0, r: Number(sets[0].reps) || 0 })
    recordOverrideOutcome(name, suggestion, top.w, top.r)
    if (shouldPromptRecalibrate(name)) {
      queue.push({ kind: 'recal', exerciseName: name, suggestion, actualWeight: top.w })
      break   // one recalibration per session is plenty
    }
  }
  return queue
}

/** Renders the head of a follow-up queue; onNext should drop it. */
export function FollowUps({ queue, onNext }) {
  const head = queue[0]
  if (!head) return null
  return head.kind === 'trial'
    ? <TrialPainPrompt key={head.exerciseName} {...head} onDone={onNext} />
    : <RecalibratePrompt key={head.exerciseName} {...head} onDone={onNext} />
}

function Modal({ children }) {
  return (
    <div className="fixed inset-0 z-[60] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-bg-1 w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl border border-bg-3 p-5 pb-8">
        {children}
      </div>
    </div>
  )
}

function TrialPainPrompt({ exerciseName, phase, onDone }) {
  const answer = (status) => { setTrialStatus(phase, exerciseName, status); onDone() }
  return (
    <Modal>
      <div className="text-[10px] uppercase tracking-widest text-warn font-bold mb-1">Trial exercise</div>
      <h3 className="text-white font-bold text-base mb-1">{exerciseName}</h3>
      <p className="text-txt-secondary text-sm leading-snug">
        Did this cause any pain at the injury you're working around?
      </p>
      <div className="grid grid-cols-3 gap-2 mt-4">
        <button onClick={() => answer('removed')} className="bg-danger/15 border border-danger/40 text-danger font-semibold rounded-lg py-3 text-sm">Yes</button>
        <button onClick={() => answer('removed')} className="bg-warn/15 border border-warn/40 text-warn font-semibold rounded-lg py-3 text-sm">Mild</button>
        <button onClick={() => answer('cleared')} className="bg-success/15 border border-success/40 text-success font-semibold rounded-lg py-3 text-sm">No</button>
      </div>
      <p className="text-[11px] text-txt-muted mt-3 leading-snug">
        Yes or Mild takes it out of this phase's workouts. No marks it cleared.
      </p>
    </Modal>
  )
}

function RecalibratePrompt({ exerciseName, suggestion, actualWeight, onDone }) {
  const [weight, setWeight] = useState(String(actualWeight || suggestion?.weight || ''))
  const submit = () => {
    const w = Number(weight)
    if (!Number.isNaN(w) && w > 0) setRecalibratedWeight(exerciseName, w)
    onDone()
  }
  return (
    <Modal>
      <div className="text-[10px] uppercase tracking-widest text-accent-light font-bold mb-1">Recalibrate</div>
      <h3 className="text-white font-bold text-base mb-1">{exerciseName}</h3>
      <p className="text-txt-secondary text-sm leading-snug">
        You've gone your own way on this one three sessions running. Set a new baseline for suggestions?
      </p>
      <label className="block text-[11px] text-txt-muted uppercase tracking-wider mt-4 mb-1">Baseline weight (kg)</label>
      <input
        type="text"
        inputMode="decimal"
        value={weight}
        onChange={e => setWeight(e.target.value)}
        className="w-full bg-bg-2 text-white text-base rounded-lg px-3 py-2.5 border border-bg-3 focus:border-accent focus:outline-none tabular-nums"
      />
      <div className="grid grid-cols-2 gap-2 mt-4">
        <button onClick={onDone} className="bg-bg-2 border border-bg-3 text-txt-secondary font-semibold rounded-lg py-3 text-sm">Skip</button>
        <button onClick={submit} className="bg-accent hover:bg-accent-dark text-white font-semibold rounded-lg py-3 text-sm">Set baseline</button>
      </div>
    </Modal>
  )
}

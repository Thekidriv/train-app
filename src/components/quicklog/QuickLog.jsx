// src/components/quicklog/QuickLog.jsx
// The whole workout on one page, for logging after the fact or fixing a past
// day. Every set starts filled in from last time, so a session that went to
// plan is a single tap on Save; anything that didn't is edited in place, and
// an exercise you skipped is swiped out with "Skip".
//
// Save is instant: rows go to the outbox and sync in the background.

import React, { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, Plus, Minus, Sparkles, TrendingUp, RotateCcw } from 'lucide-react'
import { exercisesFor, titleFor, phaseFor } from '../../lib/program'
import { workoutTypeForDate, getTrialStatus } from '../../lib/settings'
import { useSheetData, rowsByDate, trainingHistory, saveRows, deleteRows } from '../../lib/useSheetData'
import { flush } from '../../lib/outbox'
import { suggestNext } from '../../lib/suggest'
import { formatTarget, isTimed } from '../../lib/exercises'
import { isoToDate, todayISO } from '../../lib/dates'
import useAppStore from '../../store/useAppStore'
import { ExerciseThumb } from '../exercise/ExercisePhoto'
import { FollowUps, followUpsFor } from '../session/prompts'

export default function QuickLog() {
  const selectedISO = useAppStore(s => s.quickLogISO) || todayISO()
  const setView = useAppStore(s => s.setView)
  const openExercise = useAppStore(s => s.openExercise)
  const { rows } = useSheetData()

  const date = useMemo(() => isoToDate(selectedISO), [selectedISO])
  const workoutType = workoutTypeForDate(date)
  const phase = phaseFor(workoutType) || 'original'
  const allExercises = exercisesFor(workoutType)
  const exercises = useMemo(
    () => allExercises.filter(ex => getTrialStatus(phase, ex.name)?.status !== 'removed'),
    [allExercises, phase]
  )

  // Rows already logged on this day, for this workout.
  const existing = useMemo(
    () => (rowsByDate(rows)[selectedISO] || []).filter(r => String(r.workout_type) === workoutType),
    [rows, selectedISO, workoutType]
  )

  const suggestions = useMemo(() => {
    const m = {}
    for (const ex of exercises) m[ex.name] = suggestNext(ex, rows)
    return m
  }, [exercises, rows])

  const build = () => buildState(exercises, existing, rows, selectedISO)
  const [state, setState] = useState(build)
  const [dirty, setDirty] = useState(false)
  const [savedAt, setSavedAt] = useState(null)
  const [followUps, setFollowUps] = useState([])

  // Fresh data from the sheet replaces the form only while it's untouched.
  useEffect(() => {
    if (!dirty) setState(build())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedISO, workoutType, existing])

  const patch = (exIdx, fn) => {
    setDirty(true)
    setSavedAt(null)
    setState(s => s.map((ex, i) => (i === exIdx ? fn(ex) : ex)))
  }
  const updateSet = (exIdx, setIdx, field, value) =>
    patch(exIdx, ex => ({ ...ex, sets: ex.sets.map((st, i) => (i === setIdx ? { ...st, [field]: value } : st)) }))
  const addSet = (exIdx) => patch(exIdx, ex => {
    const last = ex.sets[ex.sets.length - 1]
    return {
      ...ex,
      sets: [...ex.sets, {
        weight_kg: last?.weight_kg ?? str(ex.def.weight || ''),
        reps: last?.reps ?? str(ex.def.reps || ''),
        rpe: '',
        notes: '',
      }],
    }
  })
  const dropSet = (exIdx) => patch(exIdx, ex => ({ ...ex, sets: ex.sets.slice(0, -1) }))
  const skip = (exIdx) => patch(exIdx, ex => ({ ...ex, sets: [] }))
  const restore = (exIdx) => patch(exIdx, ex => ({ ...ex, sets: defaultSets(ex.def, rows, selectedISO) }))

  const toSave = []
  for (const ex of state) {
    ex.sets.forEach((st, i) => {
      if (isBlank(st.weight_kg) && isBlank(st.reps)) return
      toSave.push({
        date: selectedISO,
        workout_type: workoutType,
        exercise: ex.def.name,
        set_num: i + 1,
        weight_kg: toNum(st.weight_kg),
        reps: toNum(st.reps),
        rpe: toNum(st.rpe),
        notes: st.notes || '',
      })
    })
  }

  const save = () => {
    if (!toSave.length && !existing.length) return
    // Anything logged before that is no longer on the form was removed.
    const keep = new Set(toSave.map(r => `${r.exercise}|${r.set_num}`))
    const names = new Set(state.map(ex => ex.def.name))
    const gone = existing.filter(r => names.has(r.exercise) && !keep.has(`${r.exercise}|${r.set_num}`))
    if (gone.length) deleteRows(gone)
    saveRows(toSave)
    flush()
    setDirty(false)
    setSavedAt(Date.now())
    setFollowUps(followUpsFor({ loggedRows: toSave, exercises, suggestions, phase }))
  }

  if (!exercises.length) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p className="text-txt-secondary text-sm">
          {workoutType === 'Rest' ? 'Rest day — nothing to log.' : `No exercises set up for "${workoutType}".`}
        </p>
        <button onClick={() => setView('calendar')} className="mt-4 text-accent text-sm font-semibold">
          Back to calendar
        </button>
      </div>
    )
  }

  const label = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  const saved = savedAt && !dirty

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center gap-2 px-3 py-2 bg-bg-1 border-b border-bg-3 flex-shrink-0">
        <button onClick={() => setView('calendar')} className="p-2 -ml-1 text-txt-secondary hover:text-white" aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-white font-bold text-sm truncate">{titleFor(workoutType)}</div>
          <div className="text-[11px] text-txt-muted">{label}</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {state.map((ex, exIdx) => (
          <ExerciseCard
            key={ex.def.name}
            ex={ex}
            suggestion={suggestions[ex.def.name]}
            trial={ex.def.trial && (getTrialStatus(phase, ex.def.name)?.status || 'pending') === 'pending'}
            onOpen={() => openExercise(ex.def.name)}
            onChange={(setIdx, field, value) => updateSet(exIdx, setIdx, field, value)}
            onAdd={() => addSet(exIdx)}
            onDrop={() => dropSet(exIdx)}
            onSkip={() => skip(exIdx)}
            onRestore={() => restore(exIdx)}
          />
        ))}
      </div>

      <div className="flex-shrink-0 px-3 py-3 bg-bg-1 border-t border-bg-3">
        <button
          onClick={saved ? () => setView('calendar') : save}
          disabled={!saved && !toSave.length && !existing.length}
          className={`w-full disabled:opacity-40 text-white font-bold rounded-2xl py-3.5 flex items-center justify-center gap-2 ${
            saved ? 'bg-success' : 'bg-accent active:bg-accent-dark shadow-lg shadow-accent/25'
          }`}
        >
          <Check size={20} strokeWidth={3} />
          {saved ? 'Saved · Done' : `Save ${toSave.length} set${toSave.length !== 1 ? 's' : ''}`}
        </button>
      </div>

      <FollowUps queue={followUps} onNext={() => setFollowUps(q => q.slice(1))} />
    </div>
  )
}

function ExerciseCard({ ex, suggestion, trial, onOpen, onChange, onAdd, onDrop, onSkip, onRestore }) {
  const { def, sets } = ex
  const timed = isTimed(def)
  const skipped = sets.length === 0

  return (
    <div className={`bg-bg-1 border border-bg-3 rounded-2xl overflow-hidden ${skipped ? 'opacity-60' : ''}`}>
      <div className="flex items-center gap-3 p-3">
        <button onClick={onOpen} aria-label={`About ${def.name}`}>
          <ExerciseThumb name={def.name} size={48} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-white font-semibold text-sm truncate">{def.name}</span>
            {trial && <span className="bg-warn/15 text-warn px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">Trial</span>}
          </div>
          <div className="text-[11px] text-txt-muted tabular-nums truncate">
            {def.group} · {formatTarget(def)}
          </div>
        </div>
        {skipped ? (
          <button onClick={onRestore} className="flex items-center gap-1 text-xs font-semibold text-accent-light px-2 py-2">
            <RotateCcw size={13} /> Add back
          </button>
        ) : (
          <button onClick={onSkip} className="text-xs font-semibold text-txt-secondary px-2 py-2">Skip</button>
        )}
      </div>

      {!skipped && (
        <div className="px-3 pb-3">
          {suggestion && !suggestion.coldStart && (
            <div className={`flex items-start gap-1.5 text-[11px] leading-snug mb-2 ${suggestion.plateau ? 'text-warn' : 'text-accent-light'}`}>
              {suggestion.plateau ? <TrendingUp size={12} className="mt-0.5 flex-shrink-0" /> : <Sparkles size={12} className="mt-0.5 flex-shrink-0" />}
              <span>{suggestion.headline}</span>
            </div>
          )}
          <div className="grid grid-cols-[20px_1fr_1fr_64px] gap-2 items-center">
            <div />
            <ColLabel>kg</ColLabel>
            <ColLabel>{timed ? 'sec' : 'reps'}</ColLabel>
            <ColLabel>RPE</ColLabel>
            {sets.map((st, i) => (
              <React.Fragment key={i}>
                <div className="text-xs font-semibold text-txt-muted text-center tabular-nums">{i + 1}</div>
                <NumInput value={st.weight_kg} label={`Set ${i + 1} weight`} onChange={v => onChange(i, 'weight_kg', v)} />
                <NumInput value={st.reps} label={`Set ${i + 1} ${timed ? 'seconds' : 'reps'}`} onChange={v => onChange(i, 'reps', v)} />
                <NumInput value={st.rpe} label={`Set ${i + 1} RPE`} placeholder="–" onChange={v => onChange(i, 'rpe', v)} />
              </React.Fragment>
            ))}
          </div>
          <div className="flex gap-2 mt-2.5">
            <button onClick={onAdd} className="flex-1 text-xs text-txt-secondary border border-dashed border-bg-4 rounded-lg py-2 flex items-center justify-center gap-1">
              <Plus size={13} /> Set
            </button>
            <button onClick={onDrop} className="flex-1 text-xs text-txt-secondary border border-dashed border-bg-4 rounded-lg py-2 flex items-center justify-center gap-1">
              <Minus size={13} /> Set
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function ColLabel({ children }) {
  return <div className="text-[9px] font-bold text-txt-muted uppercase tracking-wider text-center">{children}</div>
}

function NumInput({ value, onChange, placeholder, label }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      value={value ?? ''}
      placeholder={placeholder}
      aria-label={label}
      onChange={e => onChange(e.target.value.replace(',', '.'))}
      onFocus={e => e.target.select()}
      className="bg-bg-2 text-white text-base font-semibold rounded-lg h-11 border border-bg-3 focus:border-accent focus:outline-none w-full text-center tabular-nums"
    />
  )
}

// ─── Helpers ───────────────────────────────────────────────────

/** Sets for an exercise with nothing logged today: last time's, else the program's. */
function defaultSets(def, rows, iso) {
  const last = trainingHistory(rows, def, iso).filter(s => s.iso !== iso).pop()?.sets || []
  return Array.from({ length: def.sets }, (_, i) => {
    const prev = last[i] || last[last.length - 1]
    return {
      weight_kg: prev ? str(prev.weight_kg) : str(def.weight || ''),
      reps: prev ? str(prev.reps) : str(def.reps || ''),
      rpe: '',
      notes: '',
    }
  })
}

function buildState(exercises, existing, rows, iso) {
  const anyLogged = existing.length > 0
  return exercises.map(def => {
    const done = existing
      .filter(r => r.exercise === def.name)
      .sort((a, b) => (Number(a.set_num) || 0) - (Number(b.set_num) || 0))
    if (done.length) {
      return { def, sets: done.map(r => ({ weight_kg: str(r.weight_kg), reps: str(r.reps), rpe: str(r.rpe), notes: str(r.notes) })) }
    }
    // On a day that already has a log, an exercise with no rows was skipped.
    return { def, sets: anyLogged ? [] : defaultSets(def, rows, iso) }
  })
}

const isBlank = (v) => v == null || v === ''
const str = (v) => (v == null ? '' : String(v))
function toNum(v) {
  if (isBlank(v)) return ''
  const n = Number(v)
  return Number.isNaN(n) ? v : n
}

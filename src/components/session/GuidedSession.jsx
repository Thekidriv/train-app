// src/components/session/GuidedSession.jsx
// Guided workout, built so that recording a set is one tap.
//
// The screen shows one exercise and, within it, one set to do: weight and
// reps pre-filled from last time, big +/- steppers to nudge them, and a
// full-width Log button. Logging saves the set at once (locally, then to the
// sheet in the background — see lib/outbox), starts the rest timer in a bar
// that doesn't cover anything, and moves to whatever comes next: the next
// set, the other half of a superset, or the next exercise.
//
// Because every set is saved as it's logged, leaving mid-workout loses
// nothing; the session is kept in localStorage and resumed from the calendar.

import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, Check, Flag, Plus, Minus, Timer, Sparkles, TrendingUp,
  X, Play, Zap, Info, ChevronRight, Undo2, Trash2,
} from 'lucide-react'
import { exercisesFor, titleFor, phaseFor } from '../../lib/program'
import {
  workoutTypeForDate, getTrialStatus,
  isSuggestionDismissed, dismissSuggestion,
} from '../../lib/settings'
import { useSheetData, historyFor, trainingHistory, saveRows, deleteRows } from '../../lib/useSheetData'
import { flush } from '../../lib/outbox'
import { suggestNext } from '../../lib/suggest'
import { exerciseInfo, formatTarget, formatSet, isTimed } from '../../lib/exercises'
import { isoToDate, todayISO } from '../../lib/dates'
import { useWakeLock } from '../../lib/useWakeLock'
import { primeAudio, restOverChime, vibrate } from '../../lib/feedback'
import useAppStore from '../../store/useAppStore'
import { ExerciseHero, ExerciseThumb } from '../exercise/ExercisePhoto'
import { FollowUps, followUpsFor } from './prompts'
import PostSessionSummary from './PostSessionSummary'

const REST_MAIN = 180      // straight sets
const REST_SUPERSET = 75   // between rounds of a superset
const RPE_CHOICES = [6, 7, 8, 9, 10]

export default function GuidedSession() {
  const sessionISO = useAppStore(s => s.sessionISO) || todayISO()
  const endGuidedSession = useAppStore(s => s.endGuidedSession)
  const openExercise = useAppStore(s => s.openExercise)
  const { rows } = useSheetData()

  const date = useMemo(() => isoToDate(sessionISO), [sessionISO])
  const workoutType = workoutTypeForDate(date)
  const phase = phaseFor(workoutType) || 'original'
  const allExercises = exercisesFor(workoutType)
  const exercises = useMemo(
    () => allExercises.filter(ex => getTrialStatus(phase, ex.name)?.status !== 'removed'),
    [allExercises, phase]
  )

  const storageKey = `trainapp:session:${sessionISO}:${workoutType}`
  const [loaded] = useState(() => loadOrBuild(storageKey, exercises, rows, sessionISO, workoutType))
  const [state, setState] = useState(loaded.state)
  const [currentIdx, setCurrentIdx] = useState(loaded.currentIdx)
  const [startedAt] = useState(loaded.startedAt)
  // { pausedAtMs, accumPauseMs } — while pausedAtMs is set the clock is frozen.
  const [pause, setPause] = useState(loaded.pause)
  // Minimum session: a filter over which exercises are shown. It never
  // touches `state`, so switching it can't discard logged sets.
  const [minimumOnly, setMinimumOnly] = useState(loaded.minimumOnly)
  const [rest, setRest] = useState(null)             // { endsAt, total }
  const [followUps, setFollowUps] = useState(null)   // queue of prompts after Finish
  const [summary, setSummary] = useState(null)       // { loggedRows, durationSec }
  const [, rerender] = useState(0)

  const isPaused = pause.pausedAtMs != null
  const togglePause = () => setPause(p => p.pausedAtMs == null
    ? { ...p, pausedAtMs: Date.now() }
    : { pausedAtMs: null, accumPauseMs: p.accumPauseMs + (Date.now() - p.pausedAtMs) })

  // Persist after every change so a closed tab resumes exactly here.
  useEffect(() => {
    if (summary) return
    try {
      localStorage.setItem(storageKey, JSON.stringify({ state, currentIdx, startedAt, pause, minimumOnly }))
    } catch {}
  }, [state, currentIdx, startedAt, pause, minimumOnly, storageKey, summary])

  useWakeLock(exercises.length > 0)

  const suggestions = useMemo(() => {
    const m = {}
    for (const ex of exercises) m[ex.name] = suggestNext(ex, rows)
    return m
  }, [exercises, rows])

  const minimumNames = useMemo(
    () => new Set(exercises.filter(ex => ex.minimum).map(ex => ex.name)),
    [exercises]
  )

  // Indices into `state` that are on show. Falls back to everything if the
  // filter would leave nothing (a resumed session whose workout has changed).
  const visibleIdxs = useMemo(() => {
    const all = state.map((_, i) => i)
    if (!minimumOnly) return all
    const filtered = all.filter(i => minimumNames.has(state[i].exerciseName))
    return filtered.length ? filtered : all
  }, [state, minimumOnly, minimumNames])

  if (!exercises.length || !state.length) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p className="text-txt-secondary text-sm">
          {workoutType === 'Rest' ? 'Rest day. Nothing to train.' : `No exercises set up for "${workoutType}".`}
        </p>
        <button onClick={endGuidedSession} className="mt-4 text-accent text-sm font-semibold">
          Back to calendar
        </button>
      </div>
    )
  }

  const current = state[Math.min(currentIdx, state.length - 1)]
  const info = exerciseInfo(current.exerciseName)
  const def = exercises.find(e => e.name === current.exerciseName) || info
  const timed = isTimed(def)
  const activeSet = current.sets.findIndex(s => !s.logged)
  const active = activeSet >= 0 ? current.sets[activeSet] : null
  const unloggedIn = (i) => state[i].sets.some(s => !s.logged)

  const visibleState = visibleIdxs.map(i => state[i])
  const visibleLogged = visibleState.reduce((n, ex) => n + ex.sets.filter(s => s.logged).length, 0)
  const visiblePlanned = visibleState.reduce((n, ex) => n + ex.sets.length, 0)
  const totalLogged = state.reduce((n, ex) => n + ex.sets.filter(s => s.logged).length, 0)
  const allDone = visibleIdxs.every(i => !unloggedIn(i))

  const rowFor = (ex, setIdx, st) => ({
    date: sessionISO,
    workout_type: workoutType,
    exercise: ex.exerciseName,
    set_num: setIdx + 1,
    weight_kg: toNum(st.weight_kg),
    reps: toNum(st.reps),
    rpe: toNum(st.rpe),
    notes: st.notes || '',
  })

  const patchExercise = (idx, fn) => setState(s => s.map((ex, i) => (i === idx ? fn(ex) : ex)))

  // Editing the weight of the set you're on carries to the sets still to
  // come — you rarely change the bar for one set only.
  const editActive = (field, value) => {
    patchExercise(currentIdx, ex => ({
      ...ex,
      sets: ex.sets.map((st, i) => {
        if (i === activeSet) return { ...st, [field]: value }
        if (field === 'weight_kg' && i > activeSet && !st.logged) return { ...st, weight_kg: value }
        return st
      }),
    }))
  }

  // Where to go once the current exercise's set is logged.
  const destinationAfterLog = (remainingHere) => {
    const pos = visibleIdxs.indexOf(currentIdx)
    const inSuperset = /superset/i.test(current.group)
    if (inSuperset) {
      const members = visibleIdxs.filter(i => state[i].group === current.group)
      const at = members.indexOf(currentIdx)
      for (let step = 1; step < members.length; step++) {
        const candidate = members[(at + step) % members.length]
        if (unloggedIn(candidate)) {
          // Rest once per round, i.e. when the rotation wraps back to the top.
          return { idx: candidate, rest: (at + step) >= members.length ? REST_SUPERSET : 0 }
        }
      }
    }
    // Warm-up items flow straight into each other — no rest timer.
    const warmup = /warm-?up/i.test(current.group || '')
    const rest = warmup ? 0 : (inSuperset ? REST_SUPERSET : REST_MAIN)
    if (remainingHere) return { idx: currentIdx, rest }
    const ahead = [...visibleIdxs.slice(pos + 1), ...visibleIdxs.slice(0, pos)].find(unloggedIn)
    return { idx: ahead ?? currentIdx, rest: ahead == null ? 0 : rest }
  }

  const logActive = () => {
    if (!active || (isBlank(active.weight_kg) && isBlank(active.reps))) return
    primeAudio()
    vibrate(15)
    const logged = { ...active, logged: true, timestamp: Date.now() }
    patchExercise(currentIdx, ex => ({ ...ex, sets: ex.sets.map((st, i) => (i === activeSet ? logged : st)) }))
    saveRows([rowFor(current, activeSet, logged)])

    const remainingHere = current.sets.some((s, i) => i !== activeSet && !s.logged)
    const next = destinationAfterLog(remainingHere)
    setRest(next.rest ? { endsAt: Date.now() + next.rest * 1000, total: next.rest } : null)
    if (next.idx !== currentIdx) setCurrentIdx(next.idx)
  }

  const unlogSet = (setIdx) => {
    const st = current.sets[setIdx]
    patchExercise(currentIdx, ex => ({
      ...ex, sets: ex.sets.map((s, i) => (i === setIdx ? { ...s, logged: false } : s)),
    }))
    deleteRows([rowFor(current, setIdx, st)])
    setRest(null)
  }

  const addSet = () => patchExercise(currentIdx, ex => {
    const last = ex.sets[ex.sets.length - 1]
    return {
      ...ex,
      sets: [...ex.sets, {
        weight_kg: last?.weight_kg ?? String(ex.target.weight || ''),
        reps: last?.reps ?? String(ex.target.reps || ''),
        rpe: '', notes: '', logged: false,
      }],
    }
  })

  // Sets are numbered by position, so only the last one can go without
  // renumbering sets that are already saved.
  const lastSet = current.sets[current.sets.length - 1]
  const canDropLast = current.sets.length > 1 && !lastSet.logged
  const dropLastSet = () => patchExercise(currentIdx, ex => ({ ...ex, sets: ex.sets.slice(0, -1) }))

  const goTo = (idx) => { setCurrentIdx(idx) }

  const toggleMinimumOnly = () => {
    const next = !minimumOnly
    setMinimumOnly(next)
    if (next && !minimumNames.has(current.exerciseName)) {
      const first = state.findIndex(ex => minimumNames.has(ex.exerciseName))
      if (first >= 0) setCurrentIdx(first)
    }
  }

  // Leaving keeps everything: sets are already saved, the clock just stops.
  const leave = () => {
    if (totalLogged > 0 && !isPaused) {
      const frozen = { ...pause, pausedAtMs: Date.now() }
      try {
        localStorage.setItem(storageKey, JSON.stringify({ state, currentIdx, startedAt, pause: frozen, minimumOnly }))
      } catch {}
    } else if (totalLogged === 0) {
      try { localStorage.removeItem(storageKey) } catch {}
    }
    flush()
    endGuidedSession()
  }

  const finish = () => {
    const loggedRows = []
    for (const ex of state) {
      ex.sets.forEach((st, i) => { if (st.logged) loggedRows.push(rowFor(ex, i, st)) })
    }
    if (!loggedRows.length) return
    // Every set was queued when it was logged and the queue survives reloads,
    // so only push out what is still waiting. Re-sending would append
    // duplicate rows on sheets whose script doesn't upsert.
    flush()
    try { localStorage.removeItem(storageKey) } catch {}
    setRest(null)
    setSummary({
      loggedRows,
      durationSec: Math.floor(elapsedMs(startedAt, Date.now(), pause) / 1000),
    })
    setFollowUps(followUpsFor({ loggedRows, exercises, suggestions, phase }))
  }

  const suggestion = suggestions[current.exerciseName]
  const showSuggestion = suggestion && !suggestion.coldStart && !isSuggestionDismissed(current.exerciseName)
  const lastTime = historyFor(rows, current.exerciseName).filter(s => s.iso !== sessionISO).pop()
  const trial = getTrialStatus(phase, current.exerciseName)
  const nextIdx = allDone ? null : destinationAfterLog(false).idx
  const weightStep = def.category === 'main' || def.category === 'weighted-bw' ? 2.5 : 1

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Top bar */}
      <div className="flex items-center gap-2 px-3 py-2 bg-bg-1 border-b border-bg-3 flex-shrink-0">
        <button onClick={leave} className="p-2 -ml-1 text-txt-secondary hover:text-white" aria-label="Leave session">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-white font-bold text-sm truncate">{titleFor(workoutType)}</div>
          <div className="text-[11px] text-txt-muted tabular-nums">
            {visibleLogged} of {visiblePlanned} sets
          </div>
        </div>
        <button
          onClick={togglePause}
          className={`flex items-center gap-1.5 border rounded-full pl-2 pr-2.5 py-1.5 ${
            isPaused ? 'bg-warn/10 border-warn/30 text-warn' : 'bg-bg-2 border-bg-3 text-white'
          }`}
          aria-label={isPaused ? 'Resume clock' : 'Pause clock'}
        >
          {isPaused ? <Play size={12} /> : <Timer size={12} className="text-accent-light" />}
          <WorkoutClock startedAt={startedAt} pause={pause} />
        </button>
        <button
          onClick={finish}
          disabled={totalLogged === 0}
          className="flex items-center gap-1 bg-success/15 text-success disabled:opacity-30 font-semibold text-xs rounded-full px-3 py-2"
        >
          <Flag size={12} /> Finish
        </button>
      </div>

      <div className="h-1 bg-bg-2 flex-shrink-0">
        <div
          className="h-full bg-accent transition-all duration-300"
          style={{ width: `${visiblePlanned ? (visibleLogged / visiblePlanned) * 100 : 0}%` }}
        />
      </div>

      {/* Exercise strip */}
      <ExerciseStrip
        state={state}
        visibleIdxs={visibleIdxs}
        currentIdx={currentIdx}
        onSelect={goTo}
        minimum={minimumNames.size > 0 ? { on: minimumOnly, toggle: toggleMinimumOnly } : null}
      />

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        <ExerciseHero name={current.exerciseName} aspect="2 / 1">
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-transparent" />
          <button
            onClick={() => openExercise(current.exerciseName)}
            className="absolute top-2.5 left-2.5 flex items-center gap-1 bg-black/55 backdrop-blur text-white text-[11px] font-semibold rounded-full pl-2 pr-2.5 py-1.5"
          >
            <Info size={12} /> How to
          </button>
          <div className="absolute inset-x-0 bottom-0 px-4 pb-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-accent-light">
              {current.group}
              {def.trial && (!trial || trial.status === 'pending') && (
                <span className="bg-warn/20 text-warn px-1.5 py-0.5 rounded">Trial</span>
              )}
            </div>
            <h2 className="text-white font-bold text-xl leading-tight">{current.exerciseName}</h2>
          </div>
        </ExerciseHero>

        <div className="px-4 pt-2 pb-4 space-y-3">
          <div className="text-xs text-txt-secondary tabular-nums leading-relaxed">
            <span className="text-txt-muted">Target </span>{formatTarget({ ...def, ...current.target })}
            {lastTime && (
              <>
                <span className="text-txt-muted"> · Last </span>
                {lastTime.sets.slice(0, 5).map(r => shortSet(r, timed)).join(', ')}
              </>
            )}
          </div>

          {current.note && (
            <p className="text-xs text-txt-secondary italic leading-snug">{current.note}</p>
          )}

          {showSuggestion && (
            <div className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-xs leading-snug ${
              suggestion.plateau ? 'bg-warn/5 border-warn/30 text-warn' : 'bg-accent/5 border-accent/30 text-accent-light'
            }`}>
              {suggestion.plateau ? <TrendingUp size={13} className="mt-0.5 flex-shrink-0" /> : <Sparkles size={13} className="mt-0.5 flex-shrink-0" />}
              <div className="flex-1"><span className="font-bold">Aim for </span>{suggestion.headline}</div>
              <button
                onClick={() => { dismissSuggestion(current.exerciseName); rerender(n => n + 1) }}
                className="p-1 -m-1 text-txt-muted hover:text-white"
                aria-label="Hide suggestion"
              >
                <X size={13} />
              </button>
            </div>
          )}

          {/* Sets */}
          <div className="space-y-1.5">
            {current.sets.map((st, i) => {
              if (i === activeSet) {
                return (
                  <ActiveSet
                    key={i}
                    num={i + 1}
                    total={current.sets.length}
                    set={st}
                    timed={timed}
                    weightStep={weightStep}
                    onChange={editActive}
                  />
                )
              }
              return (
                <SetRow
                  key={i}
                  num={i + 1}
                  set={st}
                  def={def}
                  onUndo={st.logged ? () => unlogSet(i) : null}
                />
              )
            })}
          </div>

          <div className="flex gap-2">
            <button
              onClick={addSet}
              className="flex-1 text-xs text-txt-secondary hover:text-white border border-dashed border-bg-4 rounded-lg py-2.5 flex items-center justify-center gap-1"
            >
              <Plus size={13} /> Add set
            </button>
            {canDropLast && (
              <button
                onClick={dropLastSet}
                className="text-xs text-txt-secondary hover:text-danger border border-dashed border-bg-4 rounded-lg px-3 py-2.5 flex items-center justify-center gap-1"
              >
                <Trash2 size={13} /> Drop last
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Footer: rest bar + the one button that matters */}
      <div className="flex-shrink-0 bg-bg-1 border-t border-bg-3">
        {rest && (
          <RestBar
            key={rest.endsAt}
            rest={rest}
            onAdd={() => setRest(r => r && { endsAt: r.endsAt + 30_000, total: r.total + 30 })}
            onDone={() => setRest(null)}
          />
        )}
        <div className="px-3 py-3">
          {active ? (
            <button
              onClick={logActive}
              disabled={isBlank(active.weight_kg) && isBlank(active.reps)}
              className="w-full bg-accent active:bg-accent-dark disabled:opacity-40 text-white rounded-2xl py-3.5 flex items-center justify-center gap-2.5 shadow-lg shadow-accent/25 active:scale-[0.99] transition-transform"
            >
              <Check size={22} strokeWidth={3} />
              <span className="font-bold text-base">Log set {activeSet + 1}</span>
              <span className="text-white/75 text-sm tabular-nums">{formatSet(def, active.weight_kg, active.reps)}</span>
            </button>
          ) : allDone ? (
            <button
              onClick={finish}
              className="w-full bg-success text-white rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold text-base shadow-lg shadow-success/25"
            >
              <Flag size={20} /> Finish workout
            </button>
          ) : (
            <button
              onClick={() => goTo(nextIdx)}
              className="w-full bg-accent text-white rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold text-base"
            >
              Next: {state[nextIdx].exerciseName} <ChevronRight size={20} />
            </button>
          )}
        </div>
      </div>

      {summary && (
        <PostSessionSummary
          workoutType={workoutType}
          loggedRows={summary.loggedRows}
          rows={rows}
          exercises={exercises}
          durationSec={summary.durationSec}
          onDone={endGuidedSession}
        />
      )}
      {followUps?.length > 0 && (
        <FollowUps queue={followUps} onNext={() => setFollowUps(q => q.slice(1))} />
      )}
    </div>
  )
}

// ─── Exercise strip ────────────────────────────────────────────

function ExerciseStrip({ state, visibleIdxs, currentIdx, onSelect, minimum }) {
  const currentRef = useRef(null)
  useEffect(() => {
    currentRef.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [currentIdx])

  return (
    <div className="flex items-center gap-2 px-3 py-2 overflow-x-auto bg-bg-1/60 border-b border-bg-3 flex-shrink-0 [scrollbar-width:none]">
      {minimum && (
        <button
          onClick={minimum.toggle}
          aria-pressed={minimum.on}
          className={`flex-shrink-0 h-11 px-3 rounded-xl border text-[11px] font-semibold flex items-center gap-1 ${
            minimum.on ? 'bg-warn/15 border-warn/40 text-warn' : 'bg-bg-2 border-bg-3 text-txt-secondary'
          }`}
        >
          <Zap size={13} /> Minimum
        </button>
      )}
      {visibleIdxs.map(i => {
        const ex = state[i]
        const done = ex.sets.every(s => s.logged)
        const started = ex.sets.some(s => s.logged)
        const isCurrent = i === currentIdx
        return (
          <button
            key={i}
            ref={isCurrent ? currentRef : null}
            onClick={() => onSelect(i)}
            aria-label={ex.exerciseName}
            aria-current={isCurrent}
            className={`relative flex-shrink-0 rounded-xl p-0.5 border-2 transition-colors ${
              isCurrent ? 'border-accent' : 'border-transparent'
            }`}
          >
            <ExerciseThumb name={ex.exerciseName} size={40} className={done ? 'opacity-40' : ''} />
            {done && (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="w-5 h-5 rounded-full bg-success flex items-center justify-center">
                  <Check size={12} strokeWidth={3.5} className="text-white" />
                </span>
              </span>
            )}
            {!done && started && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-accent border-2 border-bg-1" />
            )}
          </button>
        )
      })}
    </div>
  )
}

// ─── Sets ──────────────────────────────────────────────────────

function ActiveSet({ num, total, set, timed, weightStep, onChange }) {
  return (
    <div className="bg-bg-1 border border-accent/50 rounded-2xl p-3 shadow-lg shadow-accent/5">
      <div className="text-[10px] uppercase tracking-widest text-accent-light font-bold mb-2">
        Set {num} of {total}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Stepper label="kg" value={set.weight_kg} step={weightStep} onChange={v => onChange('weight_kg', v)} />
        <Stepper label={timed ? 'seconds' : 'reps'} value={set.reps} step={timed ? 5 : 1} onChange={v => onChange('reps', v)} />
      </div>
      <div className="flex items-center gap-1.5 mt-3">
        <span className="text-[10px] uppercase tracking-wider text-txt-muted font-bold w-8">RPE</span>
        {RPE_CHOICES.map(n => {
          const on = Number(set.rpe) === n
          return (
            <button
              key={n}
              onClick={() => onChange('rpe', on ? '' : String(n))}
              aria-pressed={on}
              className={`flex-1 h-9 rounded-lg text-sm font-semibold tabular-nums border ${
                on ? 'bg-accent border-accent text-white' : 'bg-bg-2 border-bg-3 text-txt-secondary'
              }`}
            >
              {n}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Stepper({ label, value, step, onChange }) {
  const bump = (dir) => {
    const n = Number(value) || 0
    const next = Math.max(0, Math.round((n + dir * step) * 100) / 100)
    onChange(String(next))
  }
  return (
    <div>
      <div className="flex items-stretch bg-bg-2 border border-bg-3 rounded-xl overflow-hidden h-14">
        <button onClick={() => bump(-1)} className="w-12 flex items-center justify-center text-txt-secondary active:bg-bg-3" aria-label={`Less ${label}`}>
          <Minus size={20} />
        </button>
        <input
          type="text"
          inputMode="decimal"
          value={value ?? ''}
          onChange={e => onChange(e.target.value.replace(',', '.'))}
          onFocus={e => e.target.select()}
          aria-label={label}
          className="flex-1 min-w-0 bg-transparent text-white text-2xl font-bold text-center tabular-nums focus:outline-none"
        />
        <button onClick={() => bump(1)} className="w-12 flex items-center justify-center text-txt-secondary active:bg-bg-3" aria-label={`More ${label}`}>
          <Plus size={20} />
        </button>
      </div>
      <div className="text-[10px] uppercase tracking-wider text-txt-muted text-center mt-1">{label}</div>
    </div>
  )
}

function SetRow({ num, set, def, onUndo }) {
  return (
    <div className={`flex items-center gap-3 rounded-xl px-3 h-11 border ${
      set.logged ? 'bg-success/10 border-success/30' : 'bg-bg-1 border-bg-3'
    }`}>
      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold flex-shrink-0 ${
        set.logged ? 'bg-success text-white' : 'bg-bg-3 text-txt-secondary'
      }`}>
        {set.logged ? <Check size={13} strokeWidth={3} /> : num}
      </div>
      <div className={`flex-1 text-sm tabular-nums ${set.logged ? 'text-white font-semibold' : 'text-txt-muted'}`}>
        {formatSet(def, set.weight_kg, set.reps)}
        {set.logged && set.rpe ? <span className="text-txt-secondary font-normal"> · RPE {set.rpe}</span> : null}
      </div>
      {onUndo && (
        <button onClick={onUndo} className="flex items-center gap-1 text-[11px] text-txt-secondary hover:text-white p-2 -mr-2">
          <Undo2 size={12} /> Undo
        </button>
      )}
    </div>
  )
}

// ─── Rest bar ──────────────────────────────────────────────────

function RestBar({ rest, onAdd, onDone }) {
  const [now, setNow] = useState(() => Date.now())
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= rest.endsAt) {
        clearInterval(id)
        restOverChime()
        doneRef.current()
      }
    }, 250)
    return () => clearInterval(id)
  }, [rest.endsAt])

  const left = Math.max(0, Math.ceil((rest.endsAt - now) / 1000))
  const critical = left <= 10
  return (
    <div className="relative border-b border-bg-3">
      <div
        className={`absolute inset-y-0 left-0 transition-all duration-300 ease-linear ${critical ? 'bg-danger/20' : 'bg-accent/15'}`}
        style={{ width: `${Math.min(100, (left / rest.total) * 100)}%` }}
      />
      <div className="relative flex items-center gap-3 px-4 py-2">
        <span className="text-[10px] uppercase tracking-widest text-txt-muted font-bold">Rest</span>
        <span className={`text-lg font-bold tabular-nums flex-1 ${critical ? 'text-danger' : 'text-white'}`}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </span>
        <button onClick={onAdd} className="text-xs font-semibold text-txt-secondary bg-bg-2 border border-bg-3 rounded-full px-3 py-1.5">+30s</button>
        <button onClick={onDone} className="text-xs font-semibold text-white bg-bg-3 rounded-full px-3 py-1.5">Skip</button>
      </div>
    </div>
  )
}

function WorkoutClock({ startedAt, pause }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const sec = Math.floor(elapsedMs(startedAt, now, pause) / 1000)
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = String(sec % 60).padStart(2, '0')
  return (
    <span className="text-xs font-bold tabular-nums">
      {h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`}
    </span>
  )
}

// ─── Helpers ───────────────────────────────────────────────────

function loadOrBuild(storageKey, exercises, rows, sessionISO, workoutType) {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey))
    if (Array.isArray(parsed?.state) && parsed.state.length) {
      // Coming back to a session resumes the clock where it stopped.
      const p = parsed.pause || { pausedAtMs: null, accumPauseMs: 0 }
      const pause = p.pausedAtMs != null
        ? { pausedAtMs: null, accumPauseMs: (p.accumPauseMs || 0) + (Date.now() - p.pausedAtMs) }
        : p
      return {
        state: parsed.state,
        currentIdx: Math.min(parsed.currentIdx || 0, parsed.state.length - 1),
        startedAt: parsed.startedAt || Date.now(),
        pause,
        minimumOnly: !!parsed.minimumOnly,
      }
    }
  } catch {}
  const state = buildFresh(exercises, rows, sessionISO, workoutType)
  const firstOpen = state.findIndex(ex => ex.sets.some(s => !s.logged))
  return {
    state,
    currentIdx: Math.max(0, firstOpen),
    startedAt: Date.now(),
    pause: { pausedAtMs: null, accumPauseMs: 0 },
    minimumOnly: false,
  }
}

/**
 * A new session: each set pre-filled from the last time the exercise was
 * done. Sets already in the log for this day come back as logged, so a
 * session survives even if its local copy was cleared.
 */
function buildFresh(exercises, rows, sessionISO, workoutType) {
  return exercises.map(ex => {
    const history = historyFor(rows, ex.name)
    const today = (history.find(s => s.iso === sessionISO)?.sets || [])
      .filter(r => String(r.workout_type) === workoutType)
    const last = trainingHistory(rows, ex, sessionISO).filter(s => s.iso !== sessionISO).pop()?.sets || []
    const count = Math.max(ex.sets, today.length)
    const sets = []
    for (let i = 0; i < count; i++) {
      const done = today.find(r => Number(r.set_num) === i + 1)
      const prev = last[i] || last[last.length - 1]
      sets.push(done ? {
        weight_kg: str(done.weight_kg), reps: str(done.reps), rpe: str(done.rpe), notes: str(done.notes), logged: true,
      } : {
        weight_kg: prev ? str(prev.weight_kg) : str(ex.weight || ''),
        reps: prev ? str(prev.reps) : str(ex.reps || ''),
        rpe: '', notes: '', logged: false,
      })
    }
    return {
      exerciseName: ex.name,
      group: ex.group,
      note: ex.note,
      target: { sets: ex.sets, reps: ex.reps, weight: ex.weight },
      sets,
    }
  })
}

/** Elapsed time excluding paused spans. */
function elapsedMs(startedAt, now, pause) {
  const live = pause?.pausedAtMs ? now - pause.pausedAtMs : 0
  return Math.max(0, now - startedAt - (pause?.accumPauseMs || 0) - live)
}

function shortSet(r, timed) {
  const w = Number(r.weight_kg) || 0
  const reps = `${Number(r.reps) || 0}${timed ? 's' : ''}`
  return w ? `${w}×${reps}` : reps
}

const isBlank = (v) => v == null || v === ''
const str = (v) => (v == null ? '' : String(v))
function toNum(v) {
  if (isBlank(v)) return ''
  const n = Number(v)
  return Number.isNaN(n) ? v : n
}

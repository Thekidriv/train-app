// src/components/routines/RoutinesList.jsx
// The Routines tab: your workouts, and the exercise library behind them.
//
//   Workouts   the active phase's program plus custom workouts; open one to
//              see its exercises, add to it, or log it
//   Exercises  every movement in the catalog — searchable, filterable by
//              muscle, each opening its detail sheet
//
// Built-in workouts can be extended but not edited; custom ones can be
// deleted. Deleting a workout never touches the log in the sheet.

import React, { useMemo, useState } from 'react'
import {
  ChevronRight, ArrowLeft, ClipboardList, Heart, Activity, Zap,
  Plus, Trash2, X, Download, Search, Play,
} from 'lucide-react'
import {
  PROGRAM, workoutTypesInPhase, exercisesFor, titleFor, phaseFor, MUSCLE_GROUP_LIST,
} from '../../lib/program'
import {
  exerciseInfo, libraryExercises, formatTarget, equipmentLabel, GROUP_COLOR,
} from '../../lib/exercises'
import {
  workoutTypeForDate, activePhase, getTrialStatus,
  getCustomWorkouts, getCustomExercises,
  addCustomWorkout, addCustomExercise,
  deleteCustomWorkout, deleteCustomExercise, setPatternEntry,
} from '../../lib/settings'
import { toISODate, todayISO, isoToDate } from '../../lib/dates'
import { useSheetData, statsFor } from '../../lib/useSheetData'
import { suggestNext } from '../../lib/suggest'
import useAppStore from '../../store/useAppStore'
import { ExerciseThumb } from '../exercise/ExercisePhoto'

// ─── Rebuild preset ────────────────────────────────────────────
// Stores exercise names only — sets/reps/weight come from the canonical
// catalog at load time so the names stay byte-identical to the Sheet log
// and progression history carries over.
//
// Custom workouts are keyed by workout_type (there is no split container),
// so the "Rebuild" prefix carries the split identity into the log.
const REBUILD_PRESET = [
  {
    name: 'Rebuild A — Squat',
    exercises: [
      'Back Squat', 'Bench Press', 'Chest-Supported DB Row',
      'Hanging Knee Raise', 'Calf Raise', 'Tibialis Raises', 'Wrist Curls',
    ],
  },
  {
    name: 'Rebuild B — Deadlift',
    exercises: [
      'Romanian Deadlift', 'Push Press', 'Weighted Pull-Ups',
      'Cable Face Pull', 'Single-Leg Calf Raise', 'Tibialis Raises', 'Dead Hangs',
    ],
  },
  {
    name: 'Rebuild C — Bench',
    exercises: [
      'Bench Press', 'Walking Lunges', 'Pull-Ups AMRAP',
      'Archer Push-Ups', 'Cable Crunch', 'Tibialis Raises', 'Reverse Curls',
    ],
  },
]

// ─── Mobility 3-day preset ─────────────────────────────────────
// Low-impact, calisthenics-led, ~45 min. Every day opens with the same short
// rehab/mobility block (so it can't be dropped off the end), then two main
// lifts, then one superset. Entries are [name, overrides]; anything not
// overridden comes from the catalog.
const WARMUP = [
  ['Couch Stretch', { sets: 1, reps: 60, note: '60s per side. Then 2 min deep squat hold and 8 thoracic rotations per side.' }],
  ['Dead Hangs', { sets: 1, reps: 30, note: 'One relaxed 30–45s hang.' }],
  ['Tibialis Raises', { sets: 1, reps: 20 }],
  ['Wrist Curls', { sets: 1, reps: 15, weight: 5, note: 'Light. Just warming the wrists.' }],
].map(([n, o]) => [n, { ...o, group: 'Warm-up', minimum: true }])

const main = (o) => ({ ...o, group: 'Main', minimum: true })
const pair = (o) => ({ ...o, group: 'Superset A' })

const MOBILITY_PRESET = [
  {
    name: 'Move A — Push + Legs',
    exercises: [
      ...WARMUP,
      ['DB Bench Press', main({ sets: 4, reps: 8, weight: 20, note: 'Wrists stacked over elbows. Add 2.5kg when all sets hit 10. At home: dips or handle push-ups.' })],
      ['Bulgarian Split Squat', main({ sets: 3, reps: 8, weight: 0, note: '8 per leg, slow down. Bodyweight until it is easy and the shin is quiet.' })],
      ['Pike Push-Ups', pair({ sets: 3, reps: 6, note: 'On handles or dumbbells to keep wrists straight.' })],
      ['Hollow Hold', pair({ sets: 3, reps: 20 })],
    ],
  },
  {
    name: 'Move B — Pull + Hinge',
    exercises: [
      ...WARMUP,
      ['Weighted Pull-Ups', main({ sets: 4, reps: 6, weight: 0, note: 'Bodyweight first. Add 2.5kg once all sets hit 8.' })],
      ['Romanian Deadlift', main({ sets: 3, reps: 8, weight: 50, note: 'Start light. At home: single-leg with a dumbbell.' })],
      ['Inverted Rows', pair({ sets: 3, reps: 10 })],
      ['Hanging Knee Raise', pair({ sets: 3, reps: 10 })],
    ],
  },
  {
    name: 'Move C — Skills',
    exercises: [
      ...WARMUP,
      ['L-Sit', main({ sets: 5, reps: 10, note: 'Tuck L-sit on dip bars or handles. Build 10 → 20s.' })],
      ['Archer Push-Ups', main({ sets: 4, reps: 5, note: '5 per side, on handles.' })],
      ['Cossack Squat', pair({ sets: 3, reps: 6 })],
      ['Single-Leg Calf Raise', pair({ sets: 3, reps: 10, weight: 0, note: '10 per leg. Build to 15, then add weight.' })],
    ],
  },
]

// ─── 4-day build ───────────────────────────────────────────────
// The original Upper/Lower split, rebuilt in stages so volume climbs slowly:
//   1  main lifts + one superset      (~35 min)
//   2  adds the second superset       (~40 min)
//   3  main lifts go from 3 to 4 sets (~45-50 min)
// Names don't change between stages, so logs carry straight through.
// Weights are restart weights: `easeIn` ignores numbers from before a layoff.
const warm = (sets, reps, more = {}) => ({ sets, reps, group: 'Warm-up', minimum: true, ...more })
const lift = (reps, weight, note) => ({ sets: 3, reps, weight, note, group: 'Main', minimum: true, grows: true })
const ssA = (reps, weight, note) => ({ sets: 3, reps, weight, note, group: 'Superset A' })
const ssB = (reps, weight, note) => ({ sets: 3, reps, weight, note, group: 'Superset B', from: 2 })

const UPPER_WARMUP = [
  ['Dead Hangs', warm(1, 30, { note: 'One relaxed 30s hang.' })],
  ['Wrist Curls', warm(1, 15, { weight: 5, note: 'Light. Just warming the wrists.' })],
]
const LOWER_WARMUP = [
  ['Couch Stretch', warm(1, 60, { note: '60s per side, then a 1 min deep squat hold.' })],
  ['Tibialis Raises', warm(1, 20)],
]

const BUILD_DAYS = [
  {
    name: 'Build Upper A — Chest + Back', weekday: 0,
    exercises: [
      ...UPPER_WARMUP,
      ['Bench Press', lift(8, 50, 'Add 2.5kg when all sets hit 8 with 2 left in the tank.')],
      ['Weighted Pull-Ups', lift(6, 0, 'Bodyweight first. Add 2.5kg once all sets hit 8.')],
      ['Incline DB Press', ssA(10, 15, 'Slow on the way down.')],
      ['Chest-Supported DB Row', ssA(10, 15, '1s squeeze, wrist neutral.')],
      ['DB Lateral Raise', ssB(14, 7)],
      ['Hammer Curls', ssB(10, 10, 'Strict, wrist neutral.')],
    ],
  },
  {
    name: 'Build Lower A — Quads', weekday: 1,
    exercises: [
      ...LOWER_WARMUP,
      ['Back Squat', lift(8, 50, 'Restart weight. Add 2.5kg when all sets are easy and the shin is quiet.')],
      ['Bulgarian Split Squat', ssA(8, 10, '8 per leg. Stop if the shin goes above 2 out of 10.')],
      ['Cable Crunch', ssA(13, 40)],
      ['Calf Raise', ssB(15, 10, 'Slow, full range. Stop if the shin goes above 2 out of 10.')],
      ['Hanging Knee Raise', ssB(10, 0)],
    ],
  },
  {
    name: 'Build Upper B — Shoulders + Back', weekday: 3,
    exercises: [
      ...UPPER_WARMUP,
      ['Push Press', lift(7, 30, 'Feet stay on the floor. Add 2.5kg when all sets are clean.')],
      ['Pull-Ups AMRAP', lift(8, 0, 'Stop 2 reps short of failure.')],
      ['Chest-Supported DB Row', ssA(10, 15, '1s squeeze, wrist neutral.')],
      ['Archer Push-Ups', ssA(6, 0, '6 per side, hands on dumbbells or handles.')],
      ['DB Lateral Raise', ssB(14, 7)],
      ['Overhead Tricep Extension', ssB(10, 12.5)],
    ],
  },
  {
    name: 'Build Lower B — Glutes + Hamstrings', weekday: 4,
    exercises: [
      ...LOWER_WARMUP,
      ['Romanian Deadlift', lift(8, 50, 'Restart weight. Add 2.5kg when all sets hit 8 cleanly.')],
      ['Barbell Hip Thrust', lift(10, 40, 'Full squeeze at top.')],
      ['Single-Leg Calf Raise', ssA(10, 0, '10 per leg. Stop if the shin goes above 2 out of 10.')],
      ['Weighted Plank', ssA(40, 0, 'Bodyweight first. Log SECONDS in reps.')],
      ['Cable Woodchopper', ssB(12, 15, '12 per side, controlled.')],
      ['Hanging Knee Raise', ssB(10, 0)],
    ],
  },
]

const BUILD_MINUTES = { 1: '~35 min', 2: '~40 min', 3: '~45-50 min' }

const buildStage = (stage) => BUILD_DAYS.map(day => ({
  ...day,
  duration: BUILD_MINUTES[stage],
  exercises: day.exercises
    .filter(([, o]) => (o.from || 1) <= stage)
    .map(([n, o]) => [n, { ...o, easeIn: true, sets: o.grows && stage === 3 ? 4 : o.sets }]),
}))

// The first N movements of each day form the "minimum session" — the ~20 min
// version surfaced by the toggle in GuidedSession. Presets with explicit
// overrides set `minimum` and `group` per exercise instead.
const MINIMUM_COUNT = 2

function buildPresetWorkout(day, phase) {
  return {
    name: day.name,
    title: day.name,
    duration: day.duration || '~45 min',
    phase,
    exercises: day.exercises.map((entry, i) => {
      const [exName, over] = Array.isArray(entry) ? entry : [entry, null]
      const info = exerciseInfo(exName)
      const minimum = over ? !!over.minimum : i < MINIMUM_COUNT
      return {
        name: exName,
        sets: over?.sets ?? info.sets,
        reps: over?.reps ?? info.reps,
        weight: over?.weight ?? info.weight,
        group: over?.group ?? (minimum ? 'Main' : 'Accessory'),
        category: info.category,
        muscleGroup: info.muscleGroup,
        ...(info.unit ? { unit: info.unit } : {}),
        ...((over?.note ?? info.note) ? { note: over?.note ?? info.note } : {}),
        minimum,
        ...(over?.easeIn ? { easeIn: true } : {}),
      }
    }),
  }
}

export default function RoutinesList() {
  const [tab, setTab] = useState('workouts')
  const [selected, setSelected] = useState(null)
  const [addingWorkout, setAddingWorkout] = useState(false)
  const [, forceTick] = useState(0)
  const openExercise = useAppStore(s => s.openExercise)
  const phase = activePhase()
  const order = workoutTypesInPhase(phase).filter(t => t !== 'Rest')
  const customWorkouts = getCustomWorkouts()

  if (selected) {
    return (
      <RoutineDetail
        workoutType={selected}
        onBack={() => { setSelected(null); forceTick(n => n + 1) }}
      />
    )
  }

  const handleDeleteWorkout = (name) => {
    if (!confirm(`Delete custom workout "${name}"? Logs in your Sheet are kept; only the workout definition is removed.`)) return
    deleteCustomWorkout(name)
    forceTick(n => n + 1)
  }

  const handleLoadBuild = (stage) => {
    if (!confirm(
      `Load Stage ${stage} of the 4-day build and put it on your calendar?\n\n` +
      `Sun Upper A · Mon Lower A · Wed Upper B · Thu Lower B\n\n` +
      `This replaces your current weekly schedule. Your logs are kept.`
    )) return
    const days = buildStage(stage)
    for (const day of days) addCustomWorkout(buildPresetWorkout(day, phase))
    for (let dow = 0; dow < 7; dow++) {
      setPatternEntry(phase, dow, days.find(d => d.weekday === dow)?.name || 'Rest')
    }
    forceTick(n => n + 1)
  }

  const handleLoadPreset = (preset) => {
    const clashes = preset.filter(d => customWorkouts[d.name]).map(d => d.name)
    if (clashes.length && !confirm(
      `These routines already exist and would be replaced:\n\n${clashes.join('\n')}\n\n` +
      `Your Sheet logs are kept either way. Continue?`
    )) return
    for (const day of preset) addCustomWorkout(buildPresetWorkout(day, phase))
    forceTick(n => n + 1)
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-4 pt-5 pb-3 flex-shrink-0">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold text-white">Routines</h1>
          <PhasePill phase={phase} />
        </div>
        <div className="flex gap-1 bg-bg-1 border border-bg-3 rounded-xl p-1 mt-3">
          {[['workouts', 'Workouts'], ['exercises', 'Exercises']].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === key ? 'bg-accent text-white' : 'text-txt-secondary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'exercises' ? (
        <ExerciseLibrary onPick={(ex) => openExercise(ex.name)} className="flex-1 min-h-0 px-4" />
      ) : (
        <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-3">
          {order.map(key => {
            const entry = PROGRAM[key] || customWorkouts[key]
            if (!entry) return null
            return (
              <WorkoutCard
                key={key}
                workoutType={key}
                entry={entry}
                isCustom={!PROGRAM[key]}
                onOpen={() => setSelected(key)}
                onDelete={() => handleDeleteWorkout(key)}
              />
            )
          })}

          <div className="bg-bg-1 border border-bg-4 rounded-xl p-3">
            <div className="text-white text-sm font-semibold">4-day build</div>
            <div className="text-txt-muted text-xs mt-0.5 mb-2.5">
              Your Upper/Lower split, brought back in stages. Start at 1, move up every 3 weeks or so.
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map(stage => (
                <button
                  key={stage}
                  onClick={() => handleLoadBuild(stage)}
                  className="bg-bg-3 text-white text-xs font-semibold rounded-lg py-2.5"
                >
                  Stage {stage}
                  <span className="block text-[11px] font-normal text-txt-muted">{BUILD_MINUTES[stage]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => setAddingWorkout(true)}
              className="bg-bg-1 border border-dashed border-bg-4 text-txt-secondary text-xs font-semibold rounded-xl py-3 flex items-center justify-center gap-1.5"
            >
              <Plus size={14} /> New workout
            </button>
            <button
              onClick={() => handleLoadPreset(MOBILITY_PRESET)}
              className="bg-bg-1 border border-dashed border-bg-4 text-txt-secondary text-xs font-semibold rounded-xl py-3 flex items-center justify-center gap-1.5"
            >
              <Download size={14} /> Load Move 3-day
            </button>
            <button
              onClick={() => handleLoadPreset(REBUILD_PRESET)}
              className="col-span-2 bg-bg-1 border border-dashed border-bg-4 text-txt-secondary text-xs font-semibold rounded-xl py-3 flex items-center justify-center gap-1.5"
            >
              <Download size={14} /> Load Rebuild preset
            </button>
          </div>
        </div>
      )}

      {addingWorkout && (
        <NewWorkoutModal
          defaultPhase={phase}
          onCancel={() => setAddingWorkout(false)}
          onSave={(w) => {
            addCustomWorkout(w)
            setAddingWorkout(false)
            forceTick(n => n + 1)
          }}
        />
      )}
    </div>
  )
}

// ─── Workout card ──────────────────────────────────────────────

function WorkoutCard({ workoutType, entry, isCustom, onOpen, onDelete }) {
  const exercises = exercisesFor(workoutType)
  const cover = exercises.slice(0, 5)
  const groups = [...new Set(exercises.map(e => e.muscleGroup))].slice(0, 4)

  return (
    <div className="bg-bg-1 border border-bg-3 rounded-2xl overflow-hidden">
      <button onClick={onOpen} className="w-full text-left">
        {cover.length > 0 && (
          <div className="relative flex h-[76px]">
            {cover.map((ex, i) => (
              <div key={ex.name + i} className="flex-1 min-w-0 border-r border-bg-1 last:border-0">
                <ExerciseThumb name={ex.name} size={76} className="!w-full !rounded-none" />
              </div>
            ))}
            <div className="absolute inset-0 bg-gradient-to-t from-bg-1 via-transparent to-transparent" />
          </div>
        )}
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="font-semibold text-white text-[15px] leading-tight truncate">{entry.title || workoutType}</p>
              {isCustom && (
                <span className="bg-accent/15 text-accent-light px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">Custom</span>
              )}
            </div>
            <p className="text-[11px] text-txt-muted mt-1">
              {exercises.length} exercise{exercises.length !== 1 ? 's' : ''} · {entry.duration || '~45 min'}
            </p>
            {groups.length > 0 && (
              <div className="flex flex-wrap gap-x-2.5 gap-y-1 mt-1.5">
                {groups.map(g => (
                  <span key={g} className="flex items-center gap-1 text-[10px] text-txt-secondary">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: GROUP_COLOR[g] || GROUP_COLOR.Other }} />
                    {g}
                  </span>
                ))}
              </div>
            )}
          </div>
          <ChevronRight size={16} className="text-txt-muted flex-shrink-0" />
        </div>
      </button>
      {isCustom && (
        <button
          onClick={onDelete}
          className="w-full border-t border-bg-3 text-[11px] text-txt-muted hover:text-danger py-2 flex items-center justify-center gap-1"
        >
          <Trash2 size={12} /> Delete workout
        </button>
      )}
    </div>
  )
}

// ─── Detail ─────────────────────────────────────────────────────

function RoutineDetail({ workoutType, onBack }) {
  const [, forceTick] = useState(0)
  const [adding, setAdding] = useState(false)
  const openQuickLog = useAppStore(s => s.openQuickLog)
  const startGuidedSession = useAppStore(s => s.startGuidedSession)
  const openExercise = useAppStore(s => s.openExercise)
  const { rows } = useSheetData()
  const phase = phaseFor(workoutType) || activePhase()

  const customNames = new Set([
    ...((getCustomWorkouts()[workoutType]?.exercises) || []).map(e => e.name),
    ...((getCustomExercises()[workoutType]) || []).map(e => e.name),
  ])
  const exercises = exercisesFor(workoutType)
    .filter(ex => getTrialStatus(phase, ex.name)?.status !== 'removed')

  const groups = {}
  for (const ex of exercises) (groups[ex.group || 'Custom'] ||= []).push(ex)

  const nextISO = findNextScheduledDate(workoutType)
  const duration = PROGRAM[workoutType]?.duration || getCustomWorkouts()[workoutType]?.duration || '~45 min'

  const handleDelete = (exerciseName) => {
    if (!confirm(`Remove "${exerciseName}" from ${workoutType}? Logs in your Sheet are kept.`)) return
    deleteCustomExercise(workoutType, exerciseName)
    forceTick(n => n + 1)
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center gap-2 px-3 py-2 bg-bg-1 border-b border-bg-3 flex-shrink-0">
        <button onClick={onBack} className="p-2 -ml-1 text-txt-secondary hover:text-white" aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-white font-bold text-sm truncate">{titleFor(workoutType)}</div>
          <div className="text-[11px] text-txt-muted">{exercises.length} exercises · {duration}</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {Object.entries(groups).map(([groupName, list]) => (
          <div key={groupName}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-accent-light px-1 mb-1.5">
              {groupName}
            </div>
            <div className="space-y-1.5">
              {list.map((ex, i) => (
                <ExerciseRow
                  key={ex.name + i}
                  ex={ex}
                  rows={rows}
                  phase={phase}
                  isCustom={customNames.has(ex.name)}
                  onOpen={() => openExercise(ex.name)}
                  onDelete={() => handleDelete(ex.name)}
                />
              ))}
            </div>
          </div>
        ))}

        <button
          onClick={() => setAdding(true)}
          className="w-full text-xs text-txt-secondary border border-dashed border-bg-4 rounded-xl py-3 flex items-center justify-center gap-1.5"
        >
          <Plus size={14} /> Add exercise
        </button>
      </div>

      <div className="flex-shrink-0 px-3 py-3 bg-bg-1 border-t border-bg-3 flex gap-2">
        <button
          onClick={() => openQuickLog(nextISO)}
          className="flex-1 bg-bg-2 border border-bg-3 text-white font-semibold text-sm rounded-2xl py-3.5 flex items-center justify-center gap-2"
        >
          <ClipboardList size={16} /> Quick log
        </button>
        <button
          onClick={() => startGuidedSession(nextISO)}
          className="flex-[1.4] bg-accent active:bg-accent-dark text-white font-bold text-sm rounded-2xl py-3.5 flex items-center justify-center gap-2"
        >
          <Play size={16} /> Start {prettyDate(nextISO)}
        </button>
      </div>

      {adding && (
        <AddExerciseModal
          existingGroups={Object.keys(groups)}
          taken={new Set(exercises.map(e => e.name))}
          onCancel={() => setAdding(false)}
          onSave={(ex) => {
            addCustomExercise(workoutType, ex)
            setAdding(false)
            forceTick(n => n + 1)
          }}
        />
      )}
    </div>
  )
}

function ExerciseRow({ ex, rows, phase, isCustom, onOpen, onDelete }) {
  const trial = getTrialStatus(phase, ex.name)
  const suggestion = useMemo(() => suggestNext(ex, rows), [ex, rows])
  const isTrial = trial?.status === 'pending' || (ex.trial && !trial)

  return (
    <div className="flex items-stretch bg-bg-1 border border-bg-3 rounded-xl overflow-hidden">
      <button onClick={onOpen} className="flex-1 min-w-0 flex items-center gap-3 p-2.5 text-left">
        <ExerciseThumb name={ex.name} size={52} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-white font-semibold text-sm leading-tight truncate">{ex.name}</span>
            {ex.minimum && <Tag tone="warn">Min</Tag>}
            {isTrial && <Tag tone="warn">Trial</Tag>}
            {trial?.status === 'cleared' && <Tag tone="success">Cleared</Tag>}
          </div>
          <div className="text-xs text-txt-secondary tabular-nums mt-0.5">{formatTarget(ex)}</div>
          {!suggestion.coldStart ? (
            <div className="text-[11px] text-accent-light mt-0.5 truncate">Next: {suggestion.headline}</div>
          ) : ex.note ? (
            <div className="text-[11px] text-txt-muted mt-0.5 truncate">{ex.note}</div>
          ) : null}
        </div>
      </button>
      {isCustom && (
        <button onClick={onDelete} className="px-3 text-txt-muted hover:text-danger border-l border-bg-3" aria-label={`Remove ${ex.name}`}>
          <Trash2 size={14} />
        </button>
      )}
    </div>
  )
}

function Tag({ tone, children }) {
  const cls = tone === 'success' ? 'bg-success/15 text-success' : 'bg-warn/15 text-warn'
  return <span className={`${cls} px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider flex-shrink-0`}>{children}</span>
}

// ─── Exercise library ──────────────────────────────────────────

/** Searchable, muscle-filterable list of every catalog exercise. */
function ExerciseLibrary({ onPick, taken, className = '' }) {
  const { rows } = useSheetData()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState(null)
  const all = useMemo(() => libraryExercises().slice().sort((a, b) => a.name.localeCompare(b.name)), [])

  const q = query.trim().toLowerCase()
  const list = all.filter(ex =>
    (!group || ex.muscleGroup === group) &&
    (!q || ex.name.toLowerCase().includes(q) || ex.equipment.includes(q) || ex.muscleGroup.toLowerCase().includes(q))
  )

  return (
    <div className={`flex flex-col ${className}`}>
      <div className="flex items-center gap-2 bg-bg-2 border border-bg-3 rounded-xl px-3 h-11 flex-shrink-0">
        <Search size={16} className="text-txt-muted flex-shrink-0" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={`Search ${all.length} exercises`}
          aria-label="Search exercises"
          className="flex-1 min-w-0 bg-transparent text-base text-white placeholder-txt-muted focus:outline-none"
        />
        {query && (
          <button onClick={() => setQuery('')} className="text-txt-muted p-1" aria-label="Clear search"><X size={15} /></button>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto py-2.5 flex-shrink-0 [scrollbar-width:none]">
        <FilterChip active={!group} onClick={() => setGroup(null)}>All</FilterChip>
        {MUSCLE_GROUP_LIST.map(g => (
          <FilterChip key={g} active={group === g} color={GROUP_COLOR[g]} onClick={() => setGroup(group === g ? null : g)}>
            {g}
          </FilterChip>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto space-y-1.5 pb-6 min-h-0">
        {list.map(ex => {
          const stats = statsFor(rows, ex.name)
          const added = taken?.has(ex.name)
          return (
            <button
              key={ex.name}
              onClick={() => onPick(ex)}
              disabled={added}
              className="w-full flex items-center gap-3 bg-bg-1 border border-bg-3 rounded-xl p-2 text-left disabled:opacity-40"
            >
              <ExerciseThumb name={ex.name} size={52} />
              <div className="flex-1 min-w-0">
                <div className="text-white font-semibold text-sm truncate">{ex.name}</div>
                <div className="flex items-center gap-1.5 text-[11px] text-txt-muted mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: GROUP_COLOR[ex.muscleGroup] }} />
                  {ex.muscleGroup} · {equipmentLabel(ex.equipment)}
                </div>
              </div>
              {added ? (
                <span className="text-[11px] text-txt-muted pr-1">Added</span>
              ) : stats ? (
                <span className="text-[11px] text-txt-secondary tabular-nums pr-1 text-right">
                  {stats.sessions}×<br /><span className="text-txt-muted">logged</span>
                </span>
              ) : null}
            </button>
          )
        })}
        {!list.length && (
          <p className="text-center text-sm text-txt-muted py-10">
            No exercise matches{q ? ` "${query.trim()}"` : ''}{group ? ` in ${group}` : ''}.
          </p>
        )}
      </div>
    </div>
  )
}

function FilterChip({ active, color, onClick, children }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex-shrink-0 flex items-center gap-1.5 text-xs font-semibold rounded-full px-3 h-8 border ${
        active ? 'bg-white text-black border-white' : 'bg-bg-1 text-txt-secondary border-bg-3'
      }`}
    >
      {color && <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  )
}

// ─── New Workout modal ─────────────────────────────────────────

function NewWorkoutModal({ defaultPhase, onCancel, onSave }) {
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [duration, setDuration] = useState('~45 min')
  const [phase, setPhase] = useState(defaultPhase || 'original')

  const submit = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    onSave({
      name: trimmed,
      title: title.trim() || trimmed,
      duration: duration.trim() || '~45 min',
      phase,
      exercises: [],
    })
  }

  return (
    <ModalShell title="New Workout" onCancel={onCancel}>
      <Field label="Name (shows in calendar / picker)">
        <input value={name} onChange={e => setName(e.target.value)}
               placeholder="e.g. Cardio + Mobility"
               className="modal-input"
               autoFocus />
      </Field>
      <Field label="Display title (optional)">
        <input value={title} onChange={e => setTitle(e.target.value)}
               placeholder="Defaults to name"
               className="modal-input" />
      </Field>
      <Field label="Duration label">
        <input value={duration} onChange={e => setDuration(e.target.value)}
               className="modal-input" />
      </Field>
      <Field label="Phase">
        <select value={phase} onChange={e => setPhase(e.target.value)} className="modal-input">
          <option value="original">Original</option>
          <option value="until-recovery">Until Recovery</option>
          <option value="strength-mobility">Strength + Mobility</option>
        </select>
      </Field>
      <ModalActions onCancel={onCancel} onSubmit={submit} disabled={!name.trim()} submitLabel="Create" />
    </ModalShell>
  )
}

// ─── Add Exercise modal ────────────────────────────────────────

function AddExerciseModal({ existingGroups, taken, onCancel, onSave }) {
  // 'library' = pick from the catalog; 'form' = review the numbers or type your own.
  const [mode, setMode] = useState('library')
  const [name, setName] = useState('')
  const [sets, setSets] = useState('3')
  const [reps, setReps] = useState('10')
  const [weight, setWeight] = useState('')
  const [group, setGroup] = useState(existingGroups?.[existingGroups.length - 1] || 'Accessory')
  const [category, setCategory] = useState('accessory')
  const [muscleGroup, setMuscleGroup] = useState('Chest')
  const [note, setNote] = useState('')
  const [unit, setUnit] = useState(null)

  const pick = (ex) => {
    setName(ex.name)
    setSets(String(ex.sets))
    setReps(String(ex.reps))
    setWeight(ex.weight ? String(ex.weight) : '')
    setCategory(ex.category)
    setMuscleGroup(ex.muscleGroup)
    setNote(ex.note || '')
    setUnit(ex.unit || null)
    setMode('form')
  }

  const submit = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    onSave({
      name: trimmed,
      sets: Number(sets) || 3,
      reps: Number(reps) || 0,
      weight: Number(weight) || 0,
      group: group.trim() || 'Custom',
      category,
      muscleGroup,
      ...(unit && category === 'time' ? { unit } : {}),
      note: note.trim(),
    })
  }

  return (
    <ModalShell title="Add exercise" onCancel={onCancel}>
      <div className="flex gap-1 bg-bg-2 border border-bg-3 rounded-lg p-1 -mt-1">
        {[['library', 'From library'], ['form', 'Custom']].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMode(key)}
            className={`flex-1 text-xs font-semibold rounded-md py-2 transition-colors ${mode === key ? 'bg-accent text-white' : 'text-txt-secondary'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'library' ? (
        <ExerciseLibrary onPick={pick} taken={taken} className="h-[60vh]" />
      ) : (
        <>
          {name.trim() && (
            <div className="flex items-center gap-3">
              <ExerciseThumb name={name.trim()} size={52} />
              <p className="text-[11px] text-txt-muted leading-snug">
                {exerciseInfo(name.trim()).img
                  ? 'Photo and history are matched by name.'
                  : 'No photo for this name — it gets a colour tile. History is still tracked by name.'}
              </p>
            </div>
          )}
          <Field label="Exercise name">
            <input value={name} onChange={e => setName(e.target.value)}
                   placeholder="e.g. Cable Pull-Through"
                   className="modal-input" />
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Sets"><input value={sets} onChange={e => setSets(e.target.value)} inputMode="numeric" className="modal-input text-center" /></Field>
            <Field label={category === 'time' ? 'Seconds' : 'Reps'}><input value={reps} onChange={e => setReps(e.target.value)} inputMode="numeric" className="modal-input text-center" /></Field>
            <Field label="Weight kg"><input value={weight} onChange={e => setWeight(e.target.value)} inputMode="decimal" placeholder="0" className="modal-input text-center" /></Field>
          </div>
          <Field label="Section (e.g. Main, Superset A)">
            <input value={group} onChange={e => setGroup(e.target.value)} className="modal-input" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Progression">
              <select value={category} onChange={e => setCategory(e.target.value)} className="modal-input">
                <option value="main">Main lift</option>
                <option value="weighted-bw">Weighted bodyweight</option>
                <option value="accessory">Accessory</option>
                <option value="rehab">Rehab</option>
                <option value="amrap">Max reps</option>
                <option value="time">Timed hold</option>
              </select>
            </Field>
            <Field label="Muscle group">
              <select value={muscleGroup} onChange={e => setMuscleGroup(e.target.value)} className="modal-input">
                {MUSCLE_GROUP_LIST.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Note (optional)">
            <input value={note} onChange={e => setNote(e.target.value)}
                   placeholder="Coaching cue, tempo, etc."
                   className="modal-input" />
          </Field>
          <ModalActions onCancel={onCancel} onSubmit={submit} disabled={!name.trim()} submitLabel="Add to workout" />
        </>
      )}
    </ModalShell>
  )
}

// ─── Modal scaffolding ─────────────────────────────────────────

function ModalShell({ title, onCancel, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-bg-1 w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl border border-bg-3 flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-bg-3">
          <h3 className="text-white font-bold text-base">{title}</h3>
          <button onClick={onCancel} className="p-1 text-txt-muted hover:text-white">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <style>{`.modal-input { width:100%; background:#1E1E1E; color:#fff; font-size:16px; border-radius:8px; padding:10px 12px; border:1px solid #272727; outline:none; }
          .modal-input:focus { border-color: #4F86F7; }`}</style>
          {children}
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-txt-secondary mb-1 tracking-wide">{label}</label>
      {children}
    </div>
  )
}

function ModalActions({ onCancel, onSubmit, disabled, submitLabel }) {
  return (
    <div className="px-5 py-4 border-t border-bg-3 flex gap-2 -mx-5 -mb-4">
      <button onClick={onCancel} className="flex-1 bg-bg-2 hover:bg-bg-3 text-white text-sm font-semibold rounded-lg py-2.5">
        Cancel
      </button>
      <button onClick={onSubmit} disabled={disabled}
              className="flex-1 bg-accent hover:bg-accent-dark disabled:opacity-40 text-white text-sm font-semibold rounded-lg py-2.5">
        {submitLabel}
      </button>
    </div>
  )
}

// ─── Visual helpers ────────────────────────────────────────────

function PhasePill({ phase }) {
  if (phase === 'until-recovery') {
    return (
      <span className="flex items-center gap-1 bg-warn/10 border border-warn/30 text-warn rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
        <Heart size={10} /> Recovery
      </span>
    )
  }
  if (phase === 'strength-mobility') {
    return (
      <span className="flex items-center gap-1 bg-success/10 border border-success/30 text-success rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
        <Zap size={10} /> Strength + Mobility
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1 bg-accent/10 border border-accent/30 text-accent-light rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
      <Activity size={10} /> Original
    </span>
  )
}

function findNextScheduledDate(workoutType) {
  const now = new Date()
  for (let i = 0; i < 14; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
    if (workoutTypeForDate(d) === workoutType) return toISODate(d)
  }
  return toISODate(now)
}

function prettyDate(iso) {
  const date = isoToDate(iso)
  const diffDays = Math.round((date - isoToDate(todayISO())) / 86_400_000)
  if (diffDays === 0) return 'today'
  if (diffDays === 1) return 'tomorrow'
  if (diffDays > 1 && diffDays < 7) return date.toLocaleDateString(undefined, { weekday: 'long' })
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// src/lib/program.js
// Workout catalog. Three phases coexist:
//   - "original": the baseline 4-day split.
//   - "until-recovery": a temporary upper-body-only program for the duration
//     of a tibial stress reaction.
//   - "strength-mobility": a 4-day bodyweight-biased A/B/C/D rotation.
// Switching phases never deletes data.
//
// Workouts only state what is specific to them — sets, reps, weight, the
// superset group and a coaching cue. What an exercise *is* (muscle group,
// progression category, equipment, photos) comes from the catalog in
// exercises.js, so a movement behaves the same in every workout it's in.
//
// Exercise NAMES are the join key for progression history. Reusing an exact
// name across workouts or phases shares its charts and last-session prefill.
//
// `trial: true` flags a movement as "verify no pain on first log" — see
// trialStatus in settings.js for state.

import { catalogEntry, MUSCLE_GROUPS, muscleGroupFor } from './exercises'
import {
  getCustomWorkouts as _getCustomWorkouts,
  getCustomExercises as _getCustomExercises,
} from './settings'

export { muscleGroupFor }
export const MUSCLE_GROUP_LIST = MUSCLE_GROUPS

/** A catalog exercise as programmed in one workout. */
function x(name, sets, reps, weight, group, note, extra) {
  const def = catalogEntry(name)
  if (!def) throw new Error(`program.js references "${name}", which is not in the exercise catalog`)
  return {
    name,
    sets, reps, weight, group,
    category: def.category,
    muscleGroup: def.muscleGroup,
    ...(def.unit ? { unit: def.unit } : {}),
    ...(note ? { note } : {}),
    ...extra,
  }
}

export const WORKOUT_TYPES_ORIGINAL = ['Upper A', 'Lower A', 'Upper B', 'Lower B', 'Calisthenics Push', 'Calisthenics Pull', 'Rest']
export const WORKOUT_TYPES_RECOVERY = [
  'Upper A - Until Recovery',
  'Recovery + Core A - Until Recovery',
  'Upper B - Until Recovery',
  'Recovery + Core B - Until Recovery',
  'Rest',
]
export const WORKOUT_TYPES_STRENGTH_MOBILITY = [
  'Pull + Posterior',
  'Push + Pyramid',
  'Run + Mobility',
  'Full-Body Stamina',
  'Rest',
]
export const PROGRAM = {
  'Upper A': {
    title: 'Upper A — Chest + Back',
    duration: '~55 min',
    phase: 'original',
    exercises: [
      x('Bench Press', 4, 5, 72.5, 'Main', '2s pause on set 1. Add 2.5kg when all sets clean.'),
      x('Weighted Pull-Ups', 4, 5, 5, 'Main', '+5kg belt or DB between feet.'),
      x('Incline DB Press', 3, 10, 20, 'Superset A', '3s eccentric, full stretch at bottom.'),
      x('Chest-Supported DB Row', 3, 10, 25, 'Superset A', '1s squeeze, wrist neutral.'),
      x('DB Lateral Raise', 3, 14, 7, 'Superset B', 'Pinky up, no momentum.'),
      x('Cable Face Pull', 3, 14, 30, 'Superset B', 'Elbows high, pull to forehead.'),
      x('Reverse Curls', 3, 12, 15, 'Superset C — Wrist Rehab', 'EZ bar, slow eccentric.'),
      x('Wrist Curls', 3, 15, 7.5, 'Superset C — Wrist Rehab', 'Forearm on bench, palms up.'),
    ],
  },

  'Lower A': {
    title: 'Lower A — Quads Focus',
    duration: '~50 min',
    phase: 'original',
    exercises: [
      x('Back Squat', 4, 7, 70, 'Main', 'Add 2.5kg when top set hits 8 clean.'),
      x('Walking Lunges', 3, 10, 10, 'Superset A', '10/leg. Replaces Bulgarian split squats.'),
      x('Cable Crunch', 3, 13, 50, 'Superset A', 'Kneel, elbows to knees.'),
      x('Spanish Squat', 3, 13, 10, 'Superset B', 'Band or cable, knees track toes.'),
      x('Hanging Knee Raise', 3, 11, 0, 'Superset B', 'Bodyweight. Controlled.'),
      x('Calf Raise', 3, 15, 20, 'Superset C — Shin Rehab', 'Full ROM, 1s pause at top.'),
      x('Tibialis Raises', 3, 20, 0, 'Superset C — Shin Rehab', 'Bodyweight. Overpronation fix.'),
    ],
  },

  'Upper B': {
    title: 'Upper B — Shoulders + Back',
    duration: '~55 min',
    phase: 'original',
    exercises: [
      x('Push Press', 4, 7, 40, 'Main', 'Standing BB. Replaces seated OHP.'),
      x('Pull-Ups AMRAP', 3, 0, 0, 'Main', 'Bodyweight max reps. Last 2 reps = 5s slow negative.'),
      x('Chest-Supported DB Row', 4, 9, 30, 'Superset A', 'Heavier than Upper A.'),
      x('Archer Push-Ups', 4, 8, 0, 'Superset A', '8/side. Bodyweight, slow, full reach.'),
      x('Single-Arm Lat Pulldown', 3, 10, 17.5, 'Superset B', '10/side. Full stretch at top.'),
      x('DB Lateral Raise', 3, 13, 7, 'Superset B', 'Slight forward lean.'),
      x('Hammer Curls', 3, 11, 12.5, 'Superset C', 'Strict, wrist neutral.'),
      x('Dead Hangs', 3, 0, 0, 'Superset C', 'Max time. Log SECONDS in reps column.'),
    ],
  },

  'Lower B': {
    title: 'Lower B — Glutes + Hamstrings',
    duration: '~50 min',
    phase: 'original',
    exercises: [
      x('Romanian Deadlift', 4, 7, 62.5, 'Main', 'Add 5kg when top set hits 8.'),
      x('Barbell Hip Thrust', 3, 11, 60, 'Main', 'Full squeeze at top.'),
      x('Walking Lunges', 3, 8, 12.5, 'Superset A', '8/leg. Glute bias, forward lean.'),
      x('Weighted Plank', 3, 45, 15, 'Superset A', '15kg plate. Log SECONDS in reps column.'),
      x('Single-Leg Calf Raise', 3, 10, 10, 'Superset B', '10/leg. Full ROM.'),
      x('Tibialis Raises', 3, 20, 0, 'Superset B', 'Heels on wall.'),
      x('Cable Woodchopper', 3, 12, 20, 'Superset C — Stability', '12/side. Rotational, controlled.'),
      x('Single-Leg Balance', 3, 30, 0, 'Superset C — Stability', '30s/side. Folded towel. Log SECONDS in reps.'),
    ],
  },

  'Upper A - Until Recovery': {
    title: 'Upper A — Recovery (Chest, Back, Arms)',
    duration: '~60 min',
    phase: 'until-recovery',
    exercises: [
      x('Bench Press', 4, 5, 72.5, 'Main', '2s pause on set 1.'),
      x('Weighted Pull-Ups', 4, 5, 5, 'Main', '+5kg belt or DB between feet.'),
      x('Incline DB Press', 4, 8, 20, 'Superset A', '3s eccentric.'),
      x('Chest-Supported DB Row', 4, 10, 25, 'Superset A', '1s squeeze.'),
      x('DB Flyes', 3, 12, 10, 'Superset B', 'Full stretch.'),
      x('Single-Arm Lat Pulldown', 3, 10, 17.5, 'Superset B', '10/side. Full stretch top.'),
      x('EZ Bar Curl', 4, 8, 20, 'Superset C', 'Strict.'),
      x('Close-Grip Bench Press', 4, 8, 50, 'Superset C', 'Elbows tucked.'),
      x('Reverse Curls', 3, 12, 15, 'Superset D — Wrist Rehab', 'EZ bar, slow eccentric.'),
      x('Wrist Curls', 3, 15, 7.5, 'Superset D — Wrist Rehab', 'Forearm on bench, palms up.'),
    ],
  },

  'Recovery + Core A - Until Recovery': {
    title: 'Recovery + Core A — Back, Arms, Core',
    duration: '~55 min',
    phase: 'until-recovery',
    exercises: [
      x('Seated Cable Row (Heavy)', 4, 8, 50, 'Main', '+2.5kg when clean.'),
      x('Lat Pulldown (Heavy)', 4, 8, 50, 'Main', '+2.5kg when clean.'),
      x('Hammer Curls', 4, 10, 12.5, 'Superset A', 'Strict, wrist neutral.'),
      x('Overhead Tricep Extension', 4, 10, 15, 'Superset A', 'Full stretch overhead.'),
      x('Reverse Wrist Curls', 3, 15, 5, 'Superset B — Forearm', 'Palms down.'),
      x('Plate Pinches', 3, 30, 10, 'Superset B — Forearm', '2x10kg plates pinched. Log SECONDS in reps.'),
      x('Cable Crunch', 3, 13, 50, 'Superset C — Core', 'Kneel, elbows to knees.'),
      x('Pallof Press', 3, 12, 15, 'Superset C — Core', '12/side. Hold tension.'),
      x('Hanging Knee Raise', 3, 11, 0, 'Superset D — Core', 'Bodyweight. Controlled.'),
      x('Lying Leg Curl', 3, 12, 20, 'Superset D — Core', 'TRIAL — stop if focal shin pain. Load is at the cuff, not axial.', { trial: true }),
    ],
  },

  'Upper B - Until Recovery': {
    title: 'Upper B — Recovery (Shoulders, Back, Arms)',
    duration: '~60 min',
    phase: 'until-recovery',
    exercises: [
      x('Seated DB Shoulder Press', 4, 7, 22.5, 'Main', '+1kg/DB when clean. Replaces Push Press for the recovery phase.'),
      x('Pull-Ups AMRAP', 3, 0, 0, 'Main', 'Bodyweight max reps. Last 2 = 5s slow negative.'),
      x('Chest-Supported DB Row', 4, 9, 30, 'Superset A', 'Heavier.'),
      x('Archer Push-Ups', 4, 8, 0, 'Superset A', '8/side. Bodyweight, slow.'),
      x('DB Lateral Raise', 4, 12, 7, 'Superset B', 'Pinky up.'),
      x('Cable Face Pull', 4, 14, 30, 'Superset B', 'Elbows high.'),
      x('Incline DB Curl', 4, 10, 10, 'Superset C', 'Bench at 60°.'),
      x('DB Skullcrushers', 4, 10, 12.5, 'Superset C', 'Full ROM.'),
      x('Hammer Curls', 3, 11, 12.5, 'Superset D', 'Strict.'),
      x('Dead Hangs', 3, 0, 0, 'Superset D', 'Max time. Step UP to bar (no jump).'),
    ],
  },

  'Recovery + Core B - Until Recovery': {
    title: 'Recovery + Core B — Push, Pull, Core',
    duration: '~55 min',
    phase: 'until-recovery',
    exercises: [
      x('Incline Bench Press', 4, 6, 55, 'Main', '+2.5kg when clean.'),
      x('Weighted Chin-Ups', 4, 6, 2.5, 'Main', '+2.5kg when clean.'),
      x('Cable Crossovers', 4, 12, 15, 'Superset A', 'High-to-low, squeeze.'),
      x('Push-Ups', 4, 0, 0, 'Superset A', 'Max reps. Step UP to position (no jumping).'),
      x('Cable Curl', 4, 10, 25, 'Superset B', 'Constant tension.'),
      x('Tricep Pushdown', 4, 12, 25, 'Superset B', 'Full ROM.'),
      x("Farmer's Carry Static Hold", 3, 30, 25, 'Superset C — Forearm', '25kg DBs. Log SECONDS. Hold static — DO NOT walk.'),
      x('Wrist Roller', 3, 2, 5, 'Superset C — Forearm', '2 rolls up + down. Or sub Wrist Curls 3×15 @ 7.5kg.'),
      x('Weighted Plank', 3, 45, 15, 'Superset D — Core', '15kg plate. Log SECONDS.'),
      x('Side Plank', 3, 30, 0, 'Superset D — Core', '30s/side. Log SECONDS.'),
    ],
  },

  'Pull + Posterior': {
    title: 'Pull + Posterior — Day A',
    duration: '~40 min',
    phase: 'strength-mobility',
    exercises: [
      x('Deadlift', 4, 5, 80, 'Main', 'Anchor lift. +2.5kg/wk when clean at RPE ≤8.'),
      x('Weighted Pull-Ups', 4, 5, 7.5, 'Main', 'Backpack or DB. +2.5kg every 2 weeks.'),
      x('Single-Arm DB Row', 3, 8, 35, 'Superset A', 'Heavy. RPE 9 on last set.'),
      x('Lat Pulldown', 3, 10, 50, 'Superset B'),
      x('Wrist Curls', 3, 15, 7.5, 'Superset B'),
      x('Cable Face Pull', 3, 15, 30, 'Superset C', 'Elbows high.'),
      x('Dead Hangs', 3, 0, 0, 'Superset C', 'Beat 45s. Log SECONDS in reps column.'),
    ],
  },

  'Push + Pyramid': {
    title: 'Push + Pyramid — Day B',
    duration: '~35 min',
    phase: 'strength-mobility',
    exercises: [
      x('Bench Press', 4, 5, 75, 'Main', '+1.25kg/wk.'),
      x('Weighted Push-Ups', 3, 8, 10, 'Main', 'Backpack.'),
      x('DB Lateral Raise', 3, 12, 7, 'Superset A'),
      x('Bodyweight Squats', 2, 0, 0, 'Pyramid Ladder', 'Pyramid 1→5→1 at level 3. Log total reps.'),
      x('Push-Ups', 2, 0, 0, 'Pyramid Ladder', 'Part of ladder.'),
      x('Inverted Rows', 2, 0, 0, 'Pyramid Ladder', 'Part of ladder.'),
      x('Pike Push-Ups', 2, 0, 0, 'Pyramid Ladder', 'Part of ladder.'),
      x('Pull-Ups', 2, 0, 0, 'Pyramid Ladder', 'Top of pyramid.'),
    ],
  },

  'Run + Mobility': {
    title: 'Run + Mobility — Day C',
    duration: '~30 min',
    phase: 'strength-mobility',
    exercises: [
      x('Easy Run', 1, 0, 0, 'Aerobic', '20-25 min Z2. If tibia talks, walk that day.'),
      x("World's Greatest Stretch", 2, 0, 0, 'Mobility', '60s/side. Log total seconds.'),
      x('Couch Stretch', 2, 0, 0, 'Mobility', '90s/side.'),
      x('Dead Hangs', 2, 0, 0, 'Mobility', '60s decompression.'),
    ],
  },

  'Full-Body Stamina': {
    title: 'Full-Body Stamina — Day D',
    duration: '~45 min',
    phase: 'strength-mobility',
    exercises: [
      x('Deadlift', 3, 8, 65, 'Main', 'Volume day. Lighter than Day A.'),
      x('Pull-Ups AMRAP', 3, 0, 0, 'Main', 'Beat 14+ first set.'),
      x('Single-Arm DB Press', 3, 8, 20, 'Superset A'),
      x('Walking Lunges', 3, 20, 15, 'Superset A', '20 steps total. DBs in each hand.'),
      x('Push-Ups EMOM', 1, 60, 0, 'Finisher EMOM', 'EMOM 20: 12 reps min 1. Log total reps.'),
      x('Pull-Ups EMOM', 1, 30, 0, 'Finisher EMOM', '6 reps min 2. Log total reps.'),
      x('Squat EMOM', 1, 100, 0, 'Finisher EMOM', '20 reps min 3. Log total reps.'),
      x('Dead Hangs EMOM', 1, 150, 0, 'Finisher EMOM', '30s × 5 rounds. Log total SECONDS.'),
    ],
  },

  'Calisthenics Push': {
    title: 'Calisthenics Push — Chest, Shoulders, Triceps',
    duration: '~35 min',
    phase: 'original',
    exercises: [
      x('Push-Ups', 4, 0, 0, 'Main', 'AMRAP. Beat last + 1.'),
      x('Dips', 4, 0, 0, 'Main', 'AMRAP. Strict, full ROM.'),
      x('Pike Push-Ups', 3, 0, 0, 'Superset A', 'AMRAP. Hips high.'),
      x('Archer Push-Ups', 3, 8, 0, 'Superset A', '8/side. Slow.'),
      x('Diamond Push-Ups', 3, 0, 0, 'Superset B', 'AMRAP. Elbows tight.'),
      x('Plank', 3, 45, 0, 'Superset B', 'Bodyweight. Log SECONDS in reps.'),
    ],
  },

  'Calisthenics Pull': {
    title: 'Calisthenics Pull — Back, Biceps, Core',
    duration: '~35 min',
    phase: 'original',
    exercises: [
      x('Pull-Ups', 4, 0, 0, 'Main', 'AMRAP. Beat last + 1.'),
      x('Chin-Ups', 4, 0, 0, 'Main', 'AMRAP. Supinated grip.'),
      x('Inverted Rows', 3, 10, 0, 'Superset A', 'Bar at hip height. Squeeze.'),
      x('Hanging Leg Raises', 3, 8, 0, 'Superset A', 'Strict, no swing.'),
      x('Dead Hangs', 3, 0, 0, 'Superset B', 'Max time. Log SECONDS in reps.'),
      x('Hollow Hold', 3, 30, 0, 'Superset B', 'Log SECONDS in reps.'),
    ],
  },
}

/** Lookup exercises for a workout_type. Returns [] for Rest / unknown.
 *  Includes user-added custom exercises appended to the end. */
export function exercisesFor(workoutType) {
  const builtin = PROGRAM[workoutType]?.exercises
  const customWorkout = _getCustomWorkouts()[workoutType]?.exercises
  const customExtras = _getCustomExercises()[workoutType] || []
  if (builtin) return [...builtin, ...customExtras]
  if (customWorkout) return [...customWorkout, ...customExtras]
  return []
}

/** Lookup the display title for a workout_type. */
export function titleFor(workoutType) {
  if (PROGRAM[workoutType]) return PROGRAM[workoutType].title
  const cw = _getCustomWorkouts()[workoutType]
  if (cw) return cw.title || workoutType
  return workoutType
}

/** Phase a workout belongs to ('original' | 'until-recovery' | 'strength-mobility' | null for Rest). */
export function phaseFor(workoutType) {
  if (PROGRAM[workoutType]) return PROGRAM[workoutType].phase
  const cw = _getCustomWorkouts()[workoutType]
  return cw?.phase || null
}

/** All workout types for a given phase, in display order. Includes custom. */
export function workoutTypesInPhase(phase) {
  let base
  if (phase === 'until-recovery') base = WORKOUT_TYPES_RECOVERY
  else if (phase === 'strength-mobility') base = WORKOUT_TYPES_STRENGTH_MOBILITY
  else base = WORKOUT_TYPES_ORIGINAL
  const customNames = Object.entries(_getCustomWorkouts())
    .filter(([, w]) => (w.phase || 'original') === phase)
    .map(([name]) => name)
  // Insert custom names before "Rest" so Rest stays last
  const withoutRest = base.filter(t => t !== 'Rest')
  return [...withoutRest, ...customNames, 'Rest']
}

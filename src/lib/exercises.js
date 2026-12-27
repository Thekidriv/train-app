// src/lib/exercises.js
// The exercise catalog — the single place an exercise is defined.
//
// Every movement the app knows about lives in CATALOG exactly once: its
// muscle group, progression category, equipment and library defaults.
// Workouts in program.js reference these by name and only state what is
// specific to that workout (sets / reps / weight / superset group / cue).
//
// NAMES are the join key to the Google Sheet log and are matched
// case-sensitively, so renaming an entry here orphans its history.
//
// `category` drives the suggestion engine:
//   'main'        — barbell/DB compound; +2.5kg when clean at RPE ≤8
//   'weighted-bw' — weighted bodyweight (pull-ups, chin-ups); +2.5kg
//   'accessory'   — higher-rep iso/secondary; +1kg when top of range hit
//   'rehab'       — form-priority; +1kg max, only if previous was clean
//   'amrap'       — bodyweight max-rep; beat last + 1
//   'time'        — time-hold; beat last + 5s (seconds go in the reps column)
//
// `base` marks a programming variant ("Pull-Ups EMOM") that borrows the
// photos and muscle data of another entry and is hidden from the library.
//
// Photos, worked muscles and how-to steps are generated into src/data by
// scripts/exercise-media/build.py.

import MEDIA from '../data/exerciseMedia.json'
import { getCustomWorkouts, getCustomExercises } from './settings'

export const MUSCLE_GROUPS = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps',
  'Forearms', 'Legs', 'Calves/Shins', 'Core', 'Conditioning',
]

export const GROUP_COLOR = {
  Chest: '#F2695C',
  Back: '#3DBFB0',
  Shoulders: '#F2B84B',
  Biceps: '#9B8AF0',
  Triceps: '#E879B4',
  Forearms: '#F08D4F',
  Legs: '#46C98B',
  'Calves/Shins': '#39BCD6',
  Core: '#5B9BF5',
  Conditioning: '#C9CDD4',
  Other: '#7A7A7A',
}

const EQUIPMENT = [
  ['barbell', 'Barbell'], ['dumbbell', 'Dumbbell'], ['cable', 'Cable'], ['machine', 'Machine'],
  ['bodyweight', 'Bodyweight'], ['kettlebell', 'Kettlebell'], ['band', 'Band'], ['plate', 'Plate'],
  ['cardio', 'Cardio'], ['other', 'Other'],
]
const EQUIPMENT_LABEL = Object.fromEntries(EQUIPMENT)
export const equipmentLabel = (key) => EQUIPMENT_LABEL[key] || 'Other'

export const CATEGORY_LABEL = {
  main: 'Main lift',
  'weighted-bw': 'Weighted bodyweight',
  accessory: 'Accessory',
  rehab: 'Rehab',
  amrap: 'Max reps',
  time: 'Timed hold',
}

export const CATALOG = [
  // ─── Chest ───────────────────────────────────────────────────
  { name: 'Archer Push-Ups', muscleGroup: 'Chest', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 8, weight: 0, note: '8/side. Slow, full reach.' },
  { name: 'Bench Press', muscleGroup: 'Chest', category: 'main', equipment: 'barbell', sets: 4, reps: 5, weight: 72.5, note: '2s pause on set 1. Add 2.5kg when all sets clean.' },
  { name: 'Cable Crossovers', muscleGroup: 'Chest', category: 'accessory', equipment: 'cable', sets: 4, reps: 12, weight: 15, note: 'High-to-low, squeeze.' },
  { name: 'DB Bench Press', muscleGroup: 'Chest', category: 'main', equipment: 'dumbbell', sets: 4, reps: 8, weight: 25, note: 'Full stretch, elbows ~45°.' },
  { name: 'DB Flyes', muscleGroup: 'Chest', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 12, weight: 10, note: 'Full stretch.' },
  { name: 'Decline Bench Press', muscleGroup: 'Chest', category: 'main', equipment: 'barbell', sets: 4, reps: 6, weight: 60, note: 'Touch low on the chest.' },
  { name: 'Decline Push-Ups', muscleGroup: 'Chest', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'AMRAP. Feet elevated.' },
  { name: 'Incline Bench Press', muscleGroup: 'Chest', category: 'main', equipment: 'barbell', sets: 4, reps: 6, weight: 55, note: '+2.5kg when clean.' },
  { name: 'Incline DB Flyes', muscleGroup: 'Chest', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 12, weight: 10, note: 'Slight elbow bend, big stretch.' },
  { name: 'Incline DB Press', muscleGroup: 'Chest', category: 'accessory', equipment: 'dumbbell', sets: 4, reps: 8, weight: 20, note: '3s eccentric, full stretch.' },
  { name: 'Incline Push-Ups', muscleGroup: 'Chest', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'AMRAP. Hands elevated.' },
  { name: 'Machine Chest Press', muscleGroup: 'Chest', category: 'accessory', equipment: 'machine', sets: 3, reps: 10, weight: 40, note: 'Controlled, no lockout bounce.' },
  { name: 'Pec Deck', muscleGroup: 'Chest', category: 'accessory', equipment: 'machine', sets: 3, reps: 12, weight: 30, note: '1s squeeze at midline.' },
  { name: 'Push-Ups', muscleGroup: 'Chest', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'AMRAP. Strict, chest to floor.' },
  { name: 'Push-Ups EMOM', muscleGroup: 'Chest', category: 'amrap', equipment: 'bodyweight', sets: 1, reps: 60, weight: 0, base: 'Push-Ups', note: 'EMOM 20: 12 reps min 1. Log total reps.' },
  { name: 'Weighted Push-Ups', muscleGroup: 'Chest', category: 'weighted-bw', equipment: 'bodyweight', sets: 3, reps: 8, weight: 10, base: 'Push-Ups', note: 'Backpack.' },

  // ─── Back ────────────────────────────────────────────────────
  { name: 'Back Extension', muscleGroup: 'Back', category: 'accessory', equipment: 'bodyweight', sets: 3, reps: 12, weight: 0, note: 'Neutral spine, glutes finish it.' },
  { name: 'Barbell Row', muscleGroup: 'Back', category: 'main', equipment: 'barbell', sets: 4, reps: 8, weight: 50, note: 'Flat back, pull to the lower ribs.' },
  { name: 'Barbell Shrug', muscleGroup: 'Back', category: 'accessory', equipment: 'barbell', sets: 3, reps: 12, weight: 60, note: 'Straight up, 1s hold.' },
  { name: 'Chest-Supported DB Row', muscleGroup: 'Back', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 10, weight: 25, note: '1s squeeze, wrist neutral.' },
  { name: 'Chin-Ups', muscleGroup: 'Back', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'Supinated grip. Strict.' },
  { name: 'Close-Grip Lat Pulldown', muscleGroup: 'Back', category: 'accessory', equipment: 'cable', sets: 3, reps: 10, weight: 45, note: 'Elbows to the ribs.' },
  { name: 'DB Shrug', muscleGroup: 'Back', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 12, weight: 25, note: 'Straight up, 1s hold.' },
  { name: 'Inverted Rows', muscleGroup: 'Back', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 10, weight: 0, note: 'Bar at hip height. Squeeze.' },
  { name: 'Lat Pulldown', muscleGroup: 'Back', category: 'accessory', equipment: 'cable', sets: 4, reps: 8, weight: 50, note: '+2.5kg when clean.' },
  { name: 'Lat Pulldown (Heavy)', muscleGroup: 'Back', category: 'main', equipment: 'cable', sets: 4, reps: 8, weight: 50, base: 'Lat Pulldown', note: '+2.5kg when clean.' },
  { name: 'Muscle-Ups', muscleGroup: 'Back', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'AMRAP. Strict transition.' },
  { name: 'Pull-Ups', muscleGroup: 'Back', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'Bodyweight max reps. Strict.' },
  { name: 'Pull-Ups AMRAP', muscleGroup: 'Back', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, base: 'Pull-Ups', note: 'Bodyweight max reps. Last 2 reps = 5s slow negative.' },
  { name: 'Pull-Ups EMOM', muscleGroup: 'Back', category: 'amrap', equipment: 'bodyweight', sets: 1, reps: 30, weight: 0, base: 'Pull-Ups', note: '6 reps min 2. Log total reps.' },
  { name: 'Rack Pull', muscleGroup: 'Back', category: 'main', equipment: 'barbell', sets: 3, reps: 5, weight: 90, note: 'Bar just below the knee.' },
  { name: 'Seated Cable Row', muscleGroup: 'Back', category: 'main', equipment: 'cable', sets: 4, reps: 8, weight: 50, note: 'Chest tall, pull to the navel.' },
  { name: 'Seated Cable Row (Heavy)', muscleGroup: 'Back', category: 'main', equipment: 'cable', sets: 4, reps: 8, weight: 50, base: 'Seated Cable Row', note: '+2.5kg when clean.' },
  { name: 'Single-Arm DB Row', muscleGroup: 'Back', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 8, weight: 35, note: 'Heavy. RPE 9 on last set.' },
  { name: 'Single-Arm Lat Pulldown', muscleGroup: 'Back', category: 'accessory', equipment: 'cable', sets: 3, reps: 10, weight: 17.5, note: '10/side. Full stretch at top.' },
  { name: 'Straight-Arm Pulldown', muscleGroup: 'Back', category: 'accessory', equipment: 'cable', sets: 3, reps: 12, weight: 25, note: 'Arms long, lats do the work.' },
  { name: 'Superman', muscleGroup: 'Back', category: 'time', equipment: 'bodyweight', sets: 3, reps: 30, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: 'T-Bar Row', muscleGroup: 'Back', category: 'main', equipment: 'barbell', sets: 4, reps: 8, weight: 40, note: 'Chest up, squeeze the mid-back.' },
  { name: 'Weighted Chin-Ups', muscleGroup: 'Back', category: 'weighted-bw', equipment: 'bodyweight', sets: 4, reps: 6, weight: 2.5, base: 'Chin-Ups', note: '+2.5kg when clean.' },
  { name: 'Weighted Pull-Ups', muscleGroup: 'Back', category: 'weighted-bw', equipment: 'bodyweight', sets: 4, reps: 5, weight: 5, note: '+5kg belt or DB between feet.' },

  // ─── Shoulders ───────────────────────────────────────────────
  { name: 'Arnold Press', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 10, weight: 15, note: 'Rotate through the press.' },
  { name: 'Cable Face Pull', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'cable', sets: 3, reps: 14, weight: 30, note: 'Elbows high, pull to forehead.' },
  { name: 'DB Front Raise', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 12, weight: 7, note: 'To eye level, no swing.' },
  { name: 'DB Lateral Raise', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 14, weight: 7, note: 'Pinky up, no momentum.' },
  { name: 'Handstand Push-Ups', muscleGroup: 'Shoulders', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'AMRAP. Wall-supported.' },
  { name: 'Machine Shoulder Press', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'machine', sets: 3, reps: 10, weight: 30, note: 'Full ROM.' },
  { name: 'Overhead Press', muscleGroup: 'Shoulders', category: 'main', equipment: 'barbell', sets: 4, reps: 6, weight: 40, note: 'Strict. Squeeze glutes, no lean-back.' },
  { name: 'Pike Push-Ups', muscleGroup: 'Shoulders', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'Hips high, head between hands.' },
  { name: 'Push Press', muscleGroup: 'Shoulders', category: 'main', equipment: 'barbell', sets: 4, reps: 7, weight: 40, note: 'Standing BB. Replaces seated OHP.' },
  { name: 'Rear Delt Fly', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 14, weight: 6, note: 'Lead with the elbows.' },
  { name: 'Reverse Pec Deck', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'machine', sets: 3, reps: 14, weight: 25, note: 'Lead with the elbows.' },
  { name: 'Seated DB Shoulder Press', muscleGroup: 'Shoulders', category: 'main', equipment: 'dumbbell', sets: 4, reps: 8, weight: 17.5, note: '+1kg/DB when clean.' },
  { name: 'Single-Arm DB Press', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 8, weight: 20 },
  { name: 'Upright Row', muscleGroup: 'Shoulders', category: 'accessory', equipment: 'barbell', sets: 3, reps: 12, weight: 25, note: 'Elbows no higher than shoulders.' },

  // ─── Biceps ──────────────────────────────────────────────────
  { name: 'Barbell Curl', muscleGroup: 'Biceps', category: 'accessory', equipment: 'barbell', sets: 3, reps: 10, weight: 25, note: 'Strict, elbows pinned.' },
  { name: 'Cable Curl', muscleGroup: 'Biceps', category: 'accessory', equipment: 'cable', sets: 4, reps: 10, weight: 25, note: 'Constant tension.' },
  { name: 'Concentration Curl', muscleGroup: 'Biceps', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 12, weight: 10, note: 'Slow, squeeze the peak.' },
  { name: 'DB Curl', muscleGroup: 'Biceps', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 10, weight: 12.5, note: 'Supinate at the top.' },
  { name: 'EZ Bar Curl', muscleGroup: 'Biceps', category: 'accessory', equipment: 'barbell', sets: 4, reps: 8, weight: 20, note: 'Strict.' },
  { name: 'Hammer Curls', muscleGroup: 'Biceps', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 11, weight: 12.5, note: 'Strict, wrist neutral.' },
  { name: 'Incline DB Curl', muscleGroup: 'Biceps', category: 'accessory', equipment: 'dumbbell', sets: 4, reps: 10, weight: 10, note: 'Bench at 60°.' },
  { name: 'Preacher Curl', muscleGroup: 'Biceps', category: 'accessory', equipment: 'barbell', sets: 3, reps: 10, weight: 20, note: 'Full stretch at the bottom.' },
  { name: 'Spider Curl', muscleGroup: 'Biceps', category: 'accessory', equipment: 'barbell', sets: 3, reps: 12, weight: 15, note: 'Chest on the incline pad.' },

  // ─── Triceps ─────────────────────────────────────────────────
  { name: 'Bench Dips', muscleGroup: 'Triceps', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'AMRAP. Shoulders down.' },
  { name: 'Cable Overhead Tricep Extension', muscleGroup: 'Triceps', category: 'accessory', equipment: 'cable', sets: 3, reps: 12, weight: 20, note: 'Rope. Big overhead stretch.' },
  { name: 'Close-Grip Bench Press', muscleGroup: 'Triceps', category: 'main', equipment: 'barbell', sets: 4, reps: 8, weight: 50, note: 'Elbows tucked.' },
  { name: 'DB Skullcrushers', muscleGroup: 'Triceps', category: 'accessory', equipment: 'dumbbell', sets: 4, reps: 10, weight: 12.5, note: 'Full ROM.' },
  { name: 'Diamond Push-Ups', muscleGroup: 'Triceps', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'Hands form diamond, elbows tight.' },
  { name: 'Dips', muscleGroup: 'Triceps', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, note: 'Parallel bars or rings. Full ROM.' },
  { name: 'EZ Bar Skullcrusher', muscleGroup: 'Triceps', category: 'accessory', equipment: 'barbell', sets: 3, reps: 10, weight: 20, note: 'Lower behind the head for stretch.' },
  { name: 'Overhead Tricep Extension', muscleGroup: 'Triceps', category: 'accessory', equipment: 'dumbbell', sets: 4, reps: 10, weight: 15, note: 'Full stretch overhead.' },
  { name: 'Tricep Kickback', muscleGroup: 'Triceps', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 12, weight: 7, note: 'Upper arm parallel to floor.' },
  { name: 'Tricep Pushdown', muscleGroup: 'Triceps', category: 'accessory', equipment: 'cable', sets: 4, reps: 12, weight: 25, note: 'Rope attachment. Full ROM.' },

  // ─── Forearms ────────────────────────────────────────────────
  { name: 'Dead Hangs', muscleGroup: 'Forearms', category: 'time', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, unit: 'seconds', note: 'Max time. Log SECONDS in reps.' },
  { name: 'Dead Hangs EMOM', muscleGroup: 'Forearms', category: 'time', equipment: 'bodyweight', sets: 1, reps: 150, weight: 0, unit: 'seconds', base: 'Dead Hangs', note: '30s × 5 rounds. Log total SECONDS.' },
  { name: "Farmer's Carry Static Hold", muscleGroup: 'Forearms', category: 'time', equipment: 'dumbbell', sets: 3, reps: 30, weight: 25, unit: 'seconds', note: '25kg DBs. Log SECONDS. Hold static — DO NOT walk.' },
  { name: 'Plate Pinches', muscleGroup: 'Forearms', category: 'time', equipment: 'plate', sets: 3, reps: 30, weight: 10, unit: 'seconds', note: '2x10kg plates pinched. Log SECONDS in reps.' },
  { name: 'Reverse Curls', muscleGroup: 'Forearms', category: 'rehab', equipment: 'barbell', sets: 3, reps: 12, weight: 15, note: 'EZ bar, slow eccentric.' },
  { name: 'Reverse Wrist Curls', muscleGroup: 'Forearms', category: 'rehab', equipment: 'barbell', sets: 3, reps: 15, weight: 5, note: 'Palms down.' },
  { name: 'Wrist Curls', muscleGroup: 'Forearms', category: 'rehab', equipment: 'dumbbell', sets: 3, reps: 15, weight: 7.5, note: 'Forearm on bench, palms up.' },
  { name: 'Wrist Roller', muscleGroup: 'Forearms', category: 'rehab', equipment: 'other', sets: 3, reps: 2, weight: 5, note: '2 rolls up + down. Or sub Wrist Curls 3×15 @ 7.5kg.' },

  // ─── Legs ────────────────────────────────────────────────────
  { name: 'Back Squat', muscleGroup: 'Legs', category: 'main', equipment: 'barbell', sets: 4, reps: 7, weight: 70, note: 'Add 2.5kg when top set hits 8 clean.' },
  { name: 'Barbell Hip Thrust', muscleGroup: 'Legs', category: 'main', equipment: 'barbell', sets: 3, reps: 11, weight: 60, note: 'Full squeeze at top.' },
  { name: 'Bodyweight Squats', muscleGroup: 'Legs', category: 'amrap', equipment: 'bodyweight', sets: 2, reps: 0, weight: 0, note: 'Pyramid 1→5→1 at level 3. Log total reps.' },
  { name: 'Box Jump', muscleGroup: 'Legs', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 5, weight: 0, note: 'Land soft, step down.' },
  { name: 'Bulgarian Split Squat', muscleGroup: 'Legs', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 8, weight: 12.5, note: '8/leg. Rear foot elevated.' },
  { name: 'Bulgarian Split Squats (BW)', muscleGroup: 'Legs', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 10, weight: 0, note: '10/leg. Rear foot elevated.' },
  { name: 'Cable Glute Kickback', muscleGroup: 'Legs', category: 'accessory', equipment: 'cable', sets: 3, reps: 12, weight: 10, note: '12/leg. No lower-back arch.' },
  { name: 'Cable Pull-Through', muscleGroup: 'Legs', category: 'accessory', equipment: 'cable', sets: 3, reps: 12, weight: 30, note: 'Hinge back, snap the hips.' },
  { name: 'Cossack Squat', muscleGroup: 'Legs', category: 'accessory', equipment: 'bodyweight', sets: 3, reps: 6, weight: 0, note: '6/side. Sit deep to one side, heel down, other leg straight.' },
  { name: 'Couch Stretch', muscleGroup: 'Legs', category: 'time', equipment: 'bodyweight', sets: 2, reps: 0, weight: 0, unit: 'seconds', note: '90s/side.' },
  { name: 'DB Goblet Squat', muscleGroup: 'Legs', category: 'accessory', equipment: 'kettlebell', sets: 3, reps: 10, weight: 20, note: 'Heels down, chest up.' },
  { name: 'DB Step-Ups', muscleGroup: 'Legs', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 10, weight: 12.5, note: '10/leg. Drive through the top foot.' },
  { name: 'Deadlift', muscleGroup: 'Legs', category: 'main', equipment: 'barbell', sets: 4, reps: 5, weight: 80, note: 'Anchor lift. +2.5kg/wk when clean at RPE ≤8.' },
  { name: 'Front Squat', muscleGroup: 'Legs', category: 'main', equipment: 'barbell', sets: 4, reps: 6, weight: 50, note: 'Elbows high, upright torso.' },
  { name: 'Glute Bridge', muscleGroup: 'Legs', category: 'accessory', equipment: 'barbell', sets: 3, reps: 12, weight: 40, note: 'Ribs down, squeeze at the top.' },
  { name: 'Good Morning', muscleGroup: 'Legs', category: 'accessory', equipment: 'barbell', sets: 3, reps: 10, weight: 30, note: 'Hinge, do not squat it.' },
  { name: 'Hack Squat', muscleGroup: 'Legs', category: 'main', equipment: 'machine', sets: 4, reps: 8, weight: 60, note: 'Deep, knees track toes.' },
  { name: 'Hamstring Stretch', muscleGroup: 'Legs', category: 'time', equipment: 'bodyweight', sets: 2, reps: 45, weight: 0, unit: 'seconds', note: '45s/side. Log SECONDS.' },
  { name: 'Hip Abduction', muscleGroup: 'Legs', category: 'accessory', equipment: 'machine', sets: 3, reps: 15, weight: 40, note: 'Controlled, full ROM.' },
  { name: 'Hip Adduction', muscleGroup: 'Legs', category: 'accessory', equipment: 'machine', sets: 3, reps: 15, weight: 40, note: 'Controlled, full ROM.' },
  { name: 'Jump Squats', muscleGroup: 'Legs', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 10, weight: 0, note: 'Land soft, reset each rep.' },
  { name: 'Jumping Lunges', muscleGroup: 'Legs', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 10, weight: 0, note: '10/leg. Soft landings.' },
  { name: 'Kettlebell Swing', muscleGroup: 'Legs', category: 'accessory', equipment: 'kettlebell', sets: 3, reps: 15, weight: 16, note: 'Hinge and snap; arms are ropes.' },
  { name: 'Leg Curl', muscleGroup: 'Legs', category: 'accessory', equipment: 'machine', sets: 3, reps: 12, weight: 25, note: 'Lying or seated.' },
  { name: 'Leg Extension', muscleGroup: 'Legs', category: 'accessory', equipment: 'machine', sets: 3, reps: 12, weight: 30, note: '1s pause at top.' },
  { name: 'Leg Press', muscleGroup: 'Legs', category: 'main', equipment: 'machine', sets: 4, reps: 10, weight: 100, note: 'Full ROM, knees track toes.' },
  { name: 'Lying Leg Curl', muscleGroup: 'Legs', category: 'accessory', equipment: 'machine', sets: 3, reps: 12, weight: 20, note: 'TRIAL — stop if focal shin pain. Load is at the cuff, not axial.' },
  { name: 'Pistol Squats', muscleGroup: 'Legs', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 5, weight: 0, note: '5/leg. Heel down, no collapse.' },
  { name: 'Reverse Lunge', muscleGroup: 'Legs', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 10, weight: 12.5, note: '10/leg. Step back, knee kisses floor.' },
  { name: 'Romanian Deadlift', muscleGroup: 'Legs', category: 'main', equipment: 'barbell', sets: 4, reps: 7, weight: 62.5, note: 'Add 5kg when top set hits 8.' },
  { name: 'Seated Leg Curl', muscleGroup: 'Legs', category: 'accessory', equipment: 'machine', sets: 3, reps: 12, weight: 30, note: 'Slow eccentric.' },
  { name: 'Single-Leg Glute Bridge', muscleGroup: 'Legs', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 12, weight: 0, note: '12/leg. Hips level.' },
  { name: 'Spanish Squat', muscleGroup: 'Legs', category: 'accessory', equipment: 'band', sets: 3, reps: 13, weight: 10, note: 'Band or cable, knees track toes.' },
  { name: 'Squat EMOM', muscleGroup: 'Legs', category: 'amrap', equipment: 'bodyweight', sets: 1, reps: 100, weight: 0, base: 'Bodyweight Squats', note: '20 reps min 3. Log total reps.' },
  { name: 'Stiff-Leg Deadlift', muscleGroup: 'Legs', category: 'main', equipment: 'barbell', sets: 3, reps: 8, weight: 60, note: 'Soft knees, long hamstrings.' },
  { name: 'Sumo Deadlift', muscleGroup: 'Legs', category: 'main', equipment: 'barbell', sets: 4, reps: 5, weight: 80, note: 'Knees out over toes, hips close to the bar.' },
  { name: 'Trap Bar Deadlift', muscleGroup: 'Legs', category: 'main', equipment: 'barbell', sets: 4, reps: 5, weight: 80, note: 'Push the floor away.' },
  { name: 'Walking Lunges', muscleGroup: 'Legs', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 10, weight: 10, note: '10/leg. Replaces Bulgarian split squats.' },

  // ─── Calves/Shins ────────────────────────────────────────────
  { name: 'Calf Raise', muscleGroup: 'Calves/Shins', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 15, weight: 20, note: 'Full ROM, 1s pause at top.' },
  { name: 'Seated Calf Raise', muscleGroup: 'Calves/Shins', category: 'accessory', equipment: 'machine', sets: 3, reps: 15, weight: 30, note: 'Pause in the stretch.' },
  { name: 'Single-Leg Calf Raise', muscleGroup: 'Calves/Shins', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 10, weight: 10, note: '10/leg. Full ROM.' },
  { name: 'Tibialis Raises', muscleGroup: 'Calves/Shins', category: 'rehab', equipment: 'bodyweight', sets: 3, reps: 20, weight: 0, note: 'Bodyweight. Overpronation fix.' },

  // ─── Core ────────────────────────────────────────────────────
  { name: 'Ab Wheel Rollout', muscleGroup: 'Core', category: 'amrap', equipment: 'other', sets: 3, reps: 8, weight: 0, note: 'Hips tucked, no sag.' },
  { name: 'Cable Crunch', muscleGroup: 'Core', category: 'accessory', equipment: 'cable', sets: 3, reps: 13, weight: 50, note: 'Kneel, elbows to knees.' },
  { name: 'Cable Woodchopper', muscleGroup: 'Core', category: 'accessory', equipment: 'cable', sets: 3, reps: 12, weight: 20, note: '12/side. Rotational, controlled.' },
  { name: 'Crunches', muscleGroup: 'Core', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 20, weight: 0, note: 'Ribs to hips, slow.' },
  { name: 'DB Side Bend', muscleGroup: 'Core', category: 'accessory', equipment: 'dumbbell', sets: 3, reps: 12, weight: 15, note: '12/side.' },
  { name: 'Dead Bug', muscleGroup: 'Core', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 10, weight: 0, note: '10/side. Lower back stays glued down.' },
  { name: 'Hanging Knee Raise', muscleGroup: 'Core', category: 'accessory', equipment: 'bodyweight', sets: 3, reps: 11, weight: 0, note: 'Bodyweight. Controlled.' },
  { name: 'Hanging Leg Raises', muscleGroup: 'Core', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 8, weight: 0, note: 'Strict, no swing.' },
  { name: 'Hollow Hold', muscleGroup: 'Core', category: 'time', equipment: 'bodyweight', sets: 3, reps: 30, weight: 0, unit: 'seconds', note: 'Lower back pressed flat. Log SECONDS.' },
  { name: 'L-Sit', muscleGroup: 'Core', category: 'time', equipment: 'bodyweight', sets: 3, reps: 0, weight: 0, unit: 'seconds', note: 'Max time. Log SECONDS in reps.' },
  { name: 'Pallof Press', muscleGroup: 'Core', category: 'accessory', equipment: 'cable', sets: 3, reps: 12, weight: 15, note: '12/side. Hold tension.' },
  { name: 'Plank', muscleGroup: 'Core', category: 'time', equipment: 'bodyweight', sets: 3, reps: 30, weight: 0, unit: 'seconds', note: 'Bodyweight. Log SECONDS in reps.' },
  { name: 'Reverse Crunch', muscleGroup: 'Core', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 12, weight: 0, note: 'Curl the pelvis up.' },
  { name: 'Russian Twist', muscleGroup: 'Core', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 20, weight: 0, note: '20 total. Rotate the ribcage.' },
  { name: 'Side Plank', muscleGroup: 'Core', category: 'time', equipment: 'bodyweight', sets: 3, reps: 30, weight: 0, unit: 'seconds', note: '30s/side. Log SECONDS.' },
  { name: 'Sit-Ups', muscleGroup: 'Core', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 15, weight: 0, note: 'No yanking the neck.' },
  { name: 'Weighted Plank', muscleGroup: 'Core', category: 'time', equipment: 'bodyweight', sets: 3, reps: 45, weight: 15, unit: 'seconds', base: 'Plank', note: '15kg plate. Log SECONDS in reps column.' },

  // ─── Conditioning ────────────────────────────────────────────
  { name: 'Battle Ropes', muscleGroup: 'Conditioning', category: 'time', equipment: 'other', sets: 4, reps: 30, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: 'Burpees', muscleGroup: 'Conditioning', category: 'amrap', equipment: 'bodyweight', sets: 3, reps: 10, weight: 0, note: 'Chest to floor, full jump.' },
  { name: 'Cat Stretch', muscleGroup: 'Conditioning', category: 'time', equipment: 'bodyweight', sets: 2, reps: 45, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: "Child's Pose", muscleGroup: 'Conditioning', category: 'time', equipment: 'bodyweight', sets: 2, reps: 60, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: 'Easy Run', muscleGroup: 'Conditioning', category: 'time', equipment: 'cardio', sets: 1, reps: 0, weight: 0, unit: 'seconds', note: '20-25 min Z2. If tibia talks, walk that day.' },
  { name: 'Jump Rope', muscleGroup: 'Conditioning', category: 'time', equipment: 'cardio', sets: 3, reps: 60, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: 'Mountain Climbers', muscleGroup: 'Conditioning', category: 'time', equipment: 'bodyweight', sets: 3, reps: 30, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: 'Rowing Machine', muscleGroup: 'Conditioning', category: 'time', equipment: 'cardio', sets: 1, reps: 600, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: 'Single-Leg Balance', muscleGroup: 'Conditioning', category: 'time', equipment: 'bodyweight', sets: 3, reps: 30, weight: 0, unit: 'seconds', note: '30s/side. Folded towel. Log SECONDS in reps.' },
  { name: 'Sled Push', muscleGroup: 'Conditioning', category: 'accessory', equipment: 'other', sets: 4, reps: 1, weight: 40, note: 'Log trips as reps.' },
  { name: 'Stair Climber', muscleGroup: 'Conditioning', category: 'time', equipment: 'cardio', sets: 1, reps: 600, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: 'Stationary Bike', muscleGroup: 'Conditioning', category: 'time', equipment: 'cardio', sets: 1, reps: 900, weight: 0, unit: 'seconds', note: 'Log SECONDS in reps.' },
  { name: "World's Greatest Stretch", muscleGroup: 'Conditioning', category: 'time', equipment: 'bodyweight', sets: 2, reps: 0, weight: 0, unit: 'seconds', note: '60s/side. Log total seconds.' },
]

const BY_NAME = new Map(CATALOG.map(e => [e.name, e]))

// ─── Lookup ────────────────────────────────────────────────────

/** Catalog entry for an exact name, or null. */
export function catalogEntry(name) {
  return BY_NAME.get(name) || null
}

/** Exercises offered in the library — everything except programming variants. */
export function libraryExercises() {
  return CATALOG.filter(e => !e.base)
}

function customDef(name) {
  for (const w of Object.values(getCustomWorkouts())) {
    const found = (w.exercises || []).find(e => e.name === name)
    if (found) return found
  }
  for (const list of Object.values(getCustomExercises())) {
    const found = (list || []).find(e => e.name === name)
    if (found) return found
  }
  return null
}

// Names typed by hand or inherited from old sheet rows rarely match the
// catalog exactly. Strip programming suffixes and try the base movement
// before giving up, so "Bench Press (Paused)" still gets a photo.
function looseMatch(name) {
  const stripped = String(name)
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\b(AMRAP|EMOM|Heavy|Light|Paused|Tempo)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
  if (!stripped) return null
  for (const e of CATALOG) {
    if (!e.base && e.name.toLowerCase() === stripped) return e
  }
  const unweighted = stripped.replace(/^weighted\s+/, '')
  if (unweighted !== stripped) {
    for (const e of CATALOG) {
      if (!e.base && e.name.toLowerCase() === unweighted) return e
    }
  }
  return null
}

const infoCache = new Map()
if (typeof window !== 'undefined') {
  window.addEventListener('settings-changed', () => infoCache.clear())
}

/**
 * Everything known about an exercise name: catalog fields merged with its
 * photos and worked muscles. Never returns null — unknown names come back
 * with a best-guess muscle group and no photo, so every screen can render
 * any row from the sheet.
 */
export function exerciseInfo(name) {
  const hit = infoCache.get(name)
  if (hit) return hit

  const exact = BY_NAME.get(name)
  const custom = exact ? null : customDef(name)
  const loose = exact ? null : looseMatch(name)
  const def = exact || custom || loose
  const mediaKey = exact ? (exact.base || exact.name) : loose ? loose.name : null
  const media = (mediaKey && MEDIA[mediaKey]) || null

  const info = {
    name,
    known: !!(exact || custom),
    muscleGroup: (exact || custom)?.muscleGroup || loose?.muscleGroup || guessMuscleGroup(name),
    category: def?.category || 'accessory',
    equipment: exact?.equipment || loose?.equipment || 'other',
    unit: def?.unit || null,
    sets: def?.sets ?? 3,
    reps: def?.reps ?? 10,
    weight: def?.weight ?? 0,
    note: def?.note || '',
    img: media?.img || null,
    frames: media?.frames || [],
    primary: media?.primary || [],
    secondary: media?.secondary || [],
    stepsKey: mediaKey,
  }
  infoCache.set(name, info)
  return info
}

/** Muscle group for any exercise name (catalog → custom → heuristics). */
export function muscleGroupFor(name) {
  if (!name) return 'Other'
  return exerciseInfo(name).muscleGroup
}

function guessMuscleGroup(exerciseName) {
  const n = String(exerciseName).toLowerCase()
  if (/(bench|fly|press up|pec|push-up|pushup|push up|chest|incline|decline|crossover)/.test(n)) return 'Chest'
  if (/(pull[- ]?up|chin[- ]?up|row|pulldown|lat |deadlift|hyper)/.test(n)) return 'Back'
  if (/(shoulder|ohp|push press|lateral raise|face pull|overhead press|rear delt)/.test(n)) return 'Shoulders'
  if (/(curl|chin)/.test(n) && !/(reverse|wrist|leg)/.test(n)) return 'Biceps'
  if (/(skullcrusher|tricep|pushdown|close[- ]grip|extension)/.test(n)) return 'Triceps'
  if (/(wrist|forearm|reverse curl|plate pinch|pinch|farmer|hang|wrist roller)/.test(n)) return 'Forearms'
  if (/(squat|lunge|hip thrust|hamstring|leg curl|leg press|glute|deadlift)/.test(n)) return 'Legs'
  if (/(calf|tibial|shin)/.test(n)) return 'Calves/Shins'
  if (/(crunch|plank|knee raise|woodchop|pallof|ab |sit-?up|core|side bend)/.test(n)) return 'Core'
  if (/(carry|sled|sprint|cardio|run|bike|balance)/.test(n)) return 'Conditioning'
  return 'Other'
}

// ─── Photos ────────────────────────────────────────────────────

const PHOTO_BASE = `${import.meta.env.BASE_URL}exercises/`
export const photoUrl = (img, frame) => `${PHOTO_BASE}${img}-${frame}.webp`
export const thumbUrl = (img) => `${PHOTO_BASE}${img}-t.webp`

let stepsPromise = null
/** How-to steps for an exercise, loaded on first use to keep them out of the main bundle. */
export function loadSteps(name) {
  stepsPromise ||= import('../data/exerciseSteps.json').then(m => m.default)
  const key = exerciseInfo(name).stepsKey
  return stepsPromise.then(all => (key && all[key]) || [])
}

// ─── Units & formatting ────────────────────────────────────────

export const isTimed = (ex) => ex?.category === 'time'

/** "4 × 5 @ 72.5kg" · "3 × max" · "3 × 45s" — a workout target in words. */
export function formatTarget(ex) {
  if (!ex) return ''
  const reps = Number(ex.reps) || 0
  const amount = isTimed(ex)
    ? (reps ? `${reps}s` : 'max hold')
    : (reps ? String(reps) : 'max')
  const load = Number(ex.weight) ? ` @ ${ex.weight}kg` : ''
  return `${ex.sets} × ${amount}${load}`
}

/** One logged set in words: "72.5kg × 5", "12 reps", "45s", "15kg × 45s". */
export function formatSet(ex, weight, reps) {
  const w = Number(weight) || 0
  const r = reps === '' || reps == null ? null : Number(reps)
  const amount = r == null || Number.isNaN(r) ? '—' : isTimed(ex) ? `${r}s` : String(r)
  if (w) return `${w}kg × ${amount}`
  return isTimed(ex) ? amount : `${amount} reps`
}

// ─── Body-map regions ──────────────────────────────────────────
// Dataset muscle names → react-body-highlighter region ids.

const REGIONS = {
  chest: ['chest'],
  abdominals: ['abs', 'obliques'],
  shoulders: ['front-deltoids', 'back-deltoids'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearm'],
  lats: ['upper-back'],
  'middle back': ['upper-back'],
  'lower back': ['lower-back'],
  traps: ['trapezius'],
  quadriceps: ['quadriceps'],
  hamstrings: ['hamstring'],
  glutes: ['gluteal'],
  calves: ['calves', 'left-soleus', 'right-soleus'],
  adductors: ['adductor'],
  abductors: ['abductors'],
  neck: ['neck'],
}
export const regionsFor = (muscles) => [...new Set((muscles || []).flatMap(m => REGIONS[m] || []))]

export const GROUP_REGIONS = {
  Chest: ['chest'],
  Back: ['upper-back', 'lower-back', 'trapezius'],
  Shoulders: ['front-deltoids', 'back-deltoids'],
  Biceps: ['biceps'],
  Triceps: ['triceps'],
  Forearms: ['forearm'],
  Core: ['abs', 'obliques'],
  Legs: ['quadriceps', 'hamstring', 'gluteal', 'adductor', 'abductors'],
  'Calves/Shins': ['calves', 'left-soleus', 'right-soleus'],
}

const MUSCLE_LABEL = {
  abdominals: 'Abs', 'middle back': 'Mid back', 'lower back': 'Lower back', quadriceps: 'Quads',
}
export const muscleLabel = (m) => MUSCLE_LABEL[m] || m.charAt(0).toUpperCase() + m.slice(1)

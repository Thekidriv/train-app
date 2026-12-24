// Pure helpers for the targets card: validation, the macro/calorie check and
// the guided estimate. No React, no storage.
import { kcalFromMacros } from '../../../lib/nutrition/macros'

/** Editable fields, in display order, with sane ranges. */
export const TARGET_FIELDS = [
  { key: 'kcal', label: 'Calories', unit: 'kcal', min: 800, max: 10000, color: '#FFFFFF' },
  { key: 'protein', label: 'Protein', unit: 'g', min: 0, max: 600, color: '#4F86F7' },
  { key: 'carbs', label: 'Carbs', unit: 'g', min: 0, max: 1500, color: '#34C759' },
  { key: 'fat', label: 'Fat', unit: 'g', min: 0, max: 500, color: '#FF9F0A' },
  { key: 'waterMl', label: 'Water', unit: 'ml', min: 250, max: 10000, color: '#38BDF8' },
  { key: 'weeklyBudget', label: 'Weekly groceries', unit: 'USD', min: 0, max: 5000, color: '#9B9B9B' },
]

export const MISMATCH_LIMIT = 0.05

/** Parse a text field. Returns NaN for blanks and anything not a number. */
export function parseNum(v) {
  if (typeof v === 'number') return v
  const s = String(v ?? '').trim().replace(',', '.')
  if (!s || !/^\d*\.?\d+$|^\d+\.$/.test(s)) return NaN
  return parseFloat(s)
}

/** Error text for one field, or '' when the value is fine. */
export function fieldError(field, raw) {
  const v = parseNum(raw)
  if (String(raw ?? '').trim() === '') return 'Required'
  if (!Number.isFinite(v)) return 'Enter a number'
  if (v < field.min) return `At least ${field.min} ${field.unit}`
  if (v > field.max) return `At most ${field.max} ${field.unit}`
  return ''
}

/** { macroKcal, diff, ratio, off } comparing macros (4/4/9) with the calorie target. */
export function macroCheck({ kcal, protein, carbs, fat }) {
  const k = Number(kcal) || 0
  const macroKcal = kcalFromMacros({ protein, carbs, fat })
  const diff = macroKcal - k
  const ratio = k > 0 ? Math.abs(diff) / k : macroKcal > 0 ? 1 : 0
  return { macroKcal, diff, ratio, off: ratio > MISMATCH_LIMIT }
}

/** Carbs (g) that make the macros add up to `kcal`. Null when protein and fat already exceed it. */
export function fitCarbs({ kcal, protein, fat }) {
  const left = (Number(kcal) || 0) - (Number(protein) || 0) * 4 - (Number(fat) || 0) * 9
  if (left < 0) return null
  return Math.round(left / 4)
}

export const GOALS = [
  { id: 'lose', label: 'Lose' },
  { id: 'maintain', label: 'Maintain' },
  { id: 'gain', label: 'Gain' },
]

const roundTo = (v, step) => Math.round(v / step) * step

/**
 * Rule-of-thumb daily targets. Maintenance is body weight (lb) times 13 to
 * 16.5 depending on training days; gaining adds a surplus sized for the
 * weekly gain rate (about 500 kcal per lb per week), losing removes 500.
 * Protein about 0.9 g per lb, fat about 27.5% of calories, carbs the rest.
 * Returns null when the weight is not usable.
 */
export function estimateTargets({ weightLb, goal, trainingDays, gainPerWeekLb }) {
  const lb = Number(weightLb)
  if (!(lb >= 70 && lb <= 600)) return null
  const days = Math.max(0, Math.min(7, Math.round(Number(trainingDays) || 0)))
  const maintenance = lb * (13 + 0.5 * days)
  const rate = Number(gainPerWeekLb) > 0 && Number(gainPerWeekLb) <= 2 ? Number(gainPerWeekLb) : 0.5
  let delta = 0
  if (goal === 'gain') delta = rate * 500
  if (goal === 'lose') delta = -500
  // Never propose a crash diet: keep at least 10 kcal per lb and 1200 kcal.
  const kcal = roundTo(Math.max(maintenance + delta, lb * 10, 1200), 50)
  const protein = roundTo(lb * 0.9, 5)
  const fat = roundTo((kcal * 0.275) / 9, 5)
  const carbs = Math.max(0, roundTo((kcal - protein * 4 - fat * 9) / 4, 5))
  return {
    kcal, protein, carbs, fat,
    maintenance: roundTo(maintenance, 50),
    delta: kcal - roundTo(maintenance, 50),
    fatPct: Math.round(((fat * 9) / kcal) * 100),
  }
}

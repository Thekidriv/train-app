// Pure helpers for the water card. No React, no storage.
import { addDays } from '../../../lib/nutrition/macros'

export const ML_PER_FL_OZ = 29.5735295625 // US fluid ounce
export const WATER_COLOR = '#38BDF8'

function n(v) {
  const x = Number(v)
  return Number.isFinite(x) ? x : 0
}

export function mlToOz(ml) {
  return n(ml) / ML_PER_FL_OZ
}

/** '1.75 L' (trailing zeros trimmed, at most 2 decimals). */
export function formatLitres(ml) {
  const l = Math.round(n(ml) / 10) / 100
  return `${l} L`
}

/** '59 fl oz' */
export function formatOz(ml) {
  return `${Math.round(mlToOz(ml))} fl oz`
}

/** The 7 days ending on `today`, oldest first: [{ date, ml, hit }]. */
export function lastSevenDays(water, today, targetMl) {
  const t = n(targetMl)
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6)
    const ml = n(water?.[date])
    return { date, ml, hit: t > 0 && ml >= t }
  })
}

/**
 * Consecutive days at or above target, ending today. A day still in progress
 * does not break the streak: if today is short, counting starts yesterday.
 */
export function waterStreak(water, today, targetMl) {
  const t = n(targetMl)
  if (t <= 0) return 0
  let day = n(water?.[today]) >= t ? today : addDays(today, -1)
  let count = 0
  while (count < 3650 && n(water?.[day]) >= t) {
    count += 1
    day = addDays(day, -1)
  }
  return count
}

/** Quick-add sizes: the user's step first, then 500 and 750, no repeats. */
export function quickAddSizes(stepMl) {
  const step = n(stepMl) > 0 ? Math.round(n(stepMl)) : 250
  return [...new Set([step, 500, 750])]
}

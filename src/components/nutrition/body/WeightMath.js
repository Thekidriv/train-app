// src/components/nutrition/body/WeightMath.js
// Pure helpers for the weight card. No React, no storage. Unit-tested.
// All weights are in lb unless a function says otherwise.

import { LB_PER_KG, fromISO, toISO, addDays, todayISO, weeklyWeightRate } from '../../../lib/nutrition/macros'

const DAY_MS = 86400000

function num(v) {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v
  return Number.isFinite(n) ? n : 0
}

/** Whole days from ISO date `a` to ISO date `b` (positive when b is later). */
export function daysBetween(a, b) {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / DAY_MS)
}

/** Drop bad rows and sort ascending by date. Never mutates the input. */
export function cleanWeights(weights = []) {
  return (weights || [])
    .filter((w) => w && /^\d{4}-\d{2}-\d{2}$/.test(String(w.date)) && num(w.lb) > 0)
    .map((w) => ({ date: w.date, lb: num(w.lb) }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

// ─── Units ─────────────────────────────────────────────────────────
export function lbToUnit(lb, unit) {
  return unit === 'kg' ? num(lb) / LB_PER_KG : num(lb)
}

export function unitToLb(value, unit) {
  return unit === 'kg' ? num(value) * LB_PER_KG : num(value)
}

/** "152.4" style display value in the chosen unit. */
export function formatWeight(lb, unit, digits = 1) {
  return lbToUnit(lb, unit).toFixed(digits)
}

/** Signed display value, e.g. "+1.2" or "-0.4". Zero has no sign. */
export function formatDelta(lb, unit, digits = 1) {
  const v = lbToUnit(lb, unit)
  const s = Math.abs(v).toFixed(digits)
  if (Number(s) === 0) return s
  return (v > 0 ? '+' : '-') + s
}

/**
 * Parse what the user typed (in `unit`) into lb. Accepts a comma as the
 * decimal mark. Returns null for anything outside a plausible body weight.
 */
export function parseWeightInput(text, unit) {
  const v = num(String(text ?? '').trim())
  if (!(v > 0)) return null
  const lb = unitToLb(v, unit)
  if (lb < 40 || lb > 700) return null
  return Math.round(lb * 100) / 100
}

// ─── Averages ──────────────────────────────────────────────────────
/**
 * Trailing moving average by calendar days: each weigh-in gets the mean of
 * every weigh-in in the `windowDays` days ending on its date. Missed days are
 * simply absent, so gaps do not drag the average toward zero.
 * Returns [{ date, lb, avg }] ascending.
 */
export function movingAverage(weights = [], windowDays = 7) {
  const pts = cleanWeights(weights)
  const out = []
  let start = 0
  let sum = 0
  for (let i = 0; i < pts.length; i++) {
    sum += pts[i].lb
    while (daysBetween(pts[start].date, pts[i].date) >= windowDays) {
      sum -= pts[start].lb
      start++
    }
    out.push({ date: pts[i].date, lb: pts[i].lb, avg: sum / (i - start + 1) })
  }
  return out
}

/**
 * Mean of the weigh-ins in the `windowDays` days ending on `endISO`
 * (defaults to the most recent weigh-in). Null when there are none.
 */
export function trailingAverage(weights = [], windowDays = 7, endISO = null) {
  const pts = cleanWeights(weights)
  if (!pts.length) return null
  const end = endISO || pts[pts.length - 1].date
  const inWindow = pts.filter((p) => {
    const d = daysBetween(p.date, end)
    return d >= 0 && d < windowDays
  })
  if (!inWindow.length) return null
  return inWindow.reduce((a, p) => a + p.lb, 0) / inWindow.length
}

// ─── Range ─────────────────────────────────────────────────────────
export const RANGES = [
  { id: '1M', label: '1M', days: 30 },
  { id: '3M', label: '3M', days: 90 },
  { id: 'ALL', label: 'All', days: null },
]

/** Keep rows (anything with a `date`) inside the range ending today. */
export function filterRange(rows = [], rangeId = 'ALL', today = todayISO()) {
  const range = RANGES.find((r) => r.id === rangeId)
  if (!range || !range.days) return rows.slice()
  const from = addDays(today, -range.days)
  return rows.filter((r) => r.date >= from && r.date <= today)
}

// ─── Trend ─────────────────────────────────────────────────────────
/**
 * Weekly rate (lb/week) that reflects what is happening now: the last
 * `recentDays` days when they hold enough data, otherwise everything logged.
 * Returns { rate, window: 'recent' | 'all' } or { rate: null, window: null }.
 */
export function currentRate(weights = [], recentDays = 28, today = todayISO()) {
  const pts = cleanWeights(weights)
  const from = addDays(today, -recentDays)
  const recent = pts.filter((p) => p.date >= from)
  if (recent.length >= 4) {
    const r = weeklyWeightRate(recent)
    if (r !== null) return { rate: r, window: recent.length === pts.length ? 'all' : 'recent' }
  }
  const all = weeklyWeightRate(pts)
  return all === null ? { rate: null, window: null } : { rate: all, window: 'all' }
}

/**
 * Compare the measured weekly rate with the planned one.
 * 'none' (no rate yet) | 'losing' | 'slow' | 'on' | 'fast'.
 * "On pace" allows a quarter of the target either way, at least 0.15 lb.
 */
export function paceStatus(rate, targetPerWeek) {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return 'none'
  const target = num(targetPerWeek)
  const tol = Math.max(0.15, Math.abs(target) * 0.25)
  if (rate < -0.1 && target > 0) return 'losing'
  if (rate < target - tol) return 'slow'
  if (rate > target + tol) return 'fast'
  return 'on'
}

/** Share of the way from the first weigh-in to the goal, clamped to 0..1. */
export function goalProgress(startLb, currentLb, goalLb) {
  const start = num(startLb)
  const cur = num(currentLb)
  const goal = num(goalLb)
  if (!(start > 0) || !(cur > 0) || !(goal > 0)) return 0
  if (goal === start) return cur >= goal ? 1 : 0
  const p = (cur - start) / (goal - start)
  return Math.max(0, Math.min(1, p))
}

/**
 * Rough date the goal is reached at a steady weekly rate.
 * Returns { date, weeks } or null when the rate does not lead to the goal
 * (zero, wrong direction, already there, or more than `maxWeeks` away).
 */
export function projectGoalDate({ currentLb, goalLb, ratePerWeek, from = todayISO(), maxWeeks = 260 }) {
  const cur = num(currentLb)
  const goal = num(goalLb)
  const rate = num(ratePerWeek)
  if (!(cur > 0) || !(goal > 0) || rate === 0) return null
  const remaining = goal - cur
  if (remaining === 0) return null
  const weeks = remaining / rate
  if (!(weeks > 0) || weeks > maxWeeks) return null
  return { date: addDays(from, Math.round(weeks * 7)), weeks }
}

// ─── Chart helpers ─────────────────────────────────────────────────
/** Day number for a numeric time axis (local noon, so DST cannot shift it). */
export function dayNumber(iso) {
  return Math.round(fromISO(iso).getTime() / DAY_MS)
}

export function dayNumberToISO(n) {
  return toISO(new Date(n * DAY_MS))
}

/**
 * Padded [min, max] for the y axis from display-unit values. The goal is
 * included only when it is close enough not to flatten the data; the result
 * says whether it was, so the chart can show a note instead of a line.
 */
export function yDomain(values = [], goal = null) {
  const vals = values.filter((v) => Number.isFinite(v))
  if (!vals.length) return { min: 0, max: 1, goalInView: false }
  let lo = Math.min(...vals)
  let hi = Math.max(...vals)
  const span = hi - lo
  let goalInView = false
  if (Number.isFinite(goal) && goal > 0) {
    const reach = Math.max(span * 3, 10)
    if (goal >= lo - reach && goal <= hi + reach) {
      lo = Math.min(lo, goal)
      hi = Math.max(hi, goal)
      goalInView = true
    }
  }
  const pad = Math.max((hi - lo) * 0.12, 1)
  return { min: Math.floor(lo - pad), max: Math.ceil(hi + pad), goalInView }
}

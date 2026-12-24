// src/lib/nutrition/macros.js
// Pure helpers for nutrition math. No React, no storage. Unit-tested.
//
// Core idea: every Food stores nutrients PER 100 g (or per 100 ml). Anything
// eaten or cooked is "food + grams", and nutrients are scaled from per100.

export const NUTRIENT_KEYS = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium']

export const MEALS = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'snack', label: 'Snack' },
  { id: 'dinner', label: 'Dinner' },
]

export const LB_PER_KG = 2.2046226218

export function emptyNutrients() {
  return { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 }
}

function num(v) {
  const n = typeof v === 'string' ? parseFloat(v) : v
  return Number.isFinite(n) ? n : 0
}

/** Fill in missing keys and coerce to numbers. */
export function normalizeNutrients(n = {}) {
  const out = emptyNutrients()
  for (const k of NUTRIENT_KEYS) out[k] = num(n?.[k])
  return out
}

/** Nutrients for `grams` of a food whose values are per 100 g. */
export function scaleNutrients(per100, grams) {
  const base = normalizeNutrients(per100)
  const f = num(grams) / 100
  const out = emptyNutrients()
  for (const k of NUTRIENT_KEYS) out[k] = base[k] * f
  return out
}

/** Sum any number of nutrient objects. */
export function sumNutrients(list = []) {
  const out = emptyNutrients()
  for (const n of list) {
    if (!n) continue
    for (const k of NUTRIENT_KEYS) out[k] += num(n[k])
  }
  return out
}

/** Divide a nutrient object by a number (e.g. recipe total / servings). */
export function divideNutrients(n, by) {
  const d = num(by) || 1
  const out = emptyNutrients()
  for (const k of NUTRIENT_KEYS) out[k] = num(n?.[k]) / d
  return out
}

/** Round for display: kcal and sodium to whole numbers, grams to 1 decimal. */
export function roundNutrients(n) {
  const out = emptyNutrients()
  for (const k of NUTRIENT_KEYS) {
    const v = num(n?.[k])
    out[k] = k === 'kcal' || k === 'sodium' ? Math.round(v) : Math.round(v * 10) / 10
  }
  return out
}

/** Calories implied by macros (4/4/9). Useful as a sanity check on bad data. */
export function kcalFromMacros({ protein = 0, carbs = 0, fat = 0 } = {}) {
  return num(protein) * 4 + num(carbs) * 4 + num(fat) * 9
}

// ─── Dates ─────────────────────────────────────────────────────────
/** Local-time YYYY-MM-DD (never use toISOString for this: it is UTC). */
export function toISO(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayISO() {
  return toISO(new Date())
}

/** Parse YYYY-MM-DD as a local date at noon (avoids DST edge cases). */
export function fromISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0)
}

export function addDays(iso, delta) {
  const d = fromISO(iso)
  d.setDate(d.getDate() + delta)
  return toISO(d)
}

/** Sunday-start week containing `iso`, as 7 ISO strings. */
export function weekOf(iso) {
  const d = fromISO(iso)
  const start = addDays(iso, -d.getDay())
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

// ─── Food helpers ──────────────────────────────────────────────────
/** Stable key for a food across sources (used for prices and favorites). */
export function foodKey(food) {
  if (!food) return ''
  if (food.barcode) return `bc:${food.barcode}`
  if (food.id) return `id:${food.id}`
  return `nm:${String(food.name || '').trim().toLowerCase()}|${String(food.brand || '').trim().toLowerCase()}`
}

/** Grams in one default serving of a food (falls back to 100). */
export function servingGrams(food) {
  const g = num(food?.servingSize)
  return g > 0 ? g : 100
}

/**
 * Cost of `grams` of a food given a price record { amount, grams } meaning
 * "this many dollars buys this many grams". Returns 0 when unknown.
 */
export function costFor(price, grams) {
  const amount = num(price?.amount)
  const per = num(price?.grams)
  if (amount <= 0 || per <= 0) return 0
  return (amount / per) * num(grams)
}

// ─── Recipe math ───────────────────────────────────────────────────
/**
 * Totals for a recipe:
 * { total, perServing, grams, gramsPerServing, cost, costPerServing }.
 * `prices` is the store's price map keyed by foodKey(food).
 */
export function recipeTotals(recipe, prices = {}) {
  const ingredients = recipe?.ingredients || []
  const total = sumNutrients(ingredients.map((i) => scaleNutrients(i.food?.per100, i.grams)))
  const grams = ingredients.reduce((a, i) => a + num(i.grams), 0)
  const cost = ingredients.reduce((a, i) => a + costFor(prices[foodKey(i.food)], i.grams), 0)
  const servings = num(recipe?.servings) || 1
  return {
    total,
    perServing: divideNutrients(total, servings),
    grams,
    gramsPerServing: grams / servings,
    cost,
    costPerServing: cost / servings,
  }
}

/** Day totals from diary entries (each entry carries a nutrients snapshot). */
export function diaryTotals(entries = []) {
  return sumNutrients(entries.map((e) => e.nutrients))
}

/** Percent of target, clamped to 0..999 for display. */
export function pct(value, target) {
  const t = num(target)
  if (t <= 0) return 0
  return Math.max(0, Math.min(999, Math.round((num(value) / t) * 100)))
}

// ─── Weight trend ──────────────────────────────────────────────────
/**
 * Average change in lb per week across the logged window, using a simple
 * least-squares line so one noisy weigh-in does not swing the result.
 * Returns null with fewer than 2 points or under 7 days of data.
 */
export function weeklyWeightRate(weights = []) {
  const pts = weights
    .filter((w) => w && w.date && num(w.lb) > 0)
    .map((w) => ({ x: fromISO(w.date).getTime() / 86400000, y: num(w.lb) }))
    .sort((a, b) => a.x - b.x)
  if (pts.length < 2) return null
  const span = pts[pts.length - 1].x - pts[0].x
  if (span < 7) return null
  const n = pts.length
  const mx = pts.reduce((a, p) => a + p.x, 0) / n
  const my = pts.reduce((a, p) => a + p.y, 0) / n
  let sxy = 0
  let sxx = 0
  for (const p of pts) {
    sxy += (p.x - mx) * (p.y - my)
    sxx += (p.x - mx) * (p.x - mx)
  }
  if (sxx === 0) return null
  return (sxy / sxx) * 7
}

// src/lib/nutrition/shopping.js
// Pure helpers for the weekly meal plan, shopping list and grocery costs.
// No React, no storage. Unit-tested in shopping.test.js.

import { foodKey, costFor, addDays, weekOf, fromISO } from './macros'

function num(v) {
  const n = typeof v === 'string' ? parseFloat(v) : v
  return Number.isFinite(n) ? n : 0
}

/** Plan items whose date falls inside the given week (array of ISO dates). */
export function planItemsForWeek(plan = [], weekDates = []) {
  const dates = new Set(weekDates)
  return (plan || []).filter((p) => p && dates.has(p.date))
}

/**
 * One shopping list for a set of plan items.
 * Every ingredient of every planned recipe is scaled by
 * `portions / recipe.servings`, then merged by foodKey(food).
 * Returns [{ key, food, name, grams, cost, recipes: [recipeName] }] sorted by
 * name. `cost` is 0 when the food has no price. Unknown recipes are skipped.
 */
export function buildShoppingList(planItems = [], recipes = [], prices = {}) {
  const byId = new Map((recipes || []).map((r) => [r.id, r]))
  const rows = new Map()
  for (const item of planItems || []) {
    const recipe = item && byId.get(item.recipeId)
    if (!recipe) continue
    const servings = num(recipe.servings) > 0 ? num(recipe.servings) : 1
    const portions = num(item.portions) > 0 ? num(item.portions) : 1
    const factor = portions / servings
    for (const ing of recipe.ingredients || []) {
      const key = foodKey(ing?.food)
      const grams = num(ing?.grams) * factor
      if (!key || !(grams > 0)) continue
      let row = rows.get(key)
      if (!row) {
        row = { key, food: ing.food, name: String(ing.food.name || 'Unnamed food'), grams: 0, cost: 0, recipes: [] }
        rows.set(key, row)
      }
      row.grams += grams
      if (!row.recipes.includes(recipe.name)) row.recipes.push(recipe.name)
    }
  }
  const list = [...rows.values()]
  for (const row of list) row.cost = costFor((prices || {})[row.key], row.grams)
  return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

/** True when the price record can actually produce a cost. */
export function hasPrice(price) {
  return num(price?.amount) > 0 && num(price?.grams) > 0
}

/** { total, priced, unpriced } for a shopping list. */
export function shoppingTotals(list = [], prices = {}) {
  let total = 0
  let unpriced = 0
  for (const row of list || []) {
    total += num(row.cost)
    if (!hasPrice((prices || {})[row.key])) unpriced += 1
  }
  return { total, unpriced, priced: (list || []).length - unpriced }
}

/** Sum of trip amounts inside a week. `kind` defaults to groceries; pass null for all. */
export function weekSpend(trips = [], weekDates = [], kind = 'groceries') {
  const dates = new Set(weekDates)
  let sum = 0
  for (const t of trips || []) {
    if (!t || !dates.has(t.date)) continue
    if (kind && (t.kind || 'groceries') !== kind) continue
    sum += num(t.amount)
  }
  return sum
}

/**
 * Spend per week for the `weeks` weeks ending with the week containing
 * `endISO`, oldest first: [{ weekStart, label, spend }].
 */
export function weeklySpendSeries(trips = [], endISO, weeks = 8, kind = 'groceries') {
  const lastStart = weekOf(endISO)[0]
  const out = []
  for (let i = weeks - 1; i >= 0; i--) {
    const weekStart = addDays(lastStart, -7 * i)
    const d = fromISO(weekStart)
    out.push({
      weekStart,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      spend: Math.round(weekSpend(trips, weekOf(weekStart), kind) * 100) / 100,
    })
  }
  return out
}

/**
 * Average food cost per logged day, from diary entry cost snapshots.
 * Only days with some cost count. Returns { avg, days, total } or null.
 * Pass `sinceISO` to limit the window (inclusive).
 */
export function avgCostPerLoggedDay(diary = [], sinceISO = '') {
  const perDay = new Map()
  for (const e of diary || []) {
    if (!e || !e.date || (sinceISO && e.date < sinceISO)) continue
    const c = num(e.cost)
    if (c <= 0) continue
    perDay.set(e.date, (perDay.get(e.date) || 0) + c)
  }
  if (!perDay.size) return null
  let total = 0
  for (const v of perDay.values()) total += v
  return { avg: total / perDay.size, days: perDay.size, total }
}

/** Friendly amount: 850 g, 1.2 kg, 250 ml, 1.5 L. */
export function formatGrams(grams, unit = 'g') {
  const g = num(grams)
  const big = unit === 'ml' ? 'L' : 'kg'
  const small = unit === 'ml' ? 'ml' : 'g'
  if (g >= 1000) {
    const v = g / 1000
    const s = v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10)
    return `${s} ${big}`
  }
  if (g >= 10) return `${Math.round(g)} ${small}`
  return `${Math.round(g * 10) / 10} ${small}`
}

/** $12.50 (always two decimals; whole dollars when `whole`). */
export function formatMoney(amount, { whole = false } = {}) {
  const v = num(amount)
  const sign = v < 0 ? '-' : ''
  const abs = Math.abs(v)
  return `${sign}$${whole ? Math.round(abs).toLocaleString('en-US') : abs.toFixed(2)}`
}

/** "Dec 20 – Dec 26" for a week (array of 7 ISO dates). */
export function formatWeekRange(weekDates = []) {
  if (!weekDates.length) return ''
  const fmt = (iso) => fromISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `${fmt(weekDates[0])} – ${fmt(weekDates[weekDates.length - 1])}`
}

/**
 * Plain-text shopping list for the clipboard or the share sheet.
 * `checked` is the store's shoppingChecked map; rows already ticked are left
 * out unless `includeChecked` is set.
 */
export function shoppingListText({ list = [], extras = [], checked = {}, weekStart = '', title = 'Shopping list', includeChecked = false } = {}) {
  const lines = [title]
  for (const row of list) {
    if (!includeChecked && checked[`${weekStart}|${row.key}`]) continue
    lines.push(`- ${row.name}: ${formatGrams(row.grams, row.food?.servingUnit)}`)
  }
  for (const x of extras) {
    if (!includeChecked && x.checked) continue
    lines.push(`- ${x.name}${x.qty ? `: ${x.qty}` : ''}`)
  }
  if (lines.length === 1) lines.push('(nothing left to buy)')
  return lines.join('\n')
}

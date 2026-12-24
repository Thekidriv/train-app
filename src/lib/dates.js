// src/lib/dates.js
// Calendar-day helpers. A workout day is a 'YYYY-MM-DD' string everywhere in
// the app; these are the only places that convert to and from Date.

/** YYYY-MM-DD for a Date, in local time. */
export function toISODate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export const todayISO = () => toISODate(new Date())

/** Local-midnight Date for a YYYY-MM-DD string. */
export function isoToDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export const isoToMs = (iso) => isoToDate(iso).getTime()

/**
 * The calendar day a sheet value refers to.
 *
 * A bare 'YYYY-MM-DD' is already a day and is returned untouched — running
 * it through `new Date()` would read it as UTC midnight and land on the
 * previous day anywhere west of Greenwich. Full timestamps (what Apps Script
 * emits for date cells) are converted in local time.
 */
export function dayOf(value) {
  if (!value) return ''
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? '' : toISODate(d)
}

/** Whole days from `iso` until today (0 = today, 1 = yesterday). */
export function daysAgo(iso) {
  return Math.round((isoToMs(todayISO()) - isoToMs(iso)) / 86_400_000)
}

/** "today" · "yesterday" · "3d ago" · "Sep 4" */
export function relativeDay(iso) {
  if (!iso) return '—'
  const diff = daysAgo(iso)
  if (diff === 0) return 'today'
  if (diff === 1) return 'yesterday'
  if (diff > 1 && diff < 7) return `${diff}d ago`
  return shortDay(iso)
}

export const shortDay = (iso) =>
  isoToDate(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

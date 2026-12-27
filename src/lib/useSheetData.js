// src/lib/useSheetData.js
// The training log, as every screen sees it.
//
// One shared store holds the rows fetched from the sheet. `useSheetData`
// returns them merged with whatever is still waiting in the outbox, so a set
// is visible the instant it's logged and the app keeps working offline. The
// last fetch is kept in localStorage and shown immediately on launch while a
// fresh copy loads behind it.

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { fetchRows } from './sheets'
import { isConfigured } from './settings'
import { dedupeRows } from './dedupe'
import { dayOf, isoToMs, todayISO } from './dates'
import * as outbox from './outbox'

const CACHE_KEY = 'trainapp:sheet-cache:v3'
const FRESH_MS = 5 * 60 * 1000   // don't refetch more often than this unless asked

let store = { rows: [], fetchedAt: 0, loading: false, error: null }
const listeners = new Set()
let inflight = null

function set(patch) {
  store = { ...store, ...patch }
  listeners.forEach(fn => fn())
}

/** Sheet rows → one row per set, `date` normalised to YYYY-MM-DD. */
function normalise(raw) {
  const rows = []
  for (const r of raw || []) {
    const date = dayOf(r.date)
    if (!date || !r.exercise) continue
    rows.push(r.date === date ? r : { ...r, date })
  }
  return dedupeRows(rows)
}

function readCache() {
  try {
    const { rows, fetchedAt } = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}
    if (Array.isArray(rows)) store = { ...store, rows: normalise(rows), fetchedAt: fetchedAt || 0 }
  } catch {}
}

function writeCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ rows: store.rows, fetchedAt: store.fetchedAt }))
  } catch {}
}

/** Fetch from the sheet. Without `force`, a recent fetch is reused. */
export function refresh(force = true) {
  if (!isConfigured()) {
    set({ error: new Error('not-configured') })
    return Promise.resolve()
  }
  if (inflight) return inflight
  if (!force && store.fetchedAt && Date.now() - store.fetchedAt < FRESH_MS) return Promise.resolve()

  set({ loading: true, error: null })
  inflight = fetchRows()
    .then(raw => {
      set({ rows: normalise(raw), fetchedAt: Date.now(), loading: false })
      writeCache()
    })
    .catch(error => set({ loading: false, error }))
    .finally(() => { inflight = null })
  return inflight
}

if (typeof window !== 'undefined') {
  readCache()
  // Rows the outbox just delivered are now sheet rows — fold them in rather
  // than paying for a refetch.
  outbox.onSynced(landed => {
    set({ rows: dedupeRows([...store.rows, ...landed.map(r => ({ ...r, timestamp: Date.now() }))]) })
    writeCache()
  })
  window.addEventListener('settings-changed', () => refresh(true))
  window.addEventListener('focus', () => refresh(false))
  window.addEventListener('online', () => refresh(false))
}

const subscribeStore = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }

export function useSheetData() {
  const s = useSyncExternalStore(subscribeStore, () => store)
  const pending = useSyncExternalStore(outbox.subscribe, outbox.pendingRows)

  useEffect(() => { refresh(false) }, [])

  const rows = useMemo(() => {
    const queued = Object.values(pending)
    const merged = queued.length
      ? [...s.rows.filter(r => !(outbox.rowKey(r) in pending)), ...queued]
      : s.rows
    return merged.filter(r => !outbox.isBlankRow(r))
  }, [s.rows, pending])

  // With rows on screen, a failed background refresh isn't worth an error state.
  return { rows, loading: s.loading, error: s.error, refresh }
}

/** Background-sync state for the header: { pending, state, error }. */
export function useSyncStatus() {
  return useSyncExternalStore(outbox.subscribe, outbox.syncStatus)
}

/** Queue sets for saving. Instant; syncs in the background. */
export const saveRows = outbox.queueRows

/** Remove sets, whether or not they have reached the sheet yet. */
export function deleteRows(rows) {
  const onSheet = new Set(store.rows.map(outbox.rowKey))
  outbox.removeRows(rows, key => onSheet.has(key))
}

// ─── Derived views ─────────────────────────────────────────────
// Indexed once per rows array and shared by every consumer, so nothing
// re-scans the whole log per exercise.

const indexCache = new WeakMap()

function indexOf(rows) {
  let idx = indexCache.get(rows)
  if (idx) return idx
  const byDate = {}
  const byExercise = {}
  for (const r of rows) {
    ;(byDate[r.date] ||= []).push(r)
    ;((byExercise[r.exercise] ||= {})[r.date] ||= []).push(r)
  }
  idx = { byDate, byExercise, history: {} }
  indexCache.set(rows, idx)
  return idx
}

const bySetNum = (a, b) => (Number(a.set_num) || 0) - (Number(b.set_num) || 0)

/** Map of 'YYYY-MM-DD' → rows logged that day. */
export const rowsByDate = (rows) => indexOf(rows).byDate

/** Map of exercise name → { 'YYYY-MM-DD': rows }. */
export const rowsByExercise = (rows) => indexOf(rows).byExercise

/** Every session of an exercise, oldest first: [{ iso, sets }] with sets in order. */
export function historyFor(rows, exerciseName) {
  const idx = indexOf(rows || [])
  if (idx.history[exerciseName]) return idx.history[exerciseName]
  const days = idx.byExercise[exerciseName] || {}
  const out = Object.keys(days).sort().map(iso => ({ iso, sets: [...days[iso]].sort(bySetNum) }))
  idx.history[exerciseName] = out
  return out
}

const LAYOFF_DAYS = 28

/**
 * The history that should drive the next session's numbers. For exercises
 * marked `easeIn`, anything before a layoff of 4+ weeks is ignored, so coming
 * back starts from the plan's restart weight instead of an old peak.
 */
export function trainingHistory(rows, exercise, iso = todayISO()) {
  const all = historyFor(rows, exercise.name)
  if (!exercise.easeIn) return all
  let next = isoToMs(iso)
  let from = all.length
  while (from > 0) {
    const at = isoToMs(all[from - 1].iso)
    if ((next - at) / 86400000 > LAYOFF_DAYS) break
    next = at
    from--
  }
  return all.slice(from)
}

/** Most recent logged session for a workout type, or null. */
export function lastSessionForType(rows, workoutType, beforeISO) {
  let latest = ''
  for (const r of rows) {
    if (String(r.workout_type) !== workoutType) continue
    if (beforeISO && r.date >= beforeISO) continue
    if (r.date > latest) latest = r.date
  }
  if (!latest) return null
  const sets = indexOf(rows).byDate[latest].filter(r => String(r.workout_type) === workoutType)
  return { date: latest, sets }
}

/** Summary numbers for one exercise: best weight, best reps, last session. */
export function statsFor(rows, exerciseName) {
  const history = historyFor(rows, exerciseName)
  if (!history.length) return null
  let bestWeight = 0, bestReps = 0
  for (const s of history) {
    for (const r of s.sets) {
      bestWeight = Math.max(bestWeight, Number(r.weight_kg) || 0)
      bestReps = Math.max(bestReps, Number(r.reps) || 0)
    }
  }
  return { sessions: history.length, bestWeight, bestReps, last: history[history.length - 1] }
}

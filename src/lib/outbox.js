// src/lib/outbox.js
// Write-behind queue for logged sets.
//
// Logging a set must never wait on the network: a gym basement has no signal
// and Apps Script takes a second or two even when it does. Every write lands
// here first — synchronously, in localStorage — and is pushed to the sheet in
// the background, retried until it sticks. The UI reads pending rows merged
// over the fetched ones (see useSheetData), so what you logged is on screen
// the moment you tap.
//
// Rows are keyed by date|workout_type|exercise|set_num, the same key the
// sheet upserts on, so re-queuing a set replaces its earlier version and
// re-sending after a dropped connection can't duplicate it.
//
// The sheet API has no delete. Removing a set that already reached the sheet
// queues a blank row for its key (a tombstone); blank rows are ignored by
// every screen.

import { saveSessionBatch } from './sheets'
import { isConfigured } from './settings'

const KEY = 'trainapp:outbox:v1'
const FLUSH_DELAY_MS = 2500
const RETRY_MS = [5_000, 15_000, 60_000]

export const rowKey = (r) =>
  [r.date, r.workout_type, r.exercise, String(r.set_num)].join('|')

export const isBlankRow = (r) => isBlank(r.weight_kg) && isBlank(r.reps)
const isBlank = (v) => v == null || v === ''

let pending = load()          // { [key]: row }
let state = 'idle'            // 'idle' | 'syncing' | 'error'
let lastError = null
let timer = null
let failures = 0
let inFlight = new Set()
let snapshot = null
const listeners = new Set()
const syncedListeners = new Set()

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} }
}

function commit() {
  try { localStorage.setItem(KEY, JSON.stringify(pending)) } catch {}
  snapshot = null
  listeners.forEach(fn => fn())
}

function schedule(ms) {
  clearTimeout(timer)
  timer = setTimeout(flush, ms)
}

// ─── Writes ────────────────────────────────────────────────────

/** Queue rows for the sheet. Returns immediately. */
export function queueRows(rows) {
  if (!rows?.length) return
  pending = { ...pending }
  for (const r of rows) pending[rowKey(r)] = r
  commit()
  schedule(FLUSH_DELAY_MS)
}

/**
 * Remove sets. `onSheet(key)` says whether a key already reached the sheet;
 * those get a tombstone, the rest are simply dropped from the queue.
 */
export function removeRows(rows, onSheet) {
  if (!rows?.length) return
  pending = { ...pending }
  for (const r of rows) {
    const key = rowKey(r)
    if (inFlight.has(key) || onSheet?.(key)) {
      pending[key] = { ...r, weight_kg: '', reps: '', rpe: '', notes: '' }
    } else {
      delete pending[key]
    }
  }
  commit()
  schedule(FLUSH_DELAY_MS)
}

// ─── Sync ──────────────────────────────────────────────────────

/** Push everything pending now. Safe to call at any time, from anywhere. */
export async function flush() {
  clearTimeout(timer)
  if (state === 'syncing' || !isConfigured()) return
  const keys = Object.keys(pending)
  if (!keys.length) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return

  const sent = keys.map(k => pending[k])
  inFlight = new Set(keys)
  state = 'syncing'
  commit()

  let failedKeys = new Set()
  try {
    const res = await saveSessionBatch(sent)
    failedKeys = new Set((res.failures || []).map(f => rowKey(f.row)))
    lastError = failedKeys.size ? new Error(res.failures[0].error || 'Some sets failed to save') : null
  } catch (e) {
    failedKeys = new Set(keys)
    lastError = e
  }

  // Drop what landed — unless it was edited again while the request was out.
  const landed = []
  pending = { ...pending }
  keys.forEach((k, i) => {
    if (failedKeys.has(k)) return
    landed.push(sent[i])
    if (pending[k] === sent[i]) delete pending[k]
  })
  inFlight = new Set()
  state = lastError ? 'error' : 'idle'
  failures = lastError ? failures + 1 : 0
  commit()
  if (landed.length) syncedListeners.forEach(fn => fn(landed))

  if (lastError) schedule(RETRY_MS[Math.min(failures - 1, RETRY_MS.length - 1)])
  else if (Object.keys(pending).length) schedule(FLUSH_DELAY_MS)
}

// ─── Reads ─────────────────────────────────────────────────────

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Called with the rows of each successful push. */
export function onSynced(fn) {
  syncedListeners.add(fn)
  return () => syncedListeners.delete(fn)
}

export const pendingRows = () => pending

/** Stable between changes, so it can back useSyncExternalStore. */
export function syncStatus() {
  snapshot ||= {
    pending: Object.keys(pending).length,
    state,
    error: lastError?.message || null,
  }
  return snapshot
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => flush())
  window.addEventListener('settings-changed', () => schedule(FLUSH_DELAY_MS))
  // Leaving the app is the last sure chance to send — don't wait for the timer.
  document.addEventListener('visibilitychange', () => { flush() })
  // Another tab changed the queue.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) { pending = load(); snapshot = null; listeners.forEach(fn => fn()) }
  })
  if (Object.keys(pending).length) schedule(1000)
}

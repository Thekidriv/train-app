// src/lib/nutrition/sync.js
// Optional backup and cross-device sync of the nutrition store through the
// same Apps Script web app the workouts use (see docs/APPS_SCRIPT_NUTRITION.md).
//
// The store stays local-first. A sync is a whole-snapshot push or pull, never
// a merge. Images in IndexedDB are NOT synced.
//
// Same transport as src/lib/sheets.js: text/plain POST (no CORS preflight),
// secret in the body, redirect follow, JSON reply. Reads are POSTs too, so the
// secret never appears in a URL.

import useNutritionStore, { DATA_KEYS } from '../../store/useNutritionStore'
import { getSettings } from '../settings'

/** Own small localStorage key: { deviceId, dirtyAt, syncedAt }. */
export const SYNC_META_KEY = 'grind-nutrition-sync-v1'

/** Characters per chunk. A Sheets cell holds at most 50,000. */
export const CHUNK_SIZE = 40000

const AUTO_PUSH_DELAY_MS = 30000
const RETRY_DELAY_MS = 5 * 60 * 1000
const REQUEST_TIMEOUT_MS = 60000
// fetch({ keepalive: true }) is limited to about 64 KB of body.
const KEEPALIVE_MAX_BYTES = 60000
// Per-device prefs: not part of the snapshot, and changing them is not a
// data change.
const LOCAL_ONLY_PREFS = ['syncEnabled', 'lastSyncAt']

export const MSG_NOT_CONFIGURED = 'Set the Apps Script URL and password in the main Settings first.'
export const MSG_NEEDS_UPGRADE =
  'The Apps Script needs the nutrition upgrade. Paste the script from docs/APPS_SCRIPT_NUTRITION.md and redeploy.'
export const MSG_UNAUTHORIZED = 'Unauthorized. Check the password in the main Settings.'

// ─── Pure helpers ──────────────────────────────────────────────────

/**
 * Split a string into pieces of at most `size` characters. Never splits a
 * surrogate pair. '' gives [].
 */
export function chunkString(str, size = CHUNK_SIZE) {
  const s = String(str == null ? '' : str)
  const n = Math.max(2, Math.floor(Number(size)) || CHUNK_SIZE)
  const out = []
  let i = 0
  while (i < s.length) {
    let end = Math.min(i + n, s.length)
    if (end < s.length) {
      const code = s.charCodeAt(end - 1)
      if (code >= 0xd800 && code <= 0xdbff) end -= 1
    }
    out.push(s.slice(i, end))
    i = end
  }
  return out
}

/** Inverse of chunkString. */
export function joinChunks(chunks) {
  if (!Array.isArray(chunks)) return ''
  return chunks.map((c) => (c == null ? '' : String(c))).join('')
}

/** JSON with every non-ASCII character escaped, so no hop can mangle it. */
export function toAsciiJson(value) {
  return JSON.stringify(value).replace(
    /[\u007f-\uffff]/g,
    (c) => '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4)
  )
}

/**
 * Decide what a sync should do.
 *
 *   remote      { exists, ts, deviceId } from the sheet, or null
 *   lastSyncAt  timestamp of the snapshot this device last pushed or pulled
 *   dirtyAt     set when local data changed since then, else null
 *   deviceId    this device
 *   localEmpty  true when this device holds no data of its own
 *
 * Timestamps are compared for equality only, never ordered, so clocks that
 * disagree between devices cannot cause a wrong decision.
 *
 * Returns 'push' | 'pull' | 'conflict' | 'none'.
 */
export function decideSyncDirection({ remote, lastSyncAt, dirtyAt, deviceId, localEmpty } = {}) {
  const remoteExists = !!(remote && remote.exists !== false && remote.ts)
  const localChanged = !!dirtyAt

  // Nothing in the sheet yet: make the first backup.
  if (!remoteExists) return 'push'

  // A snapshot this device wrote itself is never news to it (covers a push
  // whose reply was lost, e.g. one sent while the page was closing).
  const fromThisDevice = !!deviceId && remote.deviceId === deviceId
  const remoteChanged = !fromThisDevice && remote.ts !== (lastSyncAt || null)

  if (!remoteChanged) return localChanged ? 'push' : 'none'

  if (!lastSyncAt) {
    // First contact with a sheet another device filled. Data here may predate
    // change tracking, so anything on the device counts as a local change.
    return localEmpty ? 'pull' : 'conflict'
  }
  return localChanged ? 'conflict' : 'pull'
}

/** Turn the raw text of an Apps Script reply into a result object. */
export function parseScriptResponse(text) {
  const raw = String(text == null ? '' : text)
  const trimmed = raw.trim()
  let data = null
  try {
    data = JSON.parse(trimmed)
  } catch {
    data = null
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    if (data.ok === true) return data
    const error = String(data.error || 'Sync failed')
    if (/unknown action/i.test(error)) return { ok: false, needsUpgrade: true, error: MSG_NEEDS_UPGRADE }
    if (/unauthorized/i.test(error)) return { ok: false, unauthorized: true, error: MSG_UNAUTHORIZED }
    if (data.conflict) return { ok: false, conflict: true, remote: data.remote || null, error }
    return { ok: false, error }
  }
  // Not a JSON object. The pre-upsert script answers 'OK' to anything.
  if (trimmed === 'OK') return { ok: false, needsUpgrade: true, error: MSG_NEEDS_UPGRADE }
  if (trimmed.toLowerCase().includes('unauthorized')) {
    return { ok: false, unauthorized: true, error: MSG_UNAUTHORIZED }
  }
  return { ok: false, error: 'Unexpected response from the script: ' + trimmed.slice(0, 140) }
}

/** True when the store holds nothing the user created. */
export function isLocalEmpty(s) {
  if (!s) return true
  const lists = ['diary', 'customFoods', 'savedMeals', 'weights', 'plan', 'shoppingExtras', 'groceryTrips', 'inbox']
  for (const k of lists) if (Array.isArray(s[k]) && s[k].length) return false
  if (s.water && Object.keys(s.water).length) return false
  if (s.prices && Object.keys(s.prices).length) return false
  if (Array.isArray(s.recipes) && s.recipes.some((r) => !r || !r.seeded)) return false
  return true
}

/** The snapshot that is pushed: exportData() without per-device prefs. */
export function buildSnapshot(exported) {
  const out = { ...exported }
  if (out.prefs && typeof out.prefs === 'object') {
    out.prefs = { ...out.prefs }
    for (const k of LOCAL_ONLY_PREFS) delete out.prefs[k]
  }
  return out
}

// ─── Own localStorage record ───────────────────────────────────────

let memoryMeta = {}

function readMeta() {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') memoryMeta = parsed
    }
  } catch {
    // No storage (private mode, tests): fall back to memory.
  }
  return memoryMeta
}

function writeMeta(patch) {
  memoryMeta = { ...readMeta(), ...patch }
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(memoryMeta))
  } catch {
    // Kept in memory only.
  }
  return memoryMeta
}

function makeId() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  } catch {
    // fall through
  }
  return 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

export function getDeviceId() {
  const meta = readMeta()
  if (meta.deviceId) return meta.deviceId
  return writeMeta({ deviceId: makeId() }).deviceId
}

/** ISO timestamp of the first local change since the last sync, or null. */
export function getDirtyAt() {
  return readMeta().dirtyAt || null
}

function isConfigured() {
  try {
    const { appsScriptUrl, password } = getSettings()
    return !!(appsScriptUrl && password)
  } catch {
    return false
  }
}

function credsKey() {
  try {
    const { appsScriptUrl, password } = getSettings()
    return String(appsScriptUrl || '') + '\n' + String(password || '')
  } catch {
    return ''
  }
}

// ─── Observable sync state (for the UI) ────────────────────────────

const listeners = new Set()
// script: 'unknown' | 'ready' | 'needs-upgrade' | 'unauthorized' | 'error'
let live = { busy: false, script: 'unknown', error: null, conflict: null }
let snapshot = null

function buildState() {
  const meta = readMeta()
  return {
    ...live,
    configured: isConfigured(),
    dirtyAt: meta.dirtyAt || null,
    syncedAt: meta.syncedAt || null,
  }
}

function notify(patch) {
  if (patch) live = { ...live, ...patch }
  snapshot = buildState()
  for (const fn of Array.from(listeners)) {
    try {
      fn(snapshot)
    } catch {
      // A broken listener must not break sync.
    }
  }
}

/** Current state. Stable reference until something changes. */
export function getSyncState() {
  if (!snapshot) snapshot = buildState()
  return snapshot
}

/** Subscribe to state changes. Returns an unsubscribe function. */
export function subscribeSyncState(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function noteResult(res) {
  if (!res) return
  if (res.ok) notify({ script: 'ready', error: null })
  else if (res.needsUpgrade) notify({ script: 'needs-upgrade', error: res.error })
  else if (res.unauthorized) notify({ script: 'unauthorized', error: res.error })
  else if (res.conflict) notify({ script: 'ready', error: null })
  else if (res.notConfigured || res.busy) notify()
  else if (res.network) notify({ script: 'error', error: res.error })
  else notify({ script: live.script === 'unknown' ? 'error' : live.script, error: res.error || 'Sync failed' })
}

// ─── Local change tracking ─────────────────────────────────────────

let applyingRemote = false

function prefsDiffer(a = {}, b = {}) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})])
  for (const k of keys) {
    if (LOCAL_ONLY_PREFS.includes(k)) continue
    if ((a || {})[k] !== (b || {})[k]) return true
  }
  return false
}

function dataChanged(state, prev) {
  for (const k of DATA_KEYS) {
    if (state[k] === prev[k]) continue
    if (k === 'prefs') {
      if (prefsDiffer(state.prefs, prev.prefs)) return true
      continue
    }
    return true
  }
  return false
}

function markDirty() {
  // Keep the time of the FIRST unsynced change; later ones only reschedule.
  if (!readMeta().dirtyAt) writeMeta({ dirtyAt: new Date().toISOString() })
  dirtySeq += 1
  notify()
  scheduleAutoPush(AUTO_PUSH_DELAY_MS)
}

// Counts local changes, so a push can tell whether more arrived while it ran.
let dirtySeq = 0

try {
  useNutritionStore.subscribe((state, prev) => {
    try {
      if (applyingRemote || !prev) return
      if (dataChanged(state, prev)) markDirty()
    } catch {
      // Tracking must never break the store.
    }
  })
} catch {
  // Store unavailable: sync simply never sees changes.
}

// ─── Transport ─────────────────────────────────────────────────────

async function post(payload, { keepalive = false } = {}) {
  let url = ''
  let secret = ''
  try {
    const s = getSettings()
    url = s.appsScriptUrl
    secret = s.password
  } catch {
    // treated as not configured
  }
  if (!url || !secret) return { ok: false, notConfigured: true, error: MSG_NOT_CONFIGURED }

  const body = JSON.stringify({ secret, ...payload })
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
    redirect: 'follow',
  }
  let timer = null
  if (keepalive && body.length <= KEEPALIVE_MAX_BYTES) {
    init.keepalive = true
  } else if (typeof AbortController !== 'undefined') {
    const ctrl = new AbortController()
    init.signal = ctrl.signal
    timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS)
  }

  let text
  try {
    const res = await fetch(url, init)
    text = await res.text()
  } catch (e) {
    const why = e && e.name === 'AbortError' ? 'timed out' : (e && e.message) || 'request failed'
    return { ok: false, network: true, error: 'Network error: ' + why }
  } finally {
    if (timer) clearTimeout(timer)
  }
  return parseScriptResponse(text)
}

// One operation at a time.
let inFlight = false

async function exclusive(fn) {
  if (inFlight) return { ok: false, busy: true, error: 'A sync is already running.' }
  inFlight = true
  notify({ busy: true })
  try {
    const res = await fn()
    noteResult(res)
    return res
  } catch (e) {
    const res = { ok: false, error: (e && e.message) || 'Sync failed' }
    noteResult(res)
    return res
  } finally {
    inFlight = false
    notify({ busy: false })
  }
}

function localSummary() {
  const s = useNutritionStore.getState()
  return {
    deviceId: getDeviceId(),
    dirtyAt: getDirtyAt(),
    lastSyncAt: (s.prefs && s.prefs.lastSyncAt) || null,
    entries: Array.isArray(s.diary) ? s.diary.length : 0,
  }
}

function remoteSummary(res) {
  if (!res || res.exists === false || !res.ts) return null
  return {
    exists: true,
    ts: res.ts,
    deviceId: res.deviceId || '',
    size: Number(res.size) || 0,
    savedAt: res.savedAt || '',
  }
}

function conflictResult(remote, error) {
  const res = {
    ok: false,
    conflict: true,
    remote: remote || null,
    local: localSummary(),
    error: error || 'This device and the sheet both changed.',
  }
  notify({ conflict: { remote: res.remote, local: res.local } })
  return res
}

function markSynced(ts, seqAtStart) {
  useNutritionStore.getState().setPrefs({ lastSyncAt: ts })
  const patch = { syncedAt: new Date().toISOString() }
  // Changes made while the request was in flight stay dirty.
  if (seqAtStart === undefined || seqAtStart === dirtySeq) patch.dirtyAt = null
  writeMeta(patch)
  notify({ conflict: null, error: null })
  if (patch.dirtyAt !== null) scheduleAutoPush(AUTO_PUSH_DELAY_MS)
}

// ─── Operations ────────────────────────────────────────────────────

async function doGetMeta() {
  const res = await post({ action: 'nutrition-meta' })
  if (!res.ok) return res
  const remote = remoteSummary(res)
  return remote ? { ok: true, ...remote } : { ok: true, exists: false }
}

async function doPush({ force = false, keepalive = false } = {}) {
  const store = useNutritionStore.getState()
  const seqAtStart = dirtySeq
  const json = toAsciiJson(buildSnapshot(store.exportData()))
  const chunks = chunkString(json, CHUNK_SIZE)
  const ts = new Date().toISOString()
  const payload = {
    action: 'nutrition-push',
    ts,
    deviceId: getDeviceId(),
    size: json.length,
    chunks,
  }
  if (force) payload.force = true
  else payload.expectTs = (store.prefs && store.prefs.lastSyncAt) || ''

  const res = await post(payload, { keepalive })
  if (!res.ok) {
    if (res.conflict) return conflictResult(remoteSummary(res.remote), res.error)
    return res
  }
  const savedTs = res.ts || ts
  markSynced(savedTs, seqAtStart)
  return {
    ok: true,
    direction: 'push',
    ts: savedTs,
    size: json.length,
    chunks: chunks.length,
    logs: res.logs || null,
  }
}

async function doPull({ onlyIfClean = false } = {}) {
  const res = await post({ action: 'nutrition-pull' })
  if (!res.ok) return res
  if (res.exists === false || !res.ts) {
    return { ok: false, empty: true, error: 'Nothing is backed up in the sheet yet.' }
  }
  const json = joinChunks(res.chunks)
  if (res.size != null && Number(res.size) !== json.length) {
    return { ok: false, error: 'The backup in the sheet is incomplete. Nothing was changed.' }
  }
  let data
  try {
    data = JSON.parse(json)
  } catch {
    return { ok: false, error: 'The backup in the sheet could not be read. Nothing was changed.' }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !DATA_KEYS.some((k) => data[k] !== undefined)) {
    return { ok: false, error: 'The backup in the sheet is not nutrition data. Nothing was changed.' }
  }
  for (const k of ['diary', 'recipes', 'weights']) {
    if (data[k] !== undefined && !Array.isArray(data[k])) {
      return { ok: false, error: 'The backup in the sheet is damaged. Nothing was changed.' }
    }
  }
  // A change made while the download ran must not be thrown away silently.
  if (onlyIfClean && getDirtyAt()) return conflictResult(remoteSummary(res))

  // Per-device prefs stay as they are on this device.
  if (data.prefs && typeof data.prefs === 'object') {
    data.prefs = { ...data.prefs }
    for (const k of LOCAL_ONLY_PREFS) delete data.prefs[k]
  }
  applyingRemote = true
  let imported = false
  try {
    imported = useNutritionStore.getState().importData(data)
  } finally {
    applyingRemote = false
  }
  if (!imported) return { ok: false, error: 'The backup could not be applied. Nothing was changed.' }
  markSynced(res.ts)
  return { ok: true, direction: 'pull', ts: res.ts, size: json.length, remote: remoteSummary(res) }
}

/** Timestamp, device id and size of the snapshot in the sheet. Never throws. */
export function getRemoteMeta() {
  return exclusive(() => doGetMeta())
}

/**
 * Back up this device to the sheet. Refused with { conflict: true } when
 * another device saved a snapshot this device has not seen, unless
 * `force` is set. Never throws.
 */
export function pushAll(options = {}) {
  return exclusive(() => doPush(options))
}

/** Replace this device's nutrition data with the sheet's. Never throws. */
export function pullAll() {
  return exclusive(() => doPull())
}

/**
 * Sync in whichever direction is safe. Returns
 * { ok: true, direction: 'push' | 'pull' | 'none' } or, when both sides
 * changed, { ok: false, conflict: true, remote, local }. Never throws.
 */
export function syncNow() {
  return exclusive(async () => {
    const meta = await doGetMeta()
    if (!meta.ok) return meta
    const remote = meta.exists === false ? null : meta
    const s = useNutritionStore.getState()
    const lastSyncAt = (s.prefs && s.prefs.lastSyncAt) || null
    const localEmpty = isLocalEmpty(s)
    const direction = decideSyncDirection({
      remote,
      lastSyncAt,
      dirtyAt: getDirtyAt(),
      deviceId: getDeviceId(),
      localEmpty,
    })
    if (direction === 'conflict') return conflictResult(remote)
    if (direction === 'push') return doPush()
    if (direction === 'pull') return doPull({ onlyIfClean: !(localEmpty && !lastSyncAt) })
    notify({ conflict: null })
    return { ok: true, direction: 'none', ts: remote ? remote.ts : null }
  })
}

/**
 * Settle a conflict. 'local' keeps this device (overwrites the sheet),
 * 'remote' uses the sheet (replaces this device's data). Never throws.
 */
export function resolveConflict(choice) {
  if (choice === 'local') return exclusive(() => doPush({ force: true }))
  if (choice === 'remote') return exclusive(() => doPull())
  return Promise.resolve({ ok: false, error: 'Choose which copy to keep.' })
}

// ─── Auto sync ─────────────────────────────────────────────────────

let autoStarted = false
let autoTimer = null

function syncEnabled() {
  try {
    const p = useNutritionStore.getState().prefs
    return !!(p && p.syncEnabled)
  } catch {
    return false
  }
}

function canAutoPush() {
  return (
    autoStarted &&
    syncEnabled() &&
    isConfigured() &&
    !!getDirtyAt() &&
    !live.conflict &&
    live.script !== 'needs-upgrade' &&
    live.script !== 'unauthorized'
  )
}

function scheduleAutoPush(delayMs) {
  try {
    if (!autoStarted) return
    if (autoTimer) clearTimeout(autoTimer)
    autoTimer = setTimeout(autoPush, delayMs)
  } catch {
    // never throws
  }
}

async function autoPush({ keepalive = false } = {}) {
  try {
    if (autoTimer) {
      clearTimeout(autoTimer)
      autoTimer = null
    }
    if (!canAutoPush()) return
    const res = await pushAll({ keepalive })
    if (res && (res.network || res.busy)) scheduleAutoPush(res.busy ? AUTO_PUSH_DELAY_MS : RETRY_DELAY_MS)
  } catch {
    // never throws
  }
}

/**
 * Start background sync. Safe to call any number of times and never throws.
 * While prefs.syncEnabled is on it syncs once now, pushes about 30 seconds
 * after the last change, and makes a best-effort push when the page is hidden.
 */
export function startAutoSync() {
  try {
    if (autoStarted) return true
    autoStarted = true
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') autoPush({ keepalive: true })
      })
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('pagehide', () => autoPush({ keepalive: true }))
      window.addEventListener('online', () => scheduleAutoPush(5000))
      // New URL or password: forget what we knew about the script.
      let creds = credsKey()
      window.addEventListener('settings-changed', () => {
        const next = credsKey()
        if (next === creds) return
        creds = next
        notify({ script: 'unknown', error: null, conflict: null })
      })
    }
    if (syncEnabled() && isConfigured()) {
      syncNow().catch(() => {})
    }
    return true
  } catch {
    return false
  }
}

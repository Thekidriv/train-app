// Pure helpers for backup, restore and wipe. No React.
// "Shape" is the current store state: a key that holds an array there must
// hold an array in a backup, and a key that holds an object must hold an object.
import { DATA_KEYS, DEFAULT_TARGETS } from '../../../store/useNutritionStore'

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024
export const DELETE_WORD = 'DELETE'

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

function sameKind(sample, value) {
  return Array.isArray(sample) ? Array.isArray(value) : isObj(value)
}

/** Keep only finite, non-negative numbers for keys we know about. */
function cleanTargets(t) {
  const out = {}
  for (const k of Object.keys(DEFAULT_TARGETS)) {
    const v = Number(t[k])
    if (Number.isFinite(v) && v >= 0) out[k] = v
  }
  return out
}

function cleanPrefs(p, currentPrefs) {
  const out = {}
  for (const k of Object.keys(currentPrefs || {})) {
    if (p[k] === undefined) continue
    if (k === 'usdaApiKey') {
      // An empty key in the file must not wipe the one on this device.
      if (typeof p[k] === 'string' && p[k].trim()) out[k] = p[k].trim()
    } else if (k === 'waterStepMl' || k === 'sharedPortions') {
      if (Number(p[k]) > 0) out[k] = Number(p[k])
    } else if (k === 'weightUnit') {
      if (p[k] === 'lb' || p[k] === 'kg') out[k] = p[k]
    } else {
      out[k] = p[k]
    }
  }
  return out
}

/**
 * Check a parsed backup file against the current store state.
 * Returns { ok: false, error } or { ok: true, data, summary, exportedAt }.
 * `data` is safe to hand to importData: wrong-typed sections are rejected,
 * and data sections missing from the file are emptied so that import is a
 * true replace. Targets and prefs missing from the file are left alone.
 */
export function validateBackup(parsed, state) {
  if (!isObj(parsed)) return { ok: false, error: 'This file is not a Grind nutrition backup.' }
  if (parsed.version !== undefined && !(Number(parsed.version) <= 1)) {
    return { ok: false, error: 'This backup comes from a newer version of the app.' }
  }
  const present = DATA_KEYS.filter((k) => parsed[k] !== undefined)
  if (!present.length) return { ok: false, error: 'This file has no nutrition data in it.' }
  const bad = present.filter((k) => !sameKind(state[k], parsed[k]))
  if (bad.length) return { ok: false, error: `The file is damaged or not a backup (bad section: ${bad.join(', ')}).` }

  const data = {}
  for (const k of DATA_KEYS) {
    if (k === 'targets') {
      if (parsed.targets) data.targets = cleanTargets(parsed.targets)
    } else if (k === 'prefs') {
      if (parsed.prefs) data.prefs = cleanPrefs(parsed.prefs, state.prefs)
    } else if (parsed[k] !== undefined) {
      data[k] = parsed[k]
    } else {
      data[k] = Array.isArray(state[k]) ? [] : {}
    }
  }
  // Rows the rest of the app cannot read safely are dropped, not imported.
  data.diary = data.diary.filter((e) => isObj(e) && typeof e.date === 'string' && isObj(e.nutrients))
  data.recipes = data.recipes.filter((r) => isObj(r) && r.id && Array.isArray(r.ingredients))
  data.weights = data.weights
    .filter((w) => isObj(w) && /^\d{4}-\d{2}-\d{2}$/.test(String(w.date)) && Number(w.lb) > 0)
    .map((w) => ({ date: w.date, lb: Number(w.lb) }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const water = {}
  for (const [date, ml] of Object.entries(data.water)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number(ml) >= 0) water[date] = Number(ml)
  }
  data.water = water
  if (parsed.seededRecipes !== undefined) data.seededRecipes = !!parsed.seededRecipes

  return {
    ok: true,
    data,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    summary: summarize(data),
  }
}

/** Short counts shown before the user confirms an import. */
export function summarize(data) {
  const count = (v) => (Array.isArray(v) ? v.length : isObj(v) ? Object.keys(v).length : 0)
  return [
    { label: 'Diary entries', n: count(data.diary) },
    { label: 'Recipes', n: count(data.recipes) },
    { label: 'Weigh-ins', n: count(data.weights) },
    { label: 'Water days', n: count(data.water) },
    { label: 'Planned meals', n: count(data.plan) },
    { label: 'Inbox items', n: count(data.inbox) },
  ]
}

/**
 * Empty value for every data key. Targets go back to defaults and prefs are
 * left out so importData keeps them as they are. Only nutrition keys appear
 * here, so workout data cannot be touched.
 */
export function emptyData(state) {
  const out = {}
  for (const k of DATA_KEYS) {
    if (k === 'prefs') continue
    if (k === 'targets') out.targets = { ...DEFAULT_TARGETS }
    else out[k] = Array.isArray(state[k]) ? [] : {}
  }
  out.seededRecipes = false // starter recipes come back, like a fresh install
  return out
}

/** The export object as written to disk. The USDA key never leaves the device. */
export function backupFileContents(exported) {
  const out = { ...exported, prefs: { ...(exported.prefs || {}) } }
  delete out.prefs.usdaApiKey
  return JSON.stringify(out, null, 2)
}

// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

// ─── Browser stand-ins (must exist before the store module loads) ───
const storage = new Map()
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => { storage.set(k, String(v)) },
  removeItem: (k) => { storage.delete(k) },
}

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../..')
const SETTINGS_KEY = 'trainapp:settings:v1'
const PASSWORD = 'CHANGE_ME_BEFORE_DEPLOY'
const URL_ = 'https://script.example.test/exec'

// ─── A small stand-in for the Sheets API used by Code.gs ───────────
// It is strict where a mistake would hurt: out-of-grid ranges, ragged or
// wrong-sized setValues, and cells over 50,000 characters all throw.
function makeSheet(name) {
  const sheet = {
    name, grid: [], maxRows: 1000, maxCols: 26, frozen: 0,
    getName: () => name,
    getMaxRows: () => sheet.maxRows,
    getMaxColumns: () => sheet.maxCols,
    insertRowsAfter: (after, n) => { sheet.maxRows += n },
    insertColumnsAfter: (after, n) => { sheet.maxCols += n },
    setFrozenRows: (n) => { sheet.frozen = n },
    cell: (r, c) => (sheet.grid[r - 1] && sheet.grid[r - 1][c - 1] !== undefined ? sheet.grid[r - 1][c - 1] : ''),
    put: (r, c, v) => {
      if (typeof v === 'string' && v.length > 50000) throw new Error('cell over 50000 characters')
      while (sheet.grid.length < r) sheet.grid.push([])
      sheet.grid[r - 1][c - 1] = v
    },
    getLastRow: () => {
      for (let r = sheet.grid.length; r >= 1; r--) {
        if ((sheet.grid[r - 1] || []).some((v) => v !== '' && v !== undefined)) return r
      }
      return 0
    },
    getLastColumn: () => {
      let last = 0
      sheet.grid.forEach((row) => row.forEach((v, i) => { if (v !== '' && v !== undefined) last = Math.max(last, i + 1) }))
      return last
    },
    getRange: (r, c, nr = 1, nc = 1) => {
      if (r < 1 || c < 1 || nr < 1 || nc < 1 || r + nr - 1 > sheet.maxRows || c + nc - 1 > sheet.maxCols) {
        throw new Error(`range out of bounds on ${name}: ${r},${c},${nr},${nc}`)
      }
      return {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => sheet.cell(r + i, c + j))),
        getValue: () => sheet.cell(r, c),
        setValue: (v) => sheet.put(r, c, v),
        setValues: (vals) => {
          if (vals.length !== nr || vals.some((row) => row.length !== nc)) throw new Error('setValues size mismatch')
          vals.forEach((row, i) => row.forEach((v, j) => sheet.put(r + i, c + j, v)))
        },
        clearContent: () => {
          for (let i = 0; i < nr && r + i <= sheet.grid.length; i++) for (let j = 0; j < nc; j++) sheet.put(r + i, c + j, '')
        },
        setNumberFormat: () => {},
      }
    },
    getDataRange: () => sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), Math.max(sheet.getLastColumn(), 1)),
    appendRow: (arr) => { const r = sheet.getLastRow() + 1; arr.forEach((v, j) => sheet.put(r, j + 1, v)) },
    deleteRow: (n) => { sheet.grid.splice(n - 1, 1) },
    clearContents: () => { sheet.grid = [] },
  }
  return sheet
}

const WORKOUT_HEADERS = ['date', 'workout_type', 'exercise', 'set_num', 'weight_kg', 'reps', 'rpe', 'notes', 'timestamp']

function makeBackend(mdPath) {
  const md = readFileSync(resolve(root, mdPath), 'utf8')
  const code = md.match(/```javascript\n([\s\S]*?)```/)[1]
  const workout = makeSheet('Sheet1')
  workout.appendRow(WORKOUT_HEADERS)
  const ss = {
    sheets: [workout],
    getActiveSheet: () => ss.sheets[0], // a web app sees the first tab
    getSheets: () => ss.sheets.slice(),
    getNumSheets: () => ss.sheets.length,
    getSheetByName: (n) => ss.sheets.find((s) => s.name === n) || null,
    insertSheet: (n, index) => { const s = makeSheet(n); ss.sheets.splice(index, 0, s); return s },
  }
  const out = (text) => ({ text, mime: 'TEXT', setMimeType(m) { this.mime = m; return this } })
  const api = new Function(
    'SpreadsheetApp', 'LockService', 'ContentService',
    code + '\nreturn { doGet, doPost };'
  )(
    { getActiveSpreadsheet: () => ss, flush: () => {} },
    { getDocumentLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    { createTextOutput: out, MimeType: { JSON: 'JSON', JAVASCRIPT: 'JAVASCRIPT' } }
  )
  return {
    ss,
    workout,
    post: (body) => api.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }),
    get: (parameter) => api.doGet({ parameter }),
  }
}

const v2 = () => makeBackend('APPS_SCRIPT_DEPLOY.md')
const v3 = () => makeBackend('docs/APPS_SCRIPT_NUTRITION.md')

// ─── Module under test ─────────────────────────────────────────────
let sync
let useNutritionStore
let backend
let initialState

beforeAll(async () => {
  useNutritionStore = (await import('../../store/useNutritionStore')).default
  sync = await import('./sync')
  initialState = useNutritionStore.getState()
})

function configure(on = true) {
  if (on) storage.set(SETTINGS_KEY, JSON.stringify({ appsScriptUrl: URL_, password: PASSWORD, stateVersion: 5 }))
  else storage.delete(SETTINGS_KEY)
}

function resetDevice() {
  storage.delete(sync.SYNC_META_KEY)
  storage.set(sync.SYNC_META_KEY, JSON.stringify({ deviceId: 'device-A' }))
  useNutritionStore.setState({
    diary: [], weights: [], water: {}, customFoods: [], recentFoods: [], favorites: [], recipes: [],
    savedMeals: [], prices: {}, plan: [], shoppingChecked: {}, shoppingExtras: [], groceryTrips: [], inbox: [],
    prefs: { ...initialState.prefs, syncEnabled: false, lastSyncAt: null },
  })
  storage.set(sync.SYNC_META_KEY, JSON.stringify({ deviceId: 'device-A' }))
}

function useBackend(b) {
  backend = b
  globalThis.fetch = vi.fn(async (url, init) => {
    expect(url).toBe(URL_)
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toMatch(/^text\/plain/)
    expect(url).not.toContain(PASSWORD)
    return { text: async () => backend.post(init.body).text }
  })
}

const food = (name) => ({
  id: name, name, brand: '', source: 'custom', barcode: '', servingSize: 100, servingUnit: 'g', servingLabel: '',
  per100: { kcal: 200, protein: 10, carbs: 20, fat: 5 },
})

// ─── Pure helpers ──────────────────────────────────────────────────
describe('chunkString / joinChunks', () => {
  it('splits into pieces no longer than the size and joins back', () => {
    const s = 'abcdefghij'.repeat(1234)
    const chunks = sync.chunkString(s, 1000)
    expect(chunks.length).toBe(13)
    expect(chunks.every((c) => c.length <= 1000)).toBe(true)
    expect(sync.joinChunks(chunks)).toBe(s)
  })

  it('handles empty, short and exact-multiple strings', () => {
    expect(sync.chunkString('')).toEqual([])
    expect(sync.joinChunks([])).toBe('')
    expect(sync.joinChunks(null)).toBe('')
    expect(sync.chunkString('abc', 10)).toEqual(['abc'])
    expect(sync.chunkString('abcdef', 3)).toEqual(['abc', 'def'])
  })

  it('never splits a surrogate pair', () => {
    const s = 'a😀b😀c😀'
    for (const size of [2, 3, 4, 5]) {
      const chunks = sync.chunkString(s, size)
      expect(sync.joinChunks(chunks)).toBe(s)
      for (const c of chunks) {
        expect(c.length).toBeLessThanOrEqual(size)
        const last = c.charCodeAt(c.length - 1)
        expect(last >= 0xd800 && last <= 0xdbff).toBe(false)
      }
    }
  })

  it('defaults to a size that fits a Sheets cell', () => {
    expect(sync.CHUNK_SIZE).toBeLessThan(50000)
    expect(sync.chunkString('x'.repeat(100001)).map((c) => c.length)).toEqual([40000, 40000, 20001])
  })
})

describe('toAsciiJson', () => {
  it('is pure ASCII and parses back to the same value', () => {
    const v = { name: 'Crème brûlée 🍮', note: 'שלום', n: 1.5, nested: ['é'] }
    const json = sync.toAsciiJson(v)
    expect(/^[\x00-\x7e]*$/.test(json)).toBe(true)
    expect(JSON.parse(json)).toEqual(v)
  })
})

describe('decideSyncDirection', () => {
  const me = 'device-A'
  const remote = (ts, deviceId = 'device-B') => ({ exists: true, ts, deviceId })
  const decide = (o) => sync.decideSyncDirection({ deviceId: me, localEmpty: false, ...o })

  it('pushes when the sheet is empty', () => {
    expect(decide({ remote: null, lastSyncAt: null, dirtyAt: null })).toBe('push')
    expect(decide({ remote: { exists: false }, lastSyncAt: null, dirtyAt: 't' })).toBe('push')
  })
  it('does nothing when neither side changed', () => {
    expect(decide({ remote: remote('t1'), lastSyncAt: 't1', dirtyAt: null })).toBe('none')
  })
  it('pushes when only this device changed', () => {
    expect(decide({ remote: remote('t1'), lastSyncAt: 't1', dirtyAt: 't2' })).toBe('push')
  })
  it('pulls when only the sheet changed', () => {
    expect(decide({ remote: remote('t2'), lastSyncAt: 't1', dirtyAt: null })).toBe('pull')
  })
  it('reports a conflict when both changed', () => {
    expect(decide({ remote: remote('t2'), lastSyncAt: 't1', dirtyAt: 't3' })).toBe('conflict')
  })
  it('does not order timestamps, so a remote clock that runs behind still counts', () => {
    expect(decide({ remote: remote('2020-01-01T00:00:00.000Z'), lastSyncAt: '2026-01-01T00:00:00.000Z', dirtyAt: null })).toBe('pull')
  })
  it('treats its own snapshot as already seen', () => {
    expect(decide({ remote: remote('t2', me), lastSyncAt: 't1', dirtyAt: 't3' })).toBe('push')
    expect(decide({ remote: remote('t2', me), lastSyncAt: 't1', dirtyAt: null })).toBe('none')
  })
  it('on first contact pulls into an empty device and asks otherwise', () => {
    expect(decide({ remote: remote('t1'), lastSyncAt: null, dirtyAt: 't0', localEmpty: true })).toBe('pull')
    expect(decide({ remote: remote('t1'), lastSyncAt: null, dirtyAt: null, localEmpty: false })).toBe('conflict')
  })
})

describe('parseScriptResponse', () => {
  it('maps an old script to a clear upgrade message', () => {
    for (const text of ['{"ok":false,"error":"unknown action: nutrition-meta"}', 'OK']) {
      const r = sync.parseScriptResponse(text)
      expect(r).toMatchObject({ ok: false, needsUpgrade: true })
      expect(r.error).toMatch(/nutrition upgrade/)
    }
  })
  it('maps unauthorized', () => {
    expect(sync.parseScriptResponse('unauthorized')).toMatchObject({ ok: false, unauthorized: true })
  })
  it('passes success and conflict through and rejects HTML', () => {
    expect(sync.parseScriptResponse('{"ok":true,"exists":false}')).toEqual({ ok: true, exists: false })
    expect(sync.parseScriptResponse('{"ok":false,"conflict":true,"error":"conflict","remote":{"ts":"t"}}'))
      .toMatchObject({ ok: false, conflict: true, remote: { ts: 't' } })
    expect(sync.parseScriptResponse('<html>Sign in</html>').ok).toBe(false)
  })
})

// ─── Client against the v2 script (not upgraded) ───────────────────
describe('with the current v2 script', () => {
  beforeEach(() => { configure(); resetDevice(); useBackend(v2()) })

  it('reports that the script needs the nutrition upgrade and writes nothing', async () => {
    const before = JSON.stringify(backend.workout.grid)
    for (const fn of [sync.getRemoteMeta, sync.pushAll, sync.pullAll, sync.syncNow]) {
      const r = await fn()
      expect(r).toMatchObject({ ok: false, needsUpgrade: true })
    }
    expect(JSON.stringify(backend.workout.grid)).toBe(before)
    expect(backend.ss.sheets.length).toBe(1)
    expect(sync.getSyncState().script).toBe('needs-upgrade')
  })
})

describe('without settings', () => {
  it('says to set the URL and password and makes no request', async () => {
    configure(false); resetDevice(); useBackend(v3())
    const r = await sync.syncNow()
    expect(r).toMatchObject({ ok: false, notConfigured: true })
    expect(r.error).toMatch(/main Settings/)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })
})

// ─── Client against the v3 script ──────────────────────────────────
describe('with the v3 script', () => {
  beforeEach(() => { configure(); resetDevice(); useBackend(v3()) })

  it('rejects a wrong password with a clear message', async () => {
    storage.set(SETTINGS_KEY, JSON.stringify({ appsScriptUrl: URL_, password: 'nope', stateVersion: 5 }))
    expect(await sync.getRemoteMeta()).toMatchObject({ ok: false, unauthorized: true })
    expect(backend.ss.sheets.length).toBe(1)
  })

  it('reports an empty sheet, then backs up and reads the same data back', async () => {
    expect(await sync.getRemoteMeta()).toEqual({ ok: true, exists: false })
    expect((await sync.pullAll()).ok).toBe(false)

    const s = useNutritionStore.getState()
    s.logFood({ date: '2026-12-24', meal: 'dinner', food: food('=SUM(A1) Crème 🍮'), grams: 150 })
    s.logFood({ date: '2026-12-24', meal: 'breakfast', food: food('Oats'), grams: 80 })
    s.logFood({ date: '2026-12-23', meal: 'lunch', food: food('Rice'), grams: 200 })
    s.logWeight({ date: '2026-12-24', lb: 165.44 })
    s.logWeight({ date: '2026-12-20', lb: 164 })
    s.setPrefs({ syncEnabled: true })
    expect(sync.getDirtyAt()).toBeTruthy()

    const pushed = await sync.pushAll()
    expect(pushed).toMatchObject({ ok: true, direction: 'push', logs: { ok: true, foodRows: 3, weightRows: 2 } })
    expect(sync.getDirtyAt()).toBeNull()
    expect(useNutritionStore.getState().prefs.lastSyncAt).toBe(pushed.ts)

    // New tabs go at the END; the workout tab is still first and untouched.
    expect(backend.ss.sheets.map((x) => x.name)).toEqual(['Sheet1', 'Nutrition_Data', 'Food_Log', 'Weight_Log'])
    expect(backend.workout.grid).toEqual([WORKOUT_HEADERS])

    const foodLog = backend.ss.getSheetByName('Food_Log').grid
    expect(foodLog[0]).toEqual(['date', 'meal', 'name', 'brand', 'grams', 'kcal', 'protein', 'carbs', 'fat', 'cost'])
    expect(foodLog.slice(1).map((r) => [r[0], r[1], r[2]])).toEqual([
      ['2026-12-23', 'lunch', 'Rice'],
      ['2026-12-24', 'breakfast', 'Oats'],
      ['2026-12-24', 'dinner', "'=SUM(A1) Crème 🍮"], // formula-looking text is neutralised
    ])
    expect(foodLog[3].slice(4, 9)).toEqual([150, 300, 15, 30, 7.5])
    expect(backend.ss.getSheetByName('Weight_Log').grid).toEqual([['date', 'lb'], ['2026-12-20', 164], ['2026-12-24', 165.4]])

    const meta = await sync.getRemoteMeta()
    expect(meta).toMatchObject({ ok: true, exists: true, ts: pushed.ts, deviceId: 'device-A', size: pushed.size })
    expect(meta.chunks).toBeUndefined()

    // Wipe the device, restore, compare.
    const before = sync.buildSnapshot(useNutritionStore.getState().exportData())
    resetDevice()
    const pulled = await sync.pullAll()
    expect(pulled).toMatchObject({ ok: true, direction: 'pull', ts: pushed.ts })
    const after = sync.buildSnapshot(useNutritionStore.getState().exportData())
    delete before.exportedAt; delete after.exportedAt
    expect(after).toEqual(before)
    // Per-device prefs are not carried over, and a restore is not a local change.
    expect(useNutritionStore.getState().prefs.syncEnabled).toBe(false)
    expect(useNutritionStore.getState().prefs.lastSyncAt).toBe(pushed.ts)
    expect(sync.getDirtyAt()).toBeNull()
  })

  it('stores a large snapshot across several cells and keeps the previous one', async () => {
    const s = useNutritionStore.getState()
    for (let i = 0; i < 400; i++) s.logFood({ date: '2026-12-01', meal: 'snack', food: food('Food ' + i), grams: 100 })
    const first = await sync.pushAll()
    expect(first.ok).toBe(true)
    expect(first.chunks).toBeGreaterThan(2)
    const data = backend.ss.getSheetByName('Nutrition_Data')
    expect(data.getLastRow()).toBe(first.chunks + 1)
    expect(data.grid.every((row) => row.every((v) => String(v ?? '').length <= 50000))).toBe(true)

    // A smaller second snapshot leaves no stale chunks behind.
    useNutritionStore.setState({ diary: [] })
    s.logWeight({ date: '2026-12-02', lb: 170 })
    const second = await sync.pushAll()
    expect(second.ok).toBe(true)
    expect(second.chunks).toBeLessThan(first.chunks)
    expect(data.grid.filter((row) => row[0]).length).toBe(second.chunks + 1)
    expect(data.grid.filter((row) => row[3]).length).toBe(first.chunks + 1) // previous, in D-E

    const prev = JSON.parse(backend.post({ secret: PASSWORD, action: 'nutrition-pull', previous: true }).text)
    expect(prev).toMatchObject({ ok: true, ts: first.ts })
    expect(JSON.parse(sync.joinChunks(prev.chunks)).diary.length).toBe(400)

    resetDevice()
    expect((await sync.pullAll()).ok).toBe(true)
    expect(useNutritionStore.getState().diary).toEqual([])
    expect(useNutritionStore.getState().weights).toEqual([{ date: '2026-12-02', lb: 170 }])
  })

  it('syncNow: push, none, pull, then conflict with both resolutions', async () => {
    const s = useNutritionStore.getState()
    s.logWeight({ date: '2026-12-01', lb: 160 })
    expect(await sync.syncNow()).toMatchObject({ ok: true, direction: 'push' })
    expect(await sync.syncNow()).toMatchObject({ ok: true, direction: 'none' })

    // Preference-only and navigation changes are not data changes.
    s.setPrefs({ syncEnabled: true })
    s.setTab('recipes')
    expect(sync.getDirtyAt()).toBeNull()

    // Another device backs up.
    const other = (lb, ts, extra = {}) => {
      const json = JSON.stringify({ version: 1, weights: [{ date: '2026-12-05', lb }], diary: [] })
      return JSON.parse(backend.post({
        secret: PASSWORD, action: 'nutrition-push', ts, deviceId: 'device-B', size: json.length, chunks: [json], ...extra,
      }).text)
    }
    const a = useNutritionStore.getState().prefs.lastSyncAt
    expect(other(150, 'B-1', { expectTs: a }).ok).toBe(true)

    // Only the sheet changed: pull.
    expect(await sync.syncNow()).toMatchObject({ ok: true, direction: 'pull', ts: 'B-1' })
    expect(useNutritionStore.getState().weights).toEqual([{ date: '2026-12-05', lb: 150 }])

    // Both change.
    expect(other(151, 'B-2', { expectTs: 'B-1' }).ok).toBe(true)
    useNutritionStore.getState().logWeight({ date: '2026-12-06', lb: 161 })
    const conflict = await sync.syncNow()
    expect(conflict).toMatchObject({ ok: false, conflict: true, remote: { ts: 'B-2', deviceId: 'device-B' }, local: { deviceId: 'device-A' } })
    expect(sync.getSyncState().conflict).toBeTruthy()
    // Nothing was overwritten on either side.
    expect(useNutritionStore.getState().weights.length).toBe(2)
    expect(JSON.parse(backend.post({ secret: PASSWORD, action: 'nutrition-meta' }).text).ts).toBe('B-2')

    // A plain backup is refused by the script too.
    expect(await sync.pushAll()).toMatchObject({ ok: false, conflict: true, remote: { ts: 'B-2' } })

    // Keep this device.
    const kept = await sync.resolveConflict('local')
    expect(kept).toMatchObject({ ok: true, direction: 'push' })
    expect(sync.getSyncState().conflict).toBeNull()
    expect(JSON.parse(backend.post({ secret: PASSWORD, action: 'nutrition-meta' }).text).deviceId).toBe('device-A')

    // Conflict again, this time use the sheet.
    expect(other(152, 'B-3', { force: true }).ok).toBe(true)
    useNutritionStore.getState().logWeight({ date: '2026-12-07', lb: 162 })
    expect((await sync.syncNow()).conflict).toBe(true)
    expect(await sync.resolveConflict('remote')).toMatchObject({ ok: true, direction: 'pull', ts: 'B-3' })
    expect(useNutritionStore.getState().weights).toEqual([{ date: '2026-12-05', lb: 152 }])
    expect(sync.getDirtyAt()).toBeNull()
  })

  it('a stale device is refused by the script unless it forces', async () => {
    const json = '{"version":1,"diary":[]}'
    const push = (deviceId, extra) => JSON.parse(backend.post({
      secret: PASSWORD, action: 'nutrition-push', ts: 'ts-' + deviceId + Math.random(), deviceId, size: json.length, chunks: [json], ...extra,
    }).text)
    const first = push('A', { expectTs: '' })
    expect(first.ok).toBe(true)
    expect(push('B', { expectTs: '' })).toMatchObject({ ok: false, conflict: true, remote: { ts: first.ts } })
    expect(push('B', { expectTs: first.ts }).ok).toBe(true)
    expect(push('A', { expectTs: first.ts }).conflict).toBe(true)
    expect(push('A', { force: true }).ok).toBe(true)
  })

  it('rejects malformed pushes and unknown actions without creating tabs', async () => {
    const post = (b) => JSON.parse(backend.post({ secret: PASSWORD, ...b }).text)
    expect(post({ action: 'nutrition-push' }).ok).toBe(false)
    expect(post({ action: 'nutrition-push', chunks: ['{'], size: 1 }).ok).toBe(false)
    expect(post({ action: 'nutrition-push', chunks: ['{}'], size: 99 }).ok).toBe(false)
    expect(post({ action: 'nutrition-push', chunks: ['x'.repeat(49001)] }).ok).toBe(false)
    expect(post({ action: 'nutrition-nope' })).toEqual({ ok: false, error: 'unknown action: nutrition-nope' })
    expect(post({ action: 'nope' })).toEqual({ ok: false, error: 'unknown action: nope' })
    expect(backend.ss.sheets.length).toBe(1)
  })

  it('never throws when the network fails', async () => {
    globalThis.fetch = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    for (const fn of [sync.getRemoteMeta, sync.pushAll, sync.pullAll, sync.syncNow]) {
      expect(await fn()).toMatchObject({ ok: false, network: true })
    }
    expect(sync.startAutoSync()).toBe(true)
    expect(sync.startAutoSync()).toBe(true)
  })
})

// ─── v3 must treat the workout app exactly like v2 ─────────────────
describe('v3 keeps v2 workout behaviour', () => {
  const row = (o) => ({ date: '2026-12-01', workout_type: 'Upper A', exercise: 'Bench', set_num: 1, weight_kg: 60, reps: 8, rpe: 8, notes: '', ...o })
  const requests = [
    ['post', { secret: 'wrong', date: '2026-12-01', exercise: 'Bench' }],
    ['post', { secret: PASSWORD, ...row({}) }],
    ['post', { password: PASSWORD, ...row({ set_num: 2 }) }],
    ['post', { secret: PASSWORD, ...row({}) }], // duplicate
    ['post', { secret: PASSWORD, action: 'append', rows: [row({ exercise: 'Row' }), row({ exercise: 'Row', set_num: 2 })] }],
    ['post', { secret: PASSWORD, action: 'upsert', upsertKey: 'date|workout_type|exercise|set_num', rows: [row({ reps: 10 }), row({ exercise: 'Curl' })] }],
    ['post', { secret: PASSWORD, action: 'upsert', row: row({ exercise: 'Curl', weight_kg: 14 }) }],
    ['get', { callback: 'cb1' }],
    ['get', {}],
    ['get', { callback: 'cb2', since: '2026-12-01', workout_type: 'Upper A' }],
    ['post', { secret: PASSWORD, action: 'clean-duplicates' }],
    ['get', { callback: 'cb3' }],
    ['post', { secret: PASSWORD, action: 'nope' }],
    ['post', { secret: PASSWORD }],
    ['post', 'not json'],
  ]

  const play = (b, mid) => {
    vi.useFakeTimers()
    try {
      return requests.map(([kind, arg], i) => {
        vi.setSystemTime(new Date(Date.UTC(2026, 11, 1, 10, 0, i)))
        if (mid && i === 4) mid(b)
        const r = b[kind](arg)
        return { text: r.text, mime: r.mime }
      })
    } finally {
      vi.useRealTimers()
    }
  }

  it('gives identical replies and an identical workout sheet', () => {
    const a = v2(); const b = v3()
    expect(play(b)).toEqual(play(a))
    expect(b.workout.grid).toEqual(a.workout.grid)
    expect(b.workout.grid.length).toBeGreaterThan(3)
    expect(b.ss.sheets.length).toBe(1)
  })

  it('still does so with nutrition tabs present, even if one is dragged to the front', () => {
    const a = v2(); const b = v3()
    const json = JSON.stringify({ version: 1, diary: [{ date: '2026-12-01', meal: 'lunch', name: 'Rice', nutrients: { kcal: 1 } }], weights: [] })
    const replies = play(b, (x) => {
      const r = JSON.parse(x.post({ secret: PASSWORD, action: 'nutrition-push', ts: 't', deviceId: 'd', size: json.length, chunks: [json] }).text)
      expect(r.ok).toBe(true)
      expect(x.ss.sheets[0].name).toBe('Sheet1')
      x.ss.sheets.unshift(x.ss.sheets.pop()) // owner drags Weight_Log to the front
      expect(x.ss.sheets[0].name).toBe('Weight_Log')
    })
    expect(replies).toEqual(play(a))
    expect(b.workout.grid).toEqual(a.workout.grid)
  })
})

// ─── Auto sync ─────────────────────────────────────────────────────
describe('startAutoSync', () => {
  it('pushes about 30 seconds after the last change, only while enabled', async () => {
    configure(); resetDevice(); useBackend(v3())
    sync.startAutoSync()
    vi.useFakeTimers()
    try {
      const s = useNutritionStore.getState()
      s.logWeight({ date: '2026-12-01', lb: 160 })
      await vi.advanceTimersByTimeAsync(31000)
      expect(globalThis.fetch).not.toHaveBeenCalled() // sync is off

      s.setPrefs({ syncEnabled: true })
      s.logWeight({ date: '2026-12-02', lb: 161 })
      await vi.advanceTimersByTimeAsync(20000)
      s.logWeight({ date: '2026-12-03', lb: 162 }) // restarts the wait
      await vi.advanceTimersByTimeAsync(20000)
      expect(globalThis.fetch).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(11000)
      expect(globalThis.fetch).toHaveBeenCalledTimes(1)
      expect(sync.getDirtyAt()).toBeNull()
      expect(backend.ss.getSheetByName('Weight_Log').grid.length).toBe(4)

      await vi.advanceTimersByTimeAsync(120000)
      expect(globalThis.fetch).toHaveBeenCalledTimes(1) // nothing new to send
    } finally {
      vi.useRealTimers()
    }
  })
})

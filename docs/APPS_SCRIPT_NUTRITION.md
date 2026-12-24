# Apps Script v3: workouts + nutrition backup

**Version: v3 (v2 plus nutrition sync).** This is a complete replacement
`Code.gs`. It keeps everything v2 does for the workout app (see
`APPS_SCRIPT_DEPLOY.md`) and adds an optional backup of the Food tab.

> **Status: not yet run against a real Google deployment.** The script was
> written and tested against a local stand-in for the Sheets API (see
> `src/lib/nutrition/sync.test.js`), which proves the logic and that the v2
> workout behaviour is unchanged, but not that every Google API call behaves as
> assumed. After you deploy, do the 2-minute check at the bottom of this page.

The app works fully without this. Until you paste the script, the Food tab
keeps everything on the device and the sync card says the script needs the
nutrition upgrade.

## What you get

- Everything v2 has, unchanged: JSONP reads, legacy single-row POST,
  `append`, `upsert`, `clean-duplicates`, the document lock.
- `action: "nutrition-push"`: saves a full snapshot of your nutrition data.
- `action: "nutrition-pull"`: returns the latest snapshot.
- `action: "nutrition-meta"`: returns only when it was saved, by which device,
  and how big it is.
- Three new tabs, created the first time you back up, always added at the
  **end** of the tab order:
  - `Nutrition_Data`: the raw snapshot, split across rows (a cell holds at
    most 50,000 characters). Columns A-B are the latest snapshot, D-E the one
    before it. Do not edit this tab by hand.
  - `Food_Log`: date, meal, name, brand, grams, kcal, protein, carbs, fat,
    cost. For you to read, filter and chart.
  - `Weight_Log`: date, lb.

  `Food_Log` and `Weight_Log` are rewritten from the snapshot on every backup.
  Edits you make in them are overwritten and never come back to the app.

## Keep the workout tab first

The workout app reads "the active sheet", which in a web app means the first
tab. v3 protects this in two ways: nutrition tabs are always created at the
end, and the script skips any nutrition tab when it looks for the workout
sheet. Still, do not drag another tab in front of your workout tab. If you
keep other tabs in this spreadsheet, set `WORKOUT_SHEET_NAME` at the top of the
script to the exact name of the workout tab and the order stops mattering.

## Deploy steps

1. Open https://script.google.com and open your train-app project.
2. Copy your current `SHEET_PASSWORD` value somewhere safe.
3. Replace the entire `Code.gs` contents with the code below.
4. Set `SHEET_PASSWORD` back to your password (the same one in the app's
   Settings screen).
5. Optional: set `WORKOUT_SHEET_NAME` to the name of your workout tab.
6. **Deploy → Manage deployments → pencil → New version → Deploy.**
7. The URL stays the same. Nothing changes in the app's main Settings.
8. In the app: Food tab → nutrition settings → Google Sheets backup. The status
   should read "Ready". Tap **Back up to sheet**, then turn on
   **Sync automatically** if you want it.

If Google asks you to authorise again, accept: the script still only touches
this one spreadsheet.

## How sync decides what to do

- Only this device changed since the last sync: it backs up to the sheet.
- Only the sheet changed (another device backed up): it replaces this
  device's data with the sheet's.
- Both changed: nothing is overwritten. The app asks you to pick
  **Keep this device** or **Use the sheet**. Sync is whole-snapshot, not a
  merge, so the side you do not pick is lost (the previous sheet snapshot
  stays in columns D-E of `Nutrition_Data` until the next backup).
- The script double-checks on its side: a backup is refused if another device
  saved a newer snapshot in the meantime.

## What is not synced

- **Photos.** Recipe photos and inbox screenshots live in the browser's
  IndexedDB on each device and are not uploaded. After a restore on another
  device those items show without their picture.
- The "sync automatically" switch and last-sync time are per device.
- Workout data is untouched by any of this; it syncs the way it always did.

## Privacy

Your nutrition data goes to one place only: your own Google Sheet, through
your own Apps Script deployment, protected by your password. Nothing is sent
to the app's author or any other server. The password and the pull request
travel in the POST body, never in a URL. Anyone you share the spreadsheet with
can read the three tabs. If you saved a USDA API key in the food settings it
is part of the snapshot, so it is stored in `Nutrition_Data` too.

## Code.gs

```javascript
// ─── Config ──────────────────────────────────────────────────────
const SHEET_PASSWORD = 'CHANGE_ME_BEFORE_DEPLOY'; // set to match the password you typed into the app's Settings screen

// Optional. Exact name of the workout tab, e.g. 'Sheet1'. Leave '' to keep the
// v2 behaviour (the active sheet, which in a web app is the FIRST tab).
const WORKOUT_SHEET_NAME = '';

// Nutrition tabs. They are created on demand and ALWAYS at the END of the tab
// order, because the workout app reads the first tab. Never move one of these
// in front of the workout tab.
const NUTRITION_DATA_SHEET = 'Nutrition_Data';
const FOOD_LOG_SHEET = 'Food_Log';
const WEIGHT_LOG_SHEET = 'Weight_Log';
const NUTRITION_TABS = [NUTRITION_DATA_SHEET, FOOD_LOG_SHEET, WEIGHT_LOG_SHEET];

// A Sheets cell holds at most 50,000 characters. Every stored cell is
// 'J:' + chunk; the prefix stops Sheets from reading a chunk as a number,
// a date or a formula.
const NUTRITION_CELL_PREFIX = 'J:';
const NUTRITION_MAX_CHUNK = 49000;

// ─── Which tab holds the workouts ────────────────────────────────
// v2 used getActiveSheet() directly. This returns the same sheet unless that
// sheet is one of the nutrition tabs (someone dragged it to the front), in
// which case it falls back to the first tab that is not a nutrition tab.
function _workoutSheet(ss) {
  if (WORKOUT_SHEET_NAME) {
    const named = ss.getSheetByName(WORKOUT_SHEET_NAME);
    if (named) return named;
  }
  const active = ss.getActiveSheet();
  if (active && NUTRITION_TABS.indexOf(active.getName()) < 0) return active;
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (NUTRITION_TABS.indexOf(sheets[i].getName()) < 0) return sheets[i];
  }
  return active;
}

// ─── READ (JSONP-compatible) ─────────────────────────────────────
function doGet(e) {
  const callback = (e && e.parameter && e.parameter.callback || '').trim();
  try {
    const sheet = _workoutSheet(SpreadsheetApp.getActiveSpreadsheet());
    const values = sheet.getDataRange().getValues();
    if (!values.length) return _respond({ ok: true, rows: [] }, callback);

    const headers = values[0];
    const rows = values.slice(1).map(row => {
      const o = {};
      headers.forEach((h, i) => o[h] = row[i]);
      return o;
    });

    // Optional server-side filtering
    let filtered = rows;
    const since = e && e.parameter && e.parameter.since;
    if (since) {
      const t = new Date(since).getTime();
      filtered = filtered.filter(r => r.date && new Date(r.date).getTime() >= t);
    }
    const wt = e && e.parameter && e.parameter.workout_type;
    if (wt) filtered = filtered.filter(r => String(r.workout_type) === wt);

    return _respond(filtered, callback);
  } catch (err) {
    return _respond({ ok: false, error: String(err) }, callback);
  }
}

// ─── WRITE / UPSERT / CLEAN / NUTRITION ──────────────────────────
function doPost(e) {
  // Serialize writes — without this, two concurrent doPost calls (double-tap,
  // retry-during-original, two devices) both read the same sheet baseline and
  // both append, defeating the upsert. Reads (doGet) don't need locking.
  const lock = LockService.getDocumentLock();
  try {
    lock.waitLock(30000); // 30s — fail loudly rather than silently racing
  } catch (err) {
    return _json({ ok: false, error: 'Could not acquire lock — try again' });
  }
  try {
    try {
      const body = JSON.parse(e.postData.contents || '{}');

      // Accept both "secret" (legacy) and "password" field names
      const pw = body.secret || body.password;
      if (pw !== SHEET_PASSWORD) {
        return ContentService.createTextOutput('unauthorized');
      }

      const ss = SpreadsheetApp.getActiveSpreadsheet();

      // ── Nutrition actions (v3). Handled before the workout sheet is read,
      //    and they never touch the workout tab. ──
      if (typeof body.action === 'string' && body.action.indexOf('nutrition-') === 0) {
        return _nutrition(ss, body);
      }

      const sheet = _workoutSheet(ss);
      const values = sheet.getDataRange().getValues();
      const headers = values[0];

      // Helper: build an array in header order
      const toArray = (r) => headers.map(h => {
        if (h === 'timestamp') return new Date().toISOString();
        return r[h] != null ? r[h] : '';
      });

      // ── Legacy single-row append (no action field) ──
      if (!body.action && (body.date || body.exercise)) {
        sheet.appendRow([
          body.date || '',
          body.workout_type || '',
          body.exercise || '',
          body.set_num || '',
          body.weight_kg || '',
          body.reps || '',
          body.rpe || '',
          body.notes || '',
          new Date().toISOString(),
        ]);
        return ContentService.createTextOutput('OK');
      }

      const action = body.action || 'append';

      // ── Append batch ──
      if (action === 'append') {
        const rows = body.rows || (body.row ? [body.row] : []);
        rows.forEach(r => sheet.appendRow(toArray(r)));
        return _json({ ok: true, appended: rows.length });
      }

      // ── Upsert: update if key matches, append otherwise ──
      if (action === 'upsert') {
        const rows = body.rows || (body.row ? [body.row] : []);
        const keyFields = (body.upsertKey || 'date|workout_type|exercise|set_num').split('|');

        // In-memory snapshot of existing rows for fast key matching.
        const existing = values.slice(1).map(row => {
          const o = {}; headers.forEach((h, i) => o[h] = row[i]); return o;
        });
        const keyOf = o => keyFields.map(f => String(o[f] != null ? o[f] : '')).join('');

        let updated = 0, appended = 0;
        rows.forEach(r => {
          const idx = existing.findIndex(x => keyOf(x) === keyOf(r));
          if (idx >= 0) {
            // Preserve original timestamp — re-saving must not overwrite when
            // the row was first logged. Only update fields the client provided.
            const rowNum = idx + 2; // +1 header, +1 1-indexed
            headers.forEach((h, i) => {
              if (h === 'timestamp') return;
              if (r[h] !== undefined) {
                sheet.getRange(rowNum, i + 1).setValue(r[h]);
                existing[idx][h] = r[h];
              }
            });
            updated++;
          } else {
            const arr = toArray(r);
            sheet.appendRow(arr);
            // Keep `existing` in sync so later rows in same batch dedupe correctly
            const newRow = {};
            headers.forEach((h, i) => newRow[h] = arr[i]);
            existing.push(newRow);
            appended++;
          }
        });
        return _json({ ok: true, updated, appended });
      }

      // ── Clean duplicates: collapse rows by key, keep newest timestamp ──
      if (action === 'clean-duplicates') {
        const keyFields = (body.dedupeKey || 'date|workout_type|exercise|set_num').split('|');
        const tsIdx = headers.indexOf('timestamp');
        const dataRows = values.slice(1);

        const map = new Map();   // key -> { rowNum, ts }
        const toDelete = [];     // sheet row numbers (1-indexed)

        dataRows.forEach((row, i) => {
          const rowNum = i + 2;
          const o = {}; headers.forEach((h, j) => o[h] = row[j]);
          // Skip rows missing any key field — preserve them
          if (keyFields.some(f => o[f] === '' || o[f] == null)) return;
          const k = keyFields.map(f => String(o[f])).join('');
          const ts = tsIdx >= 0 ? (new Date(row[tsIdx]).getTime() || 0) : 0;
          const prev = map.get(k);
          if (!prev) {
            map.set(k, { rowNum, ts });
          } else if (ts > prev.ts) {
            // Newer wins — delete the previous, track this one
            toDelete.push(prev.rowNum);
            map.set(k, { rowNum, ts });
          } else {
            toDelete.push(rowNum);
          }
        });

        // Delete in descending order so row numbers don't shift mid-loop
        toDelete.sort((a, b) => b - a).forEach(n => sheet.deleteRow(n));
        return _json({ ok: true, deleted: toDelete.length, kept: map.size });
      }

      return _json({ ok: false, error: 'unknown action: ' + action });
    } catch (err) {
      return _json({ ok: false, error: String(err) });
    }
  } finally {
    lock.releaseLock();
  }
}

// ─── Nutrition (v3) ──────────────────────────────────────────────
// Runs inside doPost: already authenticated and inside the document lock.
function _nutrition(ss, body) {
  const action = body.action;
  if (action === 'nutrition-meta') return _nutritionMeta(ss);
  if (action === 'nutrition-pull') return _nutritionPull(ss, body);
  if (action === 'nutrition-push') return _nutritionPush(ss, body);
  return _json({ ok: false, error: 'unknown action: ' + action });
}

// Find a nutrition tab; with `create`, add it as the LAST tab when missing.
// insertSheet(name, index) with index = number of sheets appends at the end,
// so the workout tab stays first.
function _nutritionSheet(ss, name, create) {
  let sheet = ss.getSheetByName(name);
  let created = false;
  if (!sheet && create) {
    sheet = ss.insertSheet(name, ss.getNumSheets());
    created = true;
  }
  return { sheet: sheet, created: created };
}

// Grow the grid when needed so getRange never points outside it.
function _ensureSize(sheet, rows, cols) {
  const maxRows = sheet.getMaxRows();
  if (maxRows < rows) sheet.insertRowsAfter(maxRows, rows - maxRows);
  const maxCols = sheet.getMaxColumns();
  if (maxCols < cols) sheet.insertColumnsAfter(maxCols, cols - maxCols);
}

// Snapshot layout in Nutrition_Data, starting at column `col`
// (1 = latest, 4 = previous):
//   row 1      | 'meta'    | 'J:' + JSON { v, ts, deviceId, size, chunkCount, savedAt }
//   row 2..n+1 | 'chunk i' | 'J:' + piece i of the snapshot JSON
function _readNutritionMeta(sheet, col) {
  if (!sheet || sheet.getLastRow() < 1) return null;
  if (sheet.getMaxColumns() < col + 1) return null;
  const cell = String(sheet.getRange(1, col + 1).getValue() || '');
  if (cell.indexOf(NUTRITION_CELL_PREFIX) !== 0) return null;
  try {
    const meta = JSON.parse(cell.slice(NUTRITION_CELL_PREFIX.length));
    if (!meta || typeof meta !== 'object' || !meta.ts) return null;
    return meta;
  } catch (err) {
    return null;
  }
}

function _publicMeta(meta) {
  return {
    exists: true,
    ts: String(meta.ts),
    deviceId: String(meta.deviceId || ''),
    size: Number(meta.size) || 0,
    chunkCount: Number(meta.chunkCount) || 0,
    savedAt: String(meta.savedAt || ''),
  };
}

function _nutritionMeta(ss) {
  const found = _nutritionSheet(ss, NUTRITION_DATA_SHEET, false);
  const meta = _readNutritionMeta(found.sheet, 1);
  if (!meta) return _json({ ok: true, exists: false });
  const out = _publicMeta(meta);
  out.ok = true;
  return _json(out);
}

function _nutritionPull(ss, body) {
  const found = _nutritionSheet(ss, NUTRITION_DATA_SHEET, false);
  const col = body.previous ? 4 : 1;
  const meta = _readNutritionMeta(found.sheet, col);
  if (!meta) return _json({ ok: true, exists: false });

  const sheet = found.sheet;
  const n = Number(meta.chunkCount) || 0;
  if (n < 1 || sheet.getLastRow() < n + 1) {
    return _json({ ok: false, error: 'nutrition snapshot is incomplete' });
  }
  const cells = sheet.getRange(2, col + 1, n, 1).getValues();
  const chunks = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const cell = String(cells[i][0]);
    if (cell.indexOf(NUTRITION_CELL_PREFIX) !== 0) {
      return _json({ ok: false, error: 'nutrition snapshot is incomplete' });
    }
    const piece = cell.slice(NUTRITION_CELL_PREFIX.length);
    total += piece.length;
    chunks.push(piece);
  }
  if (total !== Number(meta.size)) {
    return _json({ ok: false, error: 'nutrition snapshot is incomplete' });
  }
  const out = _publicMeta(meta);
  out.ok = true;
  out.chunks = chunks;
  return _json(out);
}

function _nutritionPush(ss, body) {
  const chunks = body.chunks;
  if (!Array.isArray(chunks) || !chunks.length) {
    return _json({ ok: false, error: 'nutrition-push: no data' });
  }
  for (let i = 0; i < chunks.length; i++) {
    if (typeof chunks[i] !== 'string' || chunks[i].length > NUTRITION_MAX_CHUNK) {
      return _json({ ok: false, error: 'nutrition-push: bad chunk ' + (i + 1) });
    }
  }
  const json = chunks.join('');
  if (body.size != null && Number(body.size) !== json.length) {
    return _json({ ok: false, error: 'nutrition-push: size mismatch' });
  }
  let snapshot;
  try {
    snapshot = JSON.parse(json);
  } catch (err) {
    return _json({ ok: false, error: 'nutrition-push: data is not valid JSON' });
  }
  if (!snapshot || typeof snapshot !== 'object') {
    return _json({ ok: false, error: 'nutrition-push: data is not valid JSON' });
  }

  const found = _nutritionSheet(ss, NUTRITION_DATA_SHEET, true);
  const sheet = found.sheet;
  if (found.created) {
    _ensureSize(sheet, 1, 5);
    // Plain text, so Sheets never reinterprets what is stored here.
    sheet.getRange(1, 1, sheet.getMaxRows(), 5).setNumberFormat('@');
  }

  const deviceId = String(body.deviceId || '');
  const current = _readNutritionMeta(sheet, 1);

  // Refuse to overwrite a snapshot another device saved after this client
  // last synced. The client sends expectTs (the snapshot it last saw, '' for
  // none) or force: true once the owner has chosen to keep this device.
  if (current && !body.force && body.expectTs != null &&
      String(current.ts) !== String(body.expectTs) &&
      String(current.deviceId || '') !== deviceId) {
    return _json({
      ok: false,
      conflict: true,
      error: 'conflict: the sheet has a newer snapshot from another device',
      remote: _publicMeta(current),
    });
  }

  const meta = {
    v: 1,
    ts: String(body.ts || new Date().toISOString()),
    deviceId: deviceId,
    size: json.length,
    chunkCount: chunks.length,
    savedAt: new Date().toISOString(),
  };
  const rows = [['meta', NUTRITION_CELL_PREFIX + JSON.stringify(meta)]];
  for (let i = 0; i < chunks.length; i++) {
    rows.push(['chunk ' + (i + 1), NUTRITION_CELL_PREFIX + chunks[i]]);
  }

  // Keep the snapshot being replaced in columns D-E, then write the new one.
  let prev = null;
  if (current) {
    const prevRows = Math.min(sheet.getLastRow(), (Number(current.chunkCount) || 0) + 1);
    if (prevRows >= 1) prev = sheet.getRange(1, 1, prevRows, 2).getValues();
  }
  _ensureSize(sheet, Math.max(rows.length, prev ? prev.length : 1), 5);
  const maxRows = sheet.getMaxRows();
  if (prev) {
    sheet.getRange(1, 4, maxRows, 2).clearContent();
    sheet.getRange(1, 4, prev.length, 2).setValues(prev);
  }
  sheet.getRange(1, 1, maxRows, 2).clearContent();
  sheet.getRange(1, 1, rows.length, 2).setValues(rows);

  // Human-readable tabs. A failure here must not fail the backup itself.
  let logs;
  try {
    logs = {
      ok: true,
      foodRows: _writeFoodLog(ss, snapshot),
      weightRows: _writeWeightLog(ss, snapshot),
    };
  } catch (err) {
    logs = { ok: false, error: String(err) };
  }

  SpreadsheetApp.flush();
  const out = _publicMeta(meta);
  out.ok = true;
  out.logs = logs;
  return _json(out);
}

// Text that starts like a formula is stored as plain text instead.
function _safeText(v) {
  const s = v == null ? '' : String(v);
  return /^[=+\-@']/.test(s) ? "'" + s : s;
}

function _num(v, places) {
  const n = Number(v);
  if (!isFinite(n)) return '';
  const f = Math.pow(10, places);
  return Math.round(n * f) / f;
}

function _writeLogTab(ss, name, headers, rows, textCols) {
  const found = _nutritionSheet(ss, name, true);
  const sheet = found.sheet;
  const all = [headers].concat(rows);
  _ensureSize(sheet, all.length, headers.length);
  if (found.created) {
    sheet.setFrozenRows(1);
    for (let i = 0; i < textCols.length; i++) {
      sheet.getRange(1, textCols[i], sheet.getMaxRows(), 1).setNumberFormat('@');
    }
  }
  sheet.clearContents();
  sheet.getRange(1, 1, all.length, headers.length).setValues(all);
  return rows.length;
}

function _writeFoodLog(ss, snapshot) {
  const mealOrder = { breakfast: 0, lunch: 1, snack: 2, dinner: 3 };
  const diary = Array.isArray(snapshot.diary) ? snapshot.diary.slice() : [];
  const rank = e => (mealOrder[e && e.meal] != null ? mealOrder[e.meal] : 9);
  diary.sort((a, b) => {
    const da = String(a && a.date || ''), db = String(b && b.date || '');
    if (da !== db) return da < db ? -1 : 1;
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    const ca = String(a && a.createdAt || ''), cb = String(b && b.createdAt || '');
    return ca < cb ? -1 : ca > cb ? 1 : 0;
  });
  const rows = diary.filter(e => e && typeof e === 'object').map(e => {
    const n = e.nutrients || {};
    return [
      _safeText(e.date),
      _safeText(e.meal),
      _safeText(e.name),
      _safeText(e.brand),
      _num(e.grams, 1),
      _num(n.kcal, 0),
      _num(n.protein, 1),
      _num(n.carbs, 1),
      _num(n.fat, 1),
      _num(e.cost, 2),
    ];
  });
  return _writeLogTab(
    ss, FOOD_LOG_SHEET,
    ['date', 'meal', 'name', 'brand', 'grams', 'kcal', 'protein', 'carbs', 'fat', 'cost'],
    rows, [2, 3, 4]
  );
}

function _writeWeightLog(ss, snapshot) {
  const weights = Array.isArray(snapshot.weights) ? snapshot.weights.slice() : [];
  const rows = weights
    .filter(w => w && typeof w === 'object')
    .sort((a, b) => (String(a.date) < String(b.date) ? -1 : String(a.date) > String(b.date) ? 1 : 0))
    .map(w => [_safeText(w.date), _num(w.lb, 1)]);
  return _writeLogTab(ss, WEIGHT_LOG_SHEET, ['date', 'lb'], rows, []);
}

// ─── Helpers ─────────────────────────────────────────────────────
function _json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function _respond(data, callback) {
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(data) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return _json(data);
}
```

## Request and response shapes

All requests are `POST` with a `text/plain` JSON body that includes `secret`.

| Action | Extra fields | Success response |
|---|---|---|
| `nutrition-meta` | none | `{ ok, exists, ts, deviceId, size, chunkCount, savedAt }` or `{ ok, exists: false }` |
| `nutrition-pull` | `previous?: true` | the meta fields plus `chunks: [string]` |
| `nutrition-push` | `ts`, `deviceId`, `size`, `chunks: [string]`, `expectTs` or `force: true` | the meta fields plus `logs: { ok, foodRows, weightRows }` |

Errors are `{ ok: false, error }`. A refused backup is
`{ ok: false, conflict: true, error, remote: { ...meta } }`. A wrong password
returns the plain text `unauthorized`, same as v2. An action the script does
not know returns `{ ok: false, error: "unknown action: <name>" }`, which is
also what v2 answers to the nutrition actions; that is how the app tells the
script has not been upgraded.

## Check after deploying

1. Log a workout set as usual and confirm it lands in the workout tab.
2. Food tab → nutrition settings → **Back up to sheet**. Three tabs appear at the end:
   `Nutrition_Data`, `Food_Log`, `Weight_Log`. The workout tab is still first.
3. Open `Food_Log` and compare a day with the diary.
4. Reload the workout app and confirm your history still loads.
5. Optional: on a second device, **Restore from sheet** and compare.

If step 4 ever shows food rows instead of workouts, a nutrition tab has ended
up first: drag the workout tab back to the front, or set `WORKOUT_SHEET_NAME`.

## Why this is backward-compatible

- The workout code paths are v2's, line for line. The only changes are that
  the sheet comes from `_workoutSheet()` (same sheet as before unless a
  nutrition tab is in front) and that actions starting with `nutrition-` are
  routed away before the workout sheet is read.
- Nutrition actions write only to the three nutrition tabs.
- Old app versions that never send a `nutrition-` action see no difference.

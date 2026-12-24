import React, { useEffect, useState, useSyncExternalStore } from 'react'
import {
  Cloud, CloudOff, RefreshCw, UploadCloud, DownloadCloud, Loader2,
  CheckCircle2, AlertCircle, AlertTriangle, ChevronDown, ImageOff,
} from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import {
  startAutoSync, syncNow, pushAll, pullAll, getRemoteMeta, resolveConflict,
  getSyncState, subscribeSyncState,
} from '../../../lib/nutrition/sync'

function formatWhen(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function formatSize(chars) {
  const n = Number(chars) || 0
  if (n < 1000) return `${n} characters`
  if (n < 1000000) return `${Math.round(n / 1000)} KB`
  return `${(n / 1000000).toFixed(1)} MB`
}

function statusOf(sync) {
  if (!sync.configured) {
    return { tone: 'muted', Icon: CloudOff, label: 'Not set up' }
  }
  if (sync.script === 'needs-upgrade') {
    return { tone: 'warn', Icon: AlertTriangle, label: 'Script not upgraded' }
  }
  if (sync.script === 'unauthorized') {
    return { tone: 'danger', Icon: AlertCircle, label: 'Password rejected' }
  }
  if (sync.script === 'error') {
    return { tone: 'danger', Icon: AlertCircle, label: 'Cannot reach the sheet' }
  }
  if (sync.script === 'ready') {
    return { tone: 'success', Icon: CheckCircle2, label: 'Ready' }
  }
  return { tone: 'muted', Icon: Cloud, label: 'Checking' }
}

const TONE = {
  muted: 'bg-bg-3 text-txt-secondary',
  warn: 'bg-warn/15 text-warn',
  danger: 'bg-danger/15 text-danger',
  success: 'bg-success/15 text-success',
}

function describe(res, verb) {
  if (!res) return null
  if (res.ok) {
    if (res.direction === 'push') return { ok: true, text: `Backed up to the sheet (${formatSize(res.size)}).` }
    if (res.direction === 'pull') return { ok: true, text: 'This device now matches the sheet.' }
    return { ok: true, text: 'Already up to date.' }
  }
  if (res.conflict) return null // the conflict panel takes over
  return { ok: false, text: res.error || `${verb} failed.` }
}

export default function SyncCard() {
  const sync = useSyncExternalStore(subscribeSyncState, getSyncState, getSyncState)
  const enabled = useNutritionStore((s) => !!s.prefs.syncEnabled)
  const setPrefs = useNutritionStore((s) => s.setPrefs)

  const [message, setMessage] = useState(null)
  const [confirmRestore, setConfirmRestore] = useState(false)
  const [showHelp, setShowHelp] = useState(false)

  // Idempotent: safe on every mount.
  useEffect(() => {
    startAutoSync()
  }, [])

  // Find out whether the upgraded script is deployed.
  useEffect(() => {
    if (sync.configured && sync.script === 'unknown' && !sync.busy) getRemoteMeta()
  }, [sync.configured, sync.script, sync.busy])

  const status = statusOf(sync)
  const usable = sync.configured && sync.script !== 'needs-upgrade' && sync.script !== 'unauthorized'
  const disabled = !usable || sync.busy

  const run = async (fn, verb) => {
    setMessage(null)
    setConfirmRestore(false)
    const res = await fn()
    setMessage(describe(res, verb))
    return res
  }

  const toggle = () => {
    const next = !enabled
    setPrefs({ syncEnabled: next })
    if (next && usable) run(syncNow, 'Sync')
  }

  const btn =
    'min-h-[44px] flex items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold disabled:opacity-40'

  return (
    <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-white">Google Sheets backup</h3>
          <p className="text-xs text-txt-secondary mt-0.5">
            Optional. Copies your food data to your own Google Sheet so it survives a lost phone and can move between devices.
          </p>
        </div>
        <span className={`flex-shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${TONE[status.tone]}`}>
          {sync.busy ? <Loader2 size={13} className="animate-spin" /> : <status.Icon size={13} />}
          {sync.busy ? 'Working' : status.label}
        </span>
      </div>

      {!sync.configured && (
        <p className="text-sm text-txt-secondary bg-bg-2 rounded-xl px-3 py-2.5">
          Add your Apps Script URL and password in the main Settings first. They are the same ones your workouts use.
        </p>
      )}

      {sync.configured && sync.script === 'needs-upgrade' && (
        <p className="text-sm text-warn bg-warn/10 border border-warn/30 rounded-xl px-3 py-2.5">
          Your Apps Script is the workout-only version. Paste the new script from docs/APPS_SCRIPT_NUTRITION.md and redeploy, then tap Check again. Workouts keep syncing as before.
        </p>
      )}

      {sync.configured && sync.script === 'unauthorized' && (
        <p className="text-sm text-danger bg-danger/10 border border-danger/30 rounded-xl px-3 py-2.5">
          The script rejected the password. Check it in the main Settings.
        </p>
      )}

      {sync.configured && (sync.script === 'needs-upgrade' || sync.script === 'unauthorized' || sync.script === 'error') && (
        <button
          type="button"
          onClick={() => run(getRemoteMeta, 'Check').then((r) => r && r.ok && setMessage(null))}
          disabled={sync.busy}
          className={`${btn} w-full bg-bg-2 border border-bg-3 text-white`}
        >
          <RefreshCw size={16} /> Check again
        </button>
      )}

      {usable && (
        <div className="text-xs text-txt-secondary space-y-0.5">
          <div>
            {sync.syncedAt ? `Last synced ${formatWhen(sync.syncedAt)}` : 'Not synced from this device yet'}
          </div>
          {sync.dirtyAt && <div className="text-txt-muted">Changes on this device are waiting to be backed up.</div>}
        </div>
      )}

      {/* Auto sync toggle */}
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={toggle}
        disabled={!sync.configured}
        className="w-full min-h-[44px] flex items-center justify-between gap-3 bg-bg-2 rounded-xl px-3 py-2 text-left disabled:opacity-40"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-white">Sync automatically</span>
          <span className="block text-xs text-txt-secondary">
            Backs up about 30 seconds after a change and when you leave the app.
          </span>
        </span>
        <span className={`flex-shrink-0 w-11 h-6 rounded-full p-0.5 transition-colors ${enabled ? 'bg-accent' : 'bg-bg-4'}`}>
          <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${enabled ? 'translate-x-5' : ''}`} />
        </span>
      </button>

      {/* Conflict */}
      {sync.conflict && (
        <div className="bg-warn/10 border border-warn/30 rounded-xl p-3 space-y-3">
          <div className="flex items-start gap-2 text-warn">
            <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
            <div className="text-sm">
              <div className="font-semibold">This device and the sheet both changed</div>
              <p className="text-txt-secondary mt-1">
                {sync.conflict.remote && sync.conflict.remote.ts
                  ? `Another device backed up ${formatWhen(sync.conflict.remote.ts)}.`
                  : 'The sheet holds a backup from another device.'}{' '}
                Pick one copy to keep. The other is replaced, not merged.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => run(() => resolveConflict('local'), 'Backup')}
              disabled={sync.busy}
              className={`${btn} bg-bg-2 border border-bg-3 text-white`}
            >
              Keep this device
            </button>
            <button
              type="button"
              onClick={() => run(() => resolveConflict('remote'), 'Restore')}
              disabled={sync.busy}
              className={`${btn} bg-bg-2 border border-bg-3 text-white`}
            >
              Use the sheet
            </button>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => run(syncNow, 'Sync')}
          disabled={disabled}
          className={`${btn} w-full bg-accent hover:bg-accent-dark text-white`}
        >
          {sync.busy ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          Sync now
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => run(pushAll, 'Backup')}
            disabled={disabled}
            className={`${btn} bg-bg-2 border border-bg-3 text-white`}
          >
            <UploadCloud size={16} /> Back up to sheet
          </button>
          <button
            type="button"
            onClick={() => { setMessage(null); setConfirmRestore(true) }}
            disabled={disabled}
            className={`${btn} bg-bg-2 border border-bg-3 text-white`}
          >
            <DownloadCloud size={16} /> Restore from sheet
          </button>
        </div>
      </div>

      {confirmRestore && (
        <div className="bg-danger/10 border border-danger/30 rounded-xl p-3 space-y-3">
          <p className="text-sm text-white">
            Replace everything in the Food tab on this device with the backup in the sheet? Anything not backed up is lost.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmRestore(false)}
              className={`${btn} bg-bg-2 border border-bg-3 text-white`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => run(pullAll, 'Restore')}
              disabled={sync.busy}
              className={`${btn} bg-danger text-white`}
            >
              Replace my data
            </button>
          </div>
        </div>
      )}

      {message && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm border ${
            message.ok
              ? 'bg-success/10 border-success/30 text-success'
              : 'bg-danger/10 border-danger/30 text-danger'
          }`}
        >
          {message.ok
            ? <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0" />
            : <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      <p className="flex items-start gap-2 text-xs text-txt-muted">
        <ImageOff size={14} className="mt-0.5 flex-shrink-0" />
        Photos are not synced. Recipe and inbox pictures stay on the device they were added on.
      </p>

      {/* How to turn this on */}
      <div className="border-t border-bg-3 pt-2">
        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          aria-expanded={showHelp}
          className="w-full min-h-[44px] flex items-center justify-between text-sm font-semibold text-txt-secondary"
        >
          How to turn this on
          <ChevronDown size={16} className={`transition-transform ${showHelp ? 'rotate-180' : ''}`} />
        </button>
        {showHelp && (
          <ol className="list-decimal pl-5 pb-1 space-y-1.5 text-xs text-txt-secondary">
            <li>Make sure the Apps Script URL and password are saved in the main Settings.</li>
            <li>
              Open <span className="text-white">docs/APPS_SCRIPT_NUTRITION.md</span> in the project and paste its script over your current Code.gs in Apps Script.
            </li>
            <li>Put your password back in the script, then deploy a new version. The URL does not change.</li>
            <li>Come back here. The status turns to Ready. Tap Back up to sheet.</li>
            <li>Your data goes only to your own Google Sheet, in three new tabs added after the workout tab.</li>
          </ol>
        )}
      </div>
    </section>
  )
}

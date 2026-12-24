import React, { useRef, useState } from 'react'
import {
  Settings2, KeyRound, Eye, EyeOff, Droplets, Users, Download, Upload, Trash2, AlertTriangle,
  CheckCircle2, AlertCircle, Minus, Plus, HardDrive,
} from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { todayISO } from '../../../lib/nutrition/macros'
import { deleteImage } from '../../../lib/nutrition/imageStore'
import SyncCard from './SyncCard'
import {
  MAX_BACKUP_BYTES, DELETE_WORD, validateBackup, emptyData, backupFileContents,
} from './NutritionSettingsBackup'

const STEP_CHOICES = [200, 250, 350, 500]
const STEP_MIN = 50
const STEP_MAX = 2000
const PORTIONS_MIN = 1
const PORTIONS_MAX = 10

function Row({ icon: Icon, title, hint, children }) {
  return (
    <div className="py-4 border-t border-bg-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-center gap-2 text-sm font-medium text-white">
        <Icon size={16} className="text-txt-secondary shrink-0" />
        {title}
      </div>
      {hint && <p className="text-xs text-txt-secondary mt-1">{hint}</p>}
      <div className="mt-3">{children}</div>
    </div>
  )
}

function Status({ status }) {
  if (!status) return null
  const ok = status.type === 'ok'
  const Icon = ok ? CheckCircle2 : AlertCircle
  return (
    <p className={`flex items-start gap-1.5 text-xs mt-3 ${ok ? 'text-success' : 'text-danger'}`} role="status">
      <Icon size={14} className="shrink-0 mt-px" />
      {status.text}
    </p>
  )
}

function FoodSettings() {
  const prefs = useNutritionStore((s) => s.prefs)
  const setPrefs = useNutritionStore((s) => s.setPrefs)

  const [showKey, setShowKey] = useState(false)
  const [stepDraft, setStepDraft] = useState(String(prefs.waterStepMl ?? 250))

  const stepNum = Number(stepDraft)
  const stepOk = /^\d+$/.test(stepDraft.trim()) && stepNum >= STEP_MIN && stepNum <= STEP_MAX

  const changeStep = (raw) => {
    const text = String(raw)
    setStepDraft(text)
    const v = Number(text)
    if (/^\d+$/.test(text.trim()) && v >= STEP_MIN && v <= STEP_MAX) setPrefs({ waterStepMl: v })
  }

  const portions = Number(prefs.sharedPortions) > 0 ? Number(prefs.sharedPortions) : 2.5
  const bumpPortions = (delta) => {
    const next = Math.max(PORTIONS_MIN, Math.min(PORTIONS_MAX, Math.round((portions + delta) * 2) / 2))
    setPrefs({ sharedPortions: next })
  }

  return (
    <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4" aria-label="Food settings">
      <h2 className="flex items-center gap-2 text-base font-semibold text-white mb-4">
        <Settings2 size={18} className="text-accent" />
        Food settings
      </h2>

      <Row
        icon={KeyRound}
        title="USDA API key (optional)"
        hint={
          <>
            A free key from{' '}
            <a href="https://api.data.gov/signup/" target="_blank" rel="noopener noreferrer" className="text-accent underline">
              api.data.gov
            </a>{' '}
            raises the food search limit. It is stored only on this device.
          </>
        }
      >
        <div className="flex gap-2">
          <input
            type={showKey ? 'text' : 'password'}
            value={prefs.usdaApiKey || ''}
            onChange={(e) => setPrefs({ usdaApiKey: e.target.value.trim() })}
            placeholder="Paste your key"
            aria-label="USDA API key"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className="min-w-0 flex-1 h-11 px-3 rounded-xl bg-bg-2 border border-bg-3 text-white text-base outline-none focus:ring-2 focus:ring-accent"
          />
          <button
            type="button"
            onClick={() => setShowKey((v) => !v)}
            aria-label={showKey ? 'Hide key' : 'Show key'}
            className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 text-txt-secondary flex items-center justify-center"
          >
            {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        <p className="text-xs text-txt-muted mt-2">
          {prefs.usdaApiKey ? 'Key saved. Clear the field to go back to the shared demo key.' : 'No key set. Search uses the shared demo key.'}
        </p>
      </Row>

      <Row icon={Droplets} title="Water step" hint="The size of the main quick-add button on the water card.">
        <div className="flex flex-wrap gap-2">
          {STEP_CHOICES.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => changeStep(v)}
              aria-pressed={Number(prefs.waterStepMl) === v}
              className={`h-11 px-3 rounded-xl text-sm ${
                Number(prefs.waterStepMl) === v ? 'bg-accent text-white font-semibold' : 'bg-bg-2 border border-bg-3 text-txt-secondary'
              }`}
            >
              {v} ml
            </button>
          ))}
          <div className="flex items-center gap-2">
            <input
              inputMode="numeric"
              value={stepDraft}
              onChange={(e) => changeStep(e.target.value)}
              onBlur={() => !stepOk && setStepDraft(String(prefs.waterStepMl ?? 250))}
              aria-label="Custom water step in ml"
              className={`w-20 h-11 px-3 rounded-xl bg-bg-2 border text-white text-base tabular-nums outline-none focus:ring-2 focus:ring-accent ${
                stepOk ? 'border-bg-3' : 'border-danger'
              }`}
            />
            <span className="text-sm text-txt-secondary">ml</span>
          </div>
        </div>
        {!stepOk && (
          <p className="text-xs text-danger mt-2">Use a whole number from {STEP_MIN} to {STEP_MAX} ml.</p>
        )}
      </Row>

      <Row
        icon={Users}
        title="Portions when cooking for two"
        hint="Used as the default when you mark a planned meal as shared."
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => bumpPortions(-0.5)}
            disabled={portions <= PORTIONS_MIN}
            aria-label="Fewer portions"
            className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 text-white flex items-center justify-center disabled:opacity-40"
          >
            <Minus size={16} />
          </button>
          <span className="w-12 text-center text-lg font-semibold text-white tabular-nums">{portions}</span>
          <button
            type="button"
            onClick={() => bumpPortions(0.5)}
            disabled={portions >= PORTIONS_MAX}
            aria-label="More portions"
            className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 text-white flex items-center justify-center disabled:opacity-40"
          >
            <Plus size={16} />
          </button>
          <span className="text-sm text-txt-secondary">portions</span>
        </div>
      </Row>
    </section>
  )
}

function BackupAndData() {
  const exportData = useNutritionStore((s) => s.exportData)
  const importData = useNutritionStore((s) => s.importData)

  const fileRef = useRef(null)
  const [status, setStatus] = useState(null) // { type: 'ok' | 'error', text }
  const [pending, setPending] = useState(null) // validated import waiting for confirm
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [typed, setTyped] = useState('')

  const doExport = () => {
    try {
      const text = backupFileContents(exportData())
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `grind-nutrition-${todayISO()}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      setStatus({ type: 'ok', text: `Backup saved as ${a.download}.` })
    } catch (e) {
      setStatus({ type: 'error', text: `Could not create the backup: ${e.message}` })
    }
  }

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // let the same file be picked again
    if (!file) return
    setStatus(null)
    setPending(null)
    if (file.size > MAX_BACKUP_BYTES) {
      setStatus({ type: 'error', text: 'That file is too large to be a nutrition backup.' })
      return
    }
    let parsed
    try {
      parsed = JSON.parse(await file.text())
    } catch {
      setStatus({ type: 'error', text: 'That file is not valid JSON. Pick a backup exported from this app.' })
      return
    }
    const result = validateBackup(parsed, useNutritionStore.getState())
    if (!result.ok) {
      setStatus({ type: 'error', text: result.error })
      return
    }
    setPending({ ...result, fileName: file.name })
  }

  const confirmImport = () => {
    if (!pending) return
    const ok = importData(pending.data)
    setPending(null)
    setStatus(ok
      ? { type: 'ok', text: 'Backup imported. Your nutrition data now matches the file.' }
      : { type: 'error', text: 'Import failed. Nothing was changed.' })
  }

  const confirmDelete = async () => {
    if (typed.trim() !== DELETE_WORD) return
    const state = useNutritionStore.getState()
    const imageIds = [...state.recipes, ...state.inbox].map((x) => x?.imageId).filter(Boolean)
    const ok = importData(emptyData(state))
    setDeleteOpen(false)
    setTyped('')
    setPending(null)
    if (!ok) {
      setStatus({ type: 'error', text: 'Delete failed. Nothing was changed.' })
      return
    }
    // Best effort: stored photos are useless once their records are gone.
    await Promise.allSettled(imageIds.map((id) => deleteImage(id)))
    setStatus({ type: 'ok', text: 'All nutrition data deleted. Targets are back to defaults. Workouts were not touched.' })
  }

  return (
    <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4" aria-label="Backup and data">
      <h2 className="flex items-center gap-2 text-base font-semibold text-white mb-4">
        <HardDrive size={18} className="text-accent" />
        Backup and data
      </h2>

      <Row
        icon={Download}
        title="Backup"
        hint="Save everything in the Food tab to a JSON file, or restore from one. Photos and your USDA key are not included."
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={doExport}
            className="h-12 rounded-xl bg-accent text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Download size={16} />
            Export
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="h-12 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm flex items-center justify-center gap-2"
          >
            <Upload size={16} />
            Import
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={onFile}
          className="hidden"
          aria-label="Choose a backup file"
        />

        {pending && (
          <div className="mt-3 rounded-xl border border-warn/40 bg-warn/10 p-3" role="alert">
            <p className="flex items-start gap-2 text-sm text-white">
              <AlertTriangle size={16} className="text-warn shrink-0 mt-0.5" />
              <span>
                Importing replaces all nutrition data on this device with the contents of{' '}
                <span className="font-semibold break-all">{pending.fileName}</span>. It does not merge, and it cannot
                be undone. Export first if you want to keep what is here now.
              </span>
            </p>
            <div className="grid grid-cols-3 gap-x-3 gap-y-2 mt-3">
              {pending.summary.map((row) => (
                <div key={row.label}>
                  <div className="text-sm text-white tabular-nums">{row.n}</div>
                  <div className="text-[11px] text-txt-secondary">{row.label}</div>
                </div>
              ))}
            </div>
            {pending.exportedAt && (
              <p className="text-xs text-txt-secondary mt-2">
                Exported {new Date(pending.exportedAt).toLocaleString()}
              </p>
            )}
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={() => setPending(null)}
                className="flex-1 h-11 rounded-xl bg-bg-3 text-white text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmImport}
                className="flex-1 h-11 rounded-xl bg-warn text-black text-sm font-semibold"
              >
                Replace my data
              </button>
            </div>
          </div>
        )}
      </Row>

      <Row
        icon={Trash2}
        title="Delete all nutrition data"
        hint="Removes the diary, foods, recipes, saved meals, weight, water, plan, shopping, spend and inbox. Targets go back to defaults. Settings and all workout data stay."
      >
        {!deleteOpen ? (
          <button
            type="button"
            onClick={() => { setDeleteOpen(true); setTyped(''); setStatus(null) }}
            className="h-11 px-4 rounded-xl border border-danger/50 text-danger text-sm flex items-center gap-2"
          >
            <Trash2 size={15} />
            Delete all nutrition data
          </button>
        ) : (
          <div className="rounded-xl border border-danger/40 bg-danger/10 p-3">
            <label htmlFor="nutrition-delete-confirm" className="block text-sm text-white">
              This cannot be undone. Type {DELETE_WORD} to confirm.
            </label>
            <input
              id="nutrition-delete-confirm"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder={DELETE_WORD}
              className="w-full h-11 px-3 mt-2 rounded-xl bg-bg-2 border border-bg-3 text-white text-base outline-none focus:ring-2 focus:ring-danger"
            />
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={() => { setDeleteOpen(false); setTyped('') }}
                className="flex-1 h-11 rounded-xl bg-bg-3 text-white text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={typed.trim() !== DELETE_WORD}
                className="flex-1 h-11 rounded-xl bg-danger text-white text-sm font-semibold disabled:opacity-40"
              >
                Delete everything
              </button>
            </div>
          </div>
        )}
      </Row>

      <Status status={status} />
    </section>
  )
}

export default function NutritionSettings() {
  return (
    <div className="space-y-4">
      <FoodSettings />
      <SyncCard />
      <BackupAndData />
    </div>
  )
}

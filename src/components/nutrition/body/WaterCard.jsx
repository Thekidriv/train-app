import React, { useEffect, useMemo, useState } from 'react'
import { Droplets, Plus, Minus, Undo2, Pencil, Check, X, Flame } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { todayISO, fromISO } from '../../../lib/nutrition/macros'
import {
  WATER_COLOR, ML_PER_FL_OZ, formatLitres, formatOz, lastSevenDays, waterStreak, quickAddSizes,
} from './WaterMath'

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const MAX_DAY_ML = 20000

/** Today's date, kept fresh across midnight and when the app comes back to the front. */
function useToday() {
  const [today, setToday] = useState(todayISO())
  useEffect(() => {
    const tick = () => setToday(todayISO())
    const id = setInterval(tick, 60000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return today
}

function Ring({ fraction, done, children }) {
  const r = 52
  const c = 2 * Math.PI * r
  const f = Math.max(0, Math.min(1, fraction))
  return (
    <div className="relative w-36 h-36 shrink-0">
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#272727" strokeWidth="10" />
        <circle
          cx="60" cy="60" r={r} fill="none"
          stroke={done ? '#34C759' : WATER_COLOR}
          strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - f)}
          style={{ transition: 'stroke-dashoffset 500ms ease-out, stroke 300ms' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

export default function WaterCard() {
  const water = useNutritionStore((s) => s.water)
  const targetMl = useNutritionStore((s) => s.targets.waterMl)
  const stepMl = useNutritionStore((s) => s.prefs.waterStepMl)
  const addWater = useNutritionStore((s) => s.addWater)
  const setWater = useNutritionStore((s) => s.setWater)

  const today = useToday()
  const ml = Number(water?.[today]) || 0
  const target = Number(targetMl) > 0 ? Number(targetMl) : 0
  const done = target > 0 && ml >= target
  const left = Math.max(0, target - ml)
  const sizes = quickAddSizes(stepMl)
  const step = sizes[0]

  // Undo restores the amount from before the last change made in this session.
  const [undo, setUndo] = useState(null) // { date, ml }
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [unit, setUnit] = useState('ml') // 'ml' | 'oz'

  const days = useMemo(() => lastSevenDays(water, today, target), [water, today, target])
  const streak = useMemo(() => waterStreak(water, today, target), [water, today, target])
  const barMax = Math.max(target, ...days.map((d) => d.ml), 1)
  const weekAvg = days.reduce((a, d) => a + d.ml, 0) / 7

  const add = (amount) => {
    setUndo({ date: today, ml })
    addWater(today, amount)
  }

  const doUndo = () => {
    if (!undo) return
    setWater(undo.date, undo.ml)
    setUndo(null)
  }

  const draftNum = parseFloat(String(draft).replace(',', '.'))
  const draftMl = Number.isFinite(draftNum) ? Math.round(unit === 'oz' ? draftNum * ML_PER_FL_OZ : draftNum) : NaN
  const draftOk = Number.isFinite(draftMl) && draftMl >= 0 && draftMl <= MAX_DAY_ML

  const openEdit = () => {
    setUnit('ml')
    setDraft(ml ? String(Math.round(ml)) : '')
    setEditing(true)
  }

  const switchUnit = (next) => {
    if (next === unit) return
    if (Number.isFinite(draftMl)) {
      setDraft(next === 'oz' ? String(Math.round((draftMl / ML_PER_FL_OZ) * 10) / 10) : String(draftMl))
    }
    setUnit(next)
  }

  const saveExact = (e) => {
    e?.preventDefault()
    if (!draftOk) return
    setUndo({ date: today, ml })
    setWater(today, draftMl)
    setEditing(false)
  }

  return (
    <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4" aria-label="Water">
      <div className="flex items-center justify-between mb-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-white">
          <Droplets size={18} style={{ color: WATER_COLOR }} />
          Water
        </h2>
        {streak > 0 ? (
          <span className="flex items-center gap-1 text-xs font-medium text-warn bg-warn/10 rounded-full px-2.5 py-1">
            <Flame size={13} />
            {streak} day{streak === 1 ? '' : 's'} at target
          </span>
        ) : (
          <span className="text-xs text-txt-muted">No streak yet</span>
        )}
      </div>

      <div className="flex items-center gap-4">
        <Ring fraction={target > 0 ? ml / target : 0} done={done}>
          <span className="text-2xl font-bold text-white leading-tight tabular-nums">{formatLitres(ml)}</span>
          <span className="text-xs text-txt-secondary tabular-nums">{formatOz(ml)}</span>
          {done && <Check size={16} className="text-success mt-0.5" />}
        </Ring>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <div className="text-xs text-txt-muted">Target</div>
            <div className="text-sm text-white tabular-nums">
              {target > 0 ? `${formatLitres(target)} · ${formatOz(target)}` : 'Not set'}
            </div>
          </div>
          <div>
            <div className="text-xs text-txt-muted">{done ? 'Status' : 'To go'}</div>
            <div className={`text-sm tabular-nums ${done ? 'text-success' : 'text-white'}`}>
              {target <= 0
                ? 'Set a water target below'
                : done
                  ? ml > target ? `Target hit, +${formatLitres(ml - target)}` : 'Target hit'
                  : `${formatLitres(left)} · ${formatOz(left)}`}
            </div>
          </div>
          <div>
            <div className="text-xs text-txt-muted">7-day average</div>
            <div className="text-sm text-white tabular-nums">{formatLitres(weekAvg)}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-2 mt-4" style={{ gridTemplateColumns: `repeat(${sizes.length}, minmax(0, 1fr))` }}>
        {sizes.map((size, i) => (
          <button
            key={size}
            type="button"
            onClick={() => add(size)}
            className={`h-12 rounded-xl flex items-center justify-center gap-1 text-sm font-semibold active:scale-95 transition-transform ${
              i === 0 ? 'bg-accent text-white' : 'bg-bg-2 border border-bg-3 text-white'
            }`}
          >
            <Plus size={16} />
            {size} ml
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 mt-2">
        <button
          type="button"
          onClick={() => add(-step)}
          disabled={ml <= 0}
          className="h-11 rounded-xl bg-bg-2 border border-bg-3 text-sm text-txt-secondary flex items-center justify-center gap-1 disabled:opacity-40"
        >
          <Minus size={15} />
          {step} ml
        </button>
        <button
          type="button"
          onClick={doUndo}
          disabled={!undo}
          className="h-11 rounded-xl bg-bg-2 border border-bg-3 text-sm text-txt-secondary flex items-center justify-center gap-1 disabled:opacity-40"
        >
          <Undo2 size={15} />
          Undo
        </button>
        <button
          type="button"
          onClick={() => (editing ? setEditing(false) : openEdit())}
          className="h-11 rounded-xl bg-bg-2 border border-bg-3 text-sm text-txt-secondary flex items-center justify-center gap-1"
        >
          {editing ? <X size={15} /> : <Pencil size={15} />}
          {editing ? 'Close' : 'Set amount'}
        </button>
      </div>

      {editing && (
        <form onSubmit={saveExact} className="mt-3 bg-bg-2 border border-bg-3 rounded-xl p-3">
          <label htmlFor="water-exact" className="block text-xs text-txt-secondary mb-2">
            Total for today
          </label>
          <div className="flex gap-2">
            <input
              id="water-exact"
              autoFocus
              inputMode="decimal"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="0"
              className="min-w-0 flex-1 h-11 px-3 rounded-xl bg-bg-3 text-white text-base tabular-nums outline-none focus:ring-2 focus:ring-accent"
            />
            <div className="flex rounded-xl bg-bg-3 p-1" role="group" aria-label="Unit">
              {['ml', 'oz'].map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => switchUnit(u)}
                  aria-pressed={unit === u}
                  className={`px-3 min-w-[44px] rounded-lg text-sm ${unit === u ? 'bg-bg-5 text-white' : 'text-txt-secondary'}`}
                >
                  {u === 'oz' ? 'fl oz' : 'ml'}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={!draftOk}
              className="h-11 px-4 rounded-xl bg-accent text-white text-sm font-semibold disabled:opacity-40"
            >
              Save
            </button>
          </div>
          <p className={`text-xs mt-2 ${draft !== '' && !draftOk ? 'text-danger' : 'text-txt-muted'}`}>
            {draft !== '' && !draftOk
              ? `Enter an amount between 0 and ${MAX_DAY_ML / 1000} L.`
              : Number.isFinite(draftMl)
                ? `${formatLitres(draftMl)} · ${formatOz(draftMl)}`
                : 'Replaces what is logged for today.'}
          </p>
        </form>
      )}

      <div className="mt-4 pt-4 border-t border-bg-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-txt-secondary">Last 7 days</span>
          <span className="text-xs text-txt-muted">
            {days.filter((d) => d.hit).length} of 7 at target
          </span>
        </div>
        <div className="relative">
          {target > 0 && (
            <div
              className="absolute left-0 right-0 border-t border-dashed border-bg-5 pointer-events-none"
              style={{ bottom: `${20 + (target / barMax) * 64}px` }}
              aria-hidden="true"
            />
          )}
          <div className="flex items-end gap-2">
            {days.map((d) => {
              const isToday = d.date === today
              const h = d.ml > 0 ? Math.max(4, (d.ml / barMax) * 64) : 2
              return (
                <div
                  key={d.date}
                  className="flex-1 flex flex-col items-center"
                  title={`${d.date}: ${formatLitres(d.ml)}`}
                  aria-label={`${d.date}: ${formatLitres(d.ml)}${d.hit ? ', target hit' : ''}`}
                >
                  <div className="w-full h-16 flex items-end">
                    <div
                      className="w-full rounded-md"
                      style={{
                        height: `${h}px`,
                        background: d.ml <= 0 ? '#272727' : d.hit ? '#34C759' : WATER_COLOR,
                        opacity: d.ml > 0 && !d.hit && !isToday ? 0.55 : 1,
                        transition: 'height 400ms ease-out',
                      }}
                    />
                  </div>
                  <span className={`h-5 text-[11px] leading-5 ${isToday ? 'text-white font-semibold' : 'text-txt-muted'}`}>
                    {DAY_LETTERS[fromISO(d.date).getDay()]}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
        {days.every((d) => d.ml <= 0) && (
          <p className="text-xs text-txt-muted mt-2">Nothing logged yet. Tap a size above after each glass or bottle.</p>
        )}
      </div>
    </section>
  )
}

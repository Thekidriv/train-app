import React, { useMemo, useState } from 'react'
import {
  Target, Pencil, AlertTriangle, CheckCircle2, Calculator, ChevronDown, RotateCcw, Minus, Plus,
} from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import {
  TARGET_FIELDS, GOALS, parseNum, fieldError, macroCheck, fitCarbs, estimateTargets,
} from './TargetsMath'
import { formatLitres, formatOz } from './WaterMath'

const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('en-US')
const MACROS = TARGET_FIELDS.filter((f) => ['protein', 'carbs', 'fat'].includes(f.key))
const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 }

function toDraft(targets) {
  const d = {}
  for (const f of TARGET_FIELDS) d[f.key] = String(targets[f.key] ?? '')
  return d
}

/** Warning with one-tap fixes, or a quiet confirmation when things add up. */
function MacroCheck({ values, onFix }) {
  const check = macroCheck(values)
  if (!check.off) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-txt-secondary">
        <CheckCircle2 size={14} className="text-success shrink-0" />
        Macros add up to {fmt(check.macroKcal)} kcal, in line with the calorie target.
      </p>
    )
  }
  const carbs = fitCarbs(values)
  const pctOff = Math.round(check.ratio * 100)
  return (
    <div className="rounded-xl border border-warn/40 bg-warn/10 p-3" role="alert">
      <p className="flex items-start gap-2 text-sm text-white">
        <AlertTriangle size={16} className="text-warn shrink-0 mt-0.5" />
        <span>
          Macros add up to {fmt(check.macroKcal)} kcal, which is {fmt(Math.abs(check.diff))} kcal{' '}
          {check.diff > 0 ? 'over' : 'under'} the {fmt(values.kcal)} kcal target ({pctOff}% off).
        </span>
      </p>
      <div className="flex flex-wrap gap-2 mt-3">
        {carbs !== null && (
          <button
            type="button"
            onClick={() => onFix({ carbs })}
            className="h-11 px-3 rounded-xl bg-warn text-black text-sm font-semibold"
          >
            Fit carbs to calories ({fmt(carbs)} g)
          </button>
        )}
        <button
          type="button"
          onClick={() => onFix({ kcal: Math.round(check.macroKcal) })}
          className="h-11 px-3 rounded-xl bg-bg-3 text-white text-sm"
        >
          Set calories to {fmt(check.macroKcal)}
        </button>
      </div>
      {carbs === null && (
        <p className="text-xs text-txt-secondary mt-2">
          Protein and fat alone are above the calorie target, so carbs cannot make up the difference.
        </p>
      )}
    </div>
  )
}

function Estimator({ onApply }) {
  const weights = useNutritionStore((s) => s.weights)
  const gainPerWeekLb = useNutritionStore((s) => s.targets.gainPerWeekLb)
  const latest = weights.length ? weights[weights.length - 1] : null

  const [weight, setWeight] = useState(latest ? String(Math.round(latest.lb * 10) / 10) : '')
  const [goal, setGoal] = useState('gain')
  const [days, setDays] = useState(4)

  const lb = parseNum(weight)
  const est = useMemo(
    () => estimateTargets({ weightLb: lb, goal, trainingDays: days, gainPerWeekLb }),
    [lb, goal, days, gainPerWeekLb]
  )
  const weightBad = weight.trim() !== '' && !est

  return (
    <div className="mt-3 space-y-4">
      <div>
        <label htmlFor="est-weight" className="block text-xs text-txt-secondary mb-1">Body weight (lb)</label>
        <input
          id="est-weight"
          inputMode="decimal"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="e.g. 165"
          className={`w-full h-11 px-3 rounded-xl bg-bg-2 border text-white text-base tabular-nums outline-none focus:ring-2 focus:ring-accent ${
            weightBad ? 'border-danger' : 'border-bg-3'
          }`}
        />
        <p className={`text-xs mt-1 ${weightBad ? 'text-danger' : 'text-txt-muted'}`}>
          {weightBad
            ? 'Enter a weight between 70 and 600 lb.'
            : latest
              ? `Filled in from your last weigh-in (${latest.date}).`
              : 'Log a weigh-in and this fills in by itself.'}
        </p>
      </div>

      <div>
        <div className="text-xs text-txt-secondary mb-1">Goal</div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-bg-2 border border-bg-3 p-1" role="group" aria-label="Goal">
          {GOALS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGoal(g.id)}
              aria-pressed={goal === g.id}
              className={`h-11 rounded-lg text-sm font-medium ${goal === g.id ? 'bg-accent text-white' : 'text-txt-secondary'}`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs text-txt-secondary mb-1">Training days per week</div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDays((d) => Math.max(0, d - 1))}
            disabled={days <= 0}
            aria-label="Fewer training days"
            className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 text-white flex items-center justify-center disabled:opacity-40"
          >
            <Minus size={16} />
          </button>
          <span className="w-8 text-center text-lg font-semibold text-white tabular-nums">{days}</span>
          <button
            type="button"
            onClick={() => setDays((d) => Math.min(7, d + 1))}
            disabled={days >= 7}
            aria-label="More training days"
            className="w-11 h-11 rounded-xl bg-bg-2 border border-bg-3 text-white flex items-center justify-center disabled:opacity-40"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {est ? (
        <div className="rounded-xl bg-bg-2 border border-bg-3 p-3">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-txt-secondary">Suggested (estimate)</span>
            <span className="text-xs text-txt-muted">
              maintenance about {fmt(est.maintenance)}
              {est.delta !== 0 && `, ${est.delta > 0 ? '+' : '−'}${fmt(Math.abs(est.delta))}`}
            </span>
          </div>
          <div className="text-2xl font-bold text-white tabular-nums mt-1">
            {fmt(est.kcal)} <span className="text-sm font-normal text-txt-secondary">kcal</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-2">
            {MACROS.map((m) => (
              <div key={m.key}>
                <div className="text-xs" style={{ color: m.color }}>{m.label}</div>
                <div className="text-sm text-white tabular-nums">{fmt(est[m.key])} g</div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onApply({ kcal: est.kcal, protein: est.protein, carbs: est.carbs, fat: est.fat })}
            className="w-full h-11 mt-3 rounded-xl bg-accent text-white text-sm font-semibold"
          >
            Use these targets
          </button>
        </div>
      ) : (
        <p className="text-sm text-txt-muted">Enter your body weight to see a suggestion.</p>
      )}

      <p className="text-xs text-txt-muted">
        This is a rule-of-thumb estimate, not medical advice: protein about 0.9 g per lb, fat about{' '}
        {est ? est.fatPct : 27}% of calories, carbs the rest. Nothing changes unless you tap "Use these targets".
        Watch your weight for two to three weeks and adjust.
      </p>
    </div>
  )
}

export default function TargetsCard() {
  const targets = useNutritionStore((s) => s.targets)
  const setTargets = useNutritionStore((s) => s.setTargets)
  const resetTargets = useNutritionStore((s) => s.resetTargets)

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(() => toDraft(targets))
  const [touched, setTouched] = useState({})
  const [tried, setTried] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)
  const [note, setNote] = useState('')

  const errors = {}
  for (const f of TARGET_FIELDS) errors[f.key] = fieldError(f, draft[f.key])
  const hasErrors = Object.values(errors).some(Boolean)

  // What the check runs on: the draft while editing, saved targets otherwise.
  const live = {}
  for (const f of TARGET_FIELDS) {
    const v = editing ? parseNum(draft[f.key]) : Number(targets[f.key])
    live[f.key] = Number.isFinite(v) ? v : 0
  }
  const macroKcal = macroCheck(live).macroKcal

  const startEdit = () => {
    setDraft(toDraft(targets))
    setTouched({})
    setTried(false)
    setNote('')
    setEditing(true)
  }

  const save = (e) => {
    e?.preventDefault()
    setTried(true)
    if (hasErrors) return
    const patch = {}
    for (const f of TARGET_FIELDS) patch[f.key] = parseNum(draft[f.key])
    setTargets(patch)
    setEditing(false)
    setNote('Targets saved.')
  }

  const fix = (patch) => {
    if (editing) {
      setDraft((d) => {
        const next = { ...d }
        for (const k of Object.keys(patch)) next[k] = String(patch[k])
        return next
      })
    } else {
      setTargets(patch)
      setNote('Targets updated.')
    }
  }

  const applyEstimate = (patch) => {
    setTargets(patch)
    setEditing(false)
    setCalcOpen(false)
    setNote('Estimate applied. You can still edit any number.')
  }

  const reset = () => {
    if (!window.confirm('Reset calories, macros, water and budget to the default targets?')) return
    resetTargets()
    setEditing(false)
    setNote('Targets reset to defaults.')
  }

  return (
    <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4" aria-label="Daily targets">
      <div className="flex items-center justify-between mb-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-white">
          <Target size={18} className="text-accent" />
          Daily targets
        </h2>
        {!editing && (
          <button
            type="button"
            onClick={startEdit}
            className="h-11 px-3 -my-2 -mr-2 flex items-center gap-1.5 text-sm text-accent"
          >
            <Pencil size={15} />
            Edit
          </button>
        )}
      </div>

      {!editing ? (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <div className="text-3xl font-bold text-white tabular-nums">
              {fmt(targets.kcal)} <span className="text-sm font-normal text-txt-secondary">kcal per day</span>
            </div>
          </div>

          <div className="flex h-2 rounded-full overflow-hidden bg-bg-3" aria-hidden="true">
            {macroKcal > 0 && MACROS.map((m) => (
              <div
                key={m.key}
                style={{ width: `${((live[m.key] * KCAL_PER_G[m.key]) / macroKcal) * 100}%`, background: m.color }}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {MACROS.map((m) => (
              <div key={m.key} className="rounded-xl bg-bg-2 p-3">
                <div className="text-xs" style={{ color: m.color }}>{m.label}</div>
                <div className="text-lg font-semibold text-white tabular-nums">
                  {fmt(targets[m.key])}<span className="text-xs font-normal text-txt-secondary"> g</span>
                </div>
                <div className="text-[11px] text-txt-muted tabular-nums">
                  {macroKcal > 0 ? Math.round(((live[m.key] * KCAL_PER_G[m.key]) / macroKcal) * 100) : 0}% of macros
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-bg-2 p-3">
              <div className="text-xs text-txt-secondary">Water</div>
              <div className="text-sm text-white tabular-nums">{formatLitres(targets.waterMl)}</div>
              <div className="text-[11px] text-txt-muted tabular-nums">{formatOz(targets.waterMl)}</div>
            </div>
            <div className="rounded-xl bg-bg-2 p-3">
              <div className="text-xs text-txt-secondary">Weekly groceries</div>
              <div className="text-sm text-white tabular-nums">${fmt(targets.weeklyBudget)}</div>
              <div className="text-[11px] text-txt-muted">per week</div>
            </div>
          </div>

          <MacroCheck values={live} onFix={fix} />
        </div>
      ) : (
        <form onSubmit={save} className="space-y-3" noValidate>
          <div className="grid grid-cols-2 gap-3">
            {TARGET_FIELDS.map((f) => {
              const err = (touched[f.key] || tried) && errors[f.key]
              return (
                <div key={f.key} className={f.key === 'kcal' ? 'col-span-2' : ''}>
                  <label htmlFor={`target-${f.key}`} className="flex items-center gap-1.5 text-xs text-txt-secondary mb-1">
                    <span className="w-2 h-2 rounded-full" style={{ background: f.color }} aria-hidden="true" />
                    {f.label} ({f.unit})
                  </label>
                  <input
                    id={`target-${f.key}`}
                    inputMode="decimal"
                    value={draft[f.key]}
                    onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                    onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))}
                    aria-invalid={!!err}
                    className={`w-full h-11 px-3 rounded-xl bg-bg-2 border text-white text-base tabular-nums outline-none focus:ring-2 focus:ring-accent ${
                      err ? 'border-danger' : 'border-bg-3'
                    }`}
                  />
                  {err ? (
                    <p className="text-xs text-danger mt-1">{err}</p>
                  ) : f.key === 'waterMl' && live.waterMl > 0 ? (
                    <p className="text-xs text-txt-muted mt-1 tabular-nums">
                      {formatLitres(live.waterMl)} · {formatOz(live.waterMl)}
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>

          <MacroCheck values={live} onFix={fix} />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="flex-1 h-12 rounded-xl bg-bg-3 text-white text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`flex-1 h-12 rounded-xl bg-accent text-white text-sm font-semibold ${tried && hasErrors ? 'opacity-50' : ''}`}
            >
              Save targets
            </button>
          </div>
          {tried && hasErrors && <p className="text-xs text-danger">Fix the highlighted fields to save.</p>}
        </form>
      )}

      {note && !editing && <p className="text-xs text-success mt-3" role="status">{note}</p>}

      <div className="mt-4 pt-2 border-t border-bg-3">
        <button
          type="button"
          onClick={() => setCalcOpen((o) => !o)}
          aria-expanded={calcOpen}
          className="w-full h-11 flex items-center justify-between text-sm text-white"
        >
          <span className="flex items-center gap-2">
            <Calculator size={16} className="text-txt-secondary" />
            Estimate my targets
          </span>
          <ChevronDown size={18} className={`text-txt-secondary transition-transform ${calcOpen ? 'rotate-180' : ''}`} />
        </button>
        {calcOpen && <Estimator onApply={applyEstimate} />}
      </div>

      <button
        type="button"
        onClick={reset}
        className="h-11 mt-1 flex items-center gap-2 text-sm text-txt-secondary"
      >
        <RotateCcw size={15} />
        Reset to defaults
      </button>
    </section>
  )
}

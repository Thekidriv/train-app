// src/components/nutrition/body/WeightCard.jsx
// Weight tracking for a steady gain: quick log, trend against the weekly
// target, chart, and an editable history. Values are stored in lb; the unit
// preference only changes what is shown and typed.

import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import {
  Scale, Check, Pencil, Trash2, X, TrendingUp, TrendingDown, Minus, Target, ChevronDown, ChevronUp,
  CalendarDays,
} from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { todayISO, fromISO, addDays } from '../../../lib/nutrition/macros'
import {
  RANGES, cleanWeights, daysBetween, lbToUnit, unitToLb, formatWeight, formatDelta,
  parseWeightInput, movingAverage, trailingAverage, filterRange, currentRate, paceStatus,
  goalProgress, projectGoalDate,
} from './WeightMath'

const WeightChart = lazy(() => import('./WeightChart'))

const HISTORY_PREVIEW = 7

function longDate(iso, today) {
  if (iso === today) return 'Today'
  if (iso === addDays(today, -1)) return 'Yesterday'
  const d = fromISO(iso)
  const sameYear = d.getFullYear() === fromISO(today).getFullYear()
  return d.toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }),
  })
}

/** Date for the middle of a sentence: "today", "yesterday" or "Tue, Dec 22". */
function inlineDate(iso, today) {
  const s = longDate(iso, today)
  return s === 'Today' || s === 'Yesterday' ? s.toLowerCase() : s
}

function monthYear(iso) {
  return fromISO(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
}

/** Trim trailing zeros for values shown inside inputs ("0.75", "170"). */
function inputValue(n, digits = 1) {
  return String(Number(n.toFixed(digits)))
}

export default function WeightCard() {
  const weights = useNutritionStore((s) => s.weights)
  const targets = useNutritionStore((s) => s.targets)
  const prefs = useNutritionStore((s) => s.prefs)
  const logWeight = useNutritionStore((s) => s.logWeight)
  const deleteWeight = useNutritionStore((s) => s.deleteWeight)
  const setTargets = useNutritionStore((s) => s.setTargets)
  const setPrefs = useNutritionStore((s) => s.setPrefs)

  const unit = prefs?.weightUnit === 'kg' ? 'kg' : 'lb'
  const goalLb = Number(targets?.goalWeightLb) > 0 ? Number(targets.goalWeightLb) : 0
  const gainLb = Number(targets?.gainPerWeekLb) > 0 ? Number(targets.gainPerWeekLb) : 0
  const today = todayISO()

  // ─── Quick log ────────────────────────────────────────────────
  const [text, setText] = useState('')
  const [date, setDate] = useState(today)
  const [showDate, setShowDate] = useState(false)
  const [logError, setLogError] = useState('')
  const [savedNote, setSavedNote] = useState('')
  const savedTimer = useRef(null)
  useEffect(() => () => clearTimeout(savedTimer.current), [])

  // ─── Other local UI state ─────────────────────────────────────
  const [range, setRange] = useState('3M')
  const [showAll, setShowAll] = useState(false)
  const [editing, setEditing] = useState(null) // { original, date, text, error }
  const [confirmDate, setConfirmDate] = useState(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const [goalText, setGoalText] = useState('')
  const [gainText, setGainText] = useState('')
  const [goalError, setGoalError] = useState('')

  const pts = useMemo(() => cleanWeights(weights), [weights])
  const averaged = useMemo(() => movingAverage(pts, 7), [pts])
  const chartRows = useMemo(() => filterRange(averaged, range, today), [averaged, range, today])

  const first = pts[0] || null
  const latest = pts[pts.length - 1] || null
  const existingForDate = pts.find((p) => p.date === date) || null

  const stats = useMemo(() => {
    if (!latest) return null
    const avg7 = trailingAverage(pts, 7)
    const { rate, window } = currentRate(pts, 28, today)
    const status = paceStatus(rate, gainLb)
    const gaining = !goalLb || goalLb >= first.lb
    const reached = goalLb > 0 && (gaining ? latest.lb >= goalLb : latest.lb <= goalLb)
    const projection = !reached && goalLb > 0 && rate !== null
      ? projectGoalDate({ currentLb: avg7 ?? latest.lb, goalLb, ratePerWeek: rate, from: latest.date })
      : null
    return {
      avg7,
      rate,
      window,
      status,
      reached,
      projection,
      change: latest.lb - first.lb,
      span: daysBetween(first.date, latest.date),
      progress: goalProgress(first.lb, latest.lb, goalLb),
      toGo: goalLb > 0 ? goalLb - latest.lb : 0,
    }
  }, [pts, first, latest, goalLb, gainLb, today])

  function saveLog(e) {
    e?.preventDefault()
    const lb = parseWeightInput(text, unit)
    if (lb === null) {
      setLogError(`Enter your weight in ${unit}.`)
      return
    }
    const d = date && date <= today ? date : today
    logWeight({ date: d, lb })
    setText('')
    setLogError('')
    setSavedNote(`Saved ${formatWeight(lb, unit)} ${unit} for ${inlineDate(d, today)}.`)
    clearTimeout(savedTimer.current)
    savedTimer.current = setTimeout(() => setSavedNote(''), 3000)
    setDate(today)
    setShowDate(false)
  }

  function switchUnit(next) {
    if (next === unit) return
    setPrefs({ weightUnit: next })
    setText('')
    setLogError('')
    setEditing(null)
    setGoalOpen(false)
  }

  function openGoal() {
    setGoalText(goalLb > 0 ? inputValue(lbToUnit(goalLb, unit), 1) : '')
    setGainText(gainLb > 0 ? inputValue(lbToUnit(gainLb, unit), 2) : '')
    setGoalError('')
    setGoalOpen(true)
  }

  function saveGoal(e) {
    e?.preventDefault()
    const goal = parseWeightInput(goalText, unit)
    const gain = unitToLb(String(gainText).replace(',', '.'), unit)
    if (goal === null) {
      setGoalError(`Enter a goal weight in ${unit}.`)
      return
    }
    if (!(gain > 0) || gain > 5) {
      setGoalError(`Enter a weekly gain between 0 and ${inputValue(lbToUnit(5, unit), 1)} ${unit}.`)
      return
    }
    setTargets({ goalWeightLb: goal, gainPerWeekLb: Math.round(gain * 1000) / 1000 })
    setGoalOpen(false)
  }

  function startEdit(row) {
    setConfirmDate(null)
    setEditing({ original: row.date, date: row.date, text: inputValue(lbToUnit(row.lb, unit), 1), error: '' })
  }

  function saveEdit(e) {
    e?.preventDefault()
    if (!editing) return
    const lb = parseWeightInput(editing.text, unit)
    if (lb === null) {
      setEditing({ ...editing, error: `Enter a weight in ${unit}.` })
      return
    }
    if (!editing.date || editing.date > today) {
      setEditing({ ...editing, error: 'Pick a date that is not in the future.' })
      return
    }
    if (editing.date !== editing.original) deleteWeight(editing.original)
    logWeight({ date: editing.date, lb })
    setEditing(null)
  }

  const history = useMemo(() => pts.slice().reverse(), [pts])
  const shownHistory = showAll ? history : history.slice(0, HISTORY_PREVIEW)

  return (
    <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-4">
      {/* Header + unit toggle */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Scale size={18} className="text-accent flex-shrink-0" />
          <h2 className="text-base font-semibold text-white">Weight</h2>
        </div>
        <div className="flex bg-bg-2 rounded-lg p-0.5" role="group" aria-label="Weight unit">
          {['lb', 'kg'].map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => switchUnit(u)}
              aria-pressed={unit === u}
              className={`min-w-[44px] h-9 px-3 rounded-md text-sm font-semibold transition-colors ${
                unit === u ? 'bg-bg-4 text-white' : 'text-txt-secondary'
              }`}
            >
              {u}
            </button>
          ))}
        </div>
      </div>

      {/* Quick log */}
      <form onSubmit={saveLog} className="space-y-2">
        <div className="flex items-stretch gap-2">
          <label className="flex-1 min-w-0 flex items-baseline gap-2 bg-bg-2 border border-bg-3 rounded-xl px-4 h-16 focus-within:border-accent">
            <span className="sr-only">Weight for {longDate(date, today)} in {unit}</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              enterKeyHint="done"
              value={text}
              onChange={(e) => { setText(e.target.value); setLogError('') }}
              placeholder={
                existingForDate
                  ? formatWeight(existingForDate.lb, unit)
                  : latest ? formatWeight(latest.lb, unit) : unit === 'kg' ? '70.0' : '150.0'
              }
              className="flex-1 min-w-0 w-full bg-transparent text-3xl font-bold text-white placeholder:text-txt-muted outline-none self-center tabular-nums"
            />
            <span className="text-sm text-txt-secondary self-center">{unit}</span>
          </label>
          <button
            type="submit"
            disabled={!text.trim()}
            className="h-16 px-5 rounded-xl bg-accent text-white font-semibold text-base disabled:opacity-40 active:bg-accent-dark flex items-center gap-1.5"
          >
            <Check size={18} />
            Log
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 min-h-[44px]">
          {showDate ? (
            <label className="flex items-center gap-2 text-sm text-txt-secondary">
              <span>Date</span>
              <input
                type="date"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value || today)}
                className="h-11 bg-bg-2 border border-bg-3 rounded-lg px-3 text-base text-white [color-scheme:dark]"
              />
            </label>
          ) : (
            <span className="text-sm text-txt-secondary">Logging for today</span>
          )}
          <button
            type="button"
            onClick={() => { setShowDate(!showDate); setDate(today) }}
            className="h-11 px-2 text-sm text-accent flex items-center gap-1.5 flex-shrink-0"
          >
            <CalendarDays size={15} />
            {showDate ? 'Back to today' : 'Missed a day?'}
          </button>
        </div>

        {logError && <p className="text-sm text-danger" role="alert">{logError}</p>}
        {!logError && existingForDate && text.trim() !== '' && (
          <p className="text-sm text-txt-secondary">
            Replaces {formatWeight(existingForDate.lb, unit)} {unit} already logged for {inlineDate(date, today)}.
          </p>
        )}
        {!logError && savedNote && <p className="text-sm text-success" role="status">{savedNote}</p>}
      </form>

      {/* Empty state */}
      {!latest && (
        <div className="bg-bg-2 rounded-xl px-4 py-6 text-center">
          <Scale size={28} className="mx-auto text-txt-muted mb-2" />
          <p className="text-white font-medium">No weigh-ins yet</p>
          <p className="text-sm text-txt-secondary mt-1">
            Weigh yourself first thing in the morning and log it above. After 7 days you will see your
            weekly trend against your {gainLb > 0 ? `${inputValue(lbToUnit(gainLb, unit), 2)} ${unit} a week` : 'weekly'} target.
          </p>
        </div>
      )}

      {/* Headline stats */}
      {latest && stats && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Stat
              label="Latest"
              value={formatWeight(latest.lb, unit)}
              unit={unit}
              sub={longDate(latest.date, today)}
            />
            <Stat
              label="7-day average"
              value={stats.avg7 !== null ? formatWeight(stats.avg7, unit) : '–'}
              unit={unit}
              sub={latest.date === today ? 'Through today' : `Through ${inlineDate(latest.date, today)}`}
            />
            <Stat
              label="Since first entry"
              value={pts.length > 1 ? formatDelta(stats.change, unit) : '–'}
              unit={pts.length > 1 ? unit : ''}
              sub={pts.length > 1 ? `From ${formatWeight(first.lb, unit)} on ${monthYear(first.date)}` : 'Needs a second weigh-in'}
            />
            <Stat
              label="Weekly rate"
              value={stats.rate !== null ? formatDelta(stats.rate, unit, 2) : '–'}
              unit={stats.rate !== null ? `${unit}/wk` : ''}
              sub={
                stats.rate === null
                  ? `Target ${formatDelta(gainLb, unit, 2)} ${unit}/wk`
                  : `Target ${formatDelta(gainLb, unit, 2)} · ${stats.window === 'recent' ? 'last 4 weeks' : 'all entries'}`
              }
            />
          </div>

          <PaceLine stats={stats} gainLb={gainLb} unit={unit} count={pts.length} />

          {/* Goal */}
          <div className="bg-bg-2 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Target size={16} className="text-success flex-shrink-0" />
                <span className="text-sm text-white font-medium truncate">
                  {goalLb > 0 ? `Goal ${formatWeight(goalLb, unit)} ${unit}` : 'No goal weight set'}
                </span>
              </div>
              {!goalOpen && (
                <button
                  type="button"
                  onClick={openGoal}
                  className="h-11 px-2 -my-2 text-sm text-accent flex items-center gap-1.5 flex-shrink-0"
                >
                  <Pencil size={14} />
                  Edit goal
                </button>
              )}
            </div>

            {goalLb > 0 && (
              <>
                <div
                  className="h-2 bg-bg-4 rounded-full overflow-hidden"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(stats.progress * 100)}
                  aria-label="Progress to goal weight"
                >
                  <div
                    className="h-full bg-success rounded-full transition-all"
                    style={{ width: `${Math.max(stats.progress * 100, stats.progress > 0 ? 3 : 0)}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-txt-secondary">
                  <span>{formatWeight(first.lb, unit)} start</span>
                  <span>
                    {stats.reached
                      ? 'Goal reached'
                      : `${Math.round(stats.progress * 100)}% · ${formatWeight(Math.abs(stats.toGo), unit)} ${unit} to go`}
                  </span>
                </div>
                <p className="text-sm text-txt-secondary">{projectionText(stats, pts.length, unit)}</p>
              </>
            )}

            {goalOpen && (
              <GoalForm
                unit={unit}
                goalText={goalText}
                gainText={gainText}
                error={goalError}
                onGoal={setGoalText}
                onGain={setGainText}
                onSave={saveGoal}
                onCancel={() => setGoalOpen(false)}
              />
            )}
          </div>

          {/* Chart */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-white">Trend</h3>
              <div className="flex gap-1.5" role="group" aria-label="Chart range">
                {RANGES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRange(r.id)}
                    aria-pressed={range === r.id}
                    className={`min-w-[44px] h-9 px-3 rounded-full text-xs font-semibold transition-colors ${
                      range === r.id ? 'bg-accent text-white' : 'bg-bg-2 text-txt-secondary'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            {chartRows.length === 0 ? (
              <div className="h-24 bg-bg-2 rounded-xl flex items-center justify-center px-4 text-center text-sm text-txt-secondary">
                No weigh-ins in this range. Try a longer range or log today.
              </div>
            ) : (
              <Suspense fallback={<div className="h-52 bg-bg-2 rounded-xl animate-pulse" />}>
                <WeightChart rows={chartRows} unit={unit} goalLb={goalLb} />
              </Suspense>
            )}
            {chartRows.length === 1 && (
              <p className="text-xs text-txt-muted mt-1">One weigh-in so far. The line appears as you log more.</p>
            )}
          </div>

          {/* History */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-semibold text-white">History</h3>
              <span className="text-xs text-txt-muted">{pts.length} {pts.length === 1 ? 'entry' : 'entries'}</span>
            </div>
            <ul className="divide-y divide-bg-3">
              {shownHistory.map((row, i) => {
                const prev = history[i + 1] || null
                const diff = prev ? row.lb - prev.lb : null
                if (editing && editing.original === row.date) {
                  return (
                    <li key={row.date} className="py-2">
                      <form onSubmit={saveEdit} className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            value={editing.date}
                            max={today}
                            aria-label="Date"
                            onChange={(e) => setEditing({ ...editing, date: e.target.value, error: '' })}
                            className="flex-1 min-w-0 h-11 bg-bg-2 border border-bg-3 rounded-lg px-2 text-base text-white [color-scheme:dark]"
                          />
                          <div className="flex items-center gap-1 bg-bg-2 border border-bg-3 rounded-lg px-2 h-11 w-28 focus-within:border-accent">
                            <input
                              type="text"
                              inputMode="decimal"
                              autoFocus
                              value={editing.text}
                              aria-label={`Weight in ${unit}`}
                              onChange={(e) => setEditing({ ...editing, text: e.target.value, error: '' })}
                              className="w-full min-w-0 bg-transparent text-base text-white outline-none tabular-nums"
                            />
                            <span className="text-xs text-txt-secondary">{unit}</span>
                          </div>
                        </div>
                        {editing.error && <p className="text-sm text-danger" role="alert">{editing.error}</p>}
                        {!editing.error && editing.date !== editing.original && pts.some((p) => p.date === editing.date) && (
                          <p className="text-sm text-warn">That date already has a weigh-in. Saving replaces it.</p>
                        )}
                        <div className="flex gap-2">
                          <button type="submit" className="flex-1 h-11 rounded-lg bg-accent text-white text-sm font-semibold">
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="flex-1 h-11 rounded-lg bg-bg-3 text-white text-sm font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    </li>
                  )
                }
                if (confirmDate === row.date) {
                  return (
                    <li key={row.date} className="py-2 flex items-center gap-2">
                      <span className="flex-1 min-w-0 text-sm text-white">
                        Delete {formatWeight(row.lb, unit)} {unit} from {inlineDate(row.date, today)}?
                      </span>
                      <button
                        type="button"
                        onClick={() => { deleteWeight(row.date); setConfirmDate(null) }}
                        className="h-11 px-3 rounded-lg bg-danger text-white text-sm font-semibold flex-shrink-0"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDate(null)}
                        className="h-11 px-3 rounded-lg bg-bg-3 text-white text-sm font-semibold flex-shrink-0"
                      >
                        Keep
                      </button>
                    </li>
                  )
                }
                return (
                  <li key={row.date} className="flex items-center gap-1 min-h-[48px]">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-white truncate">{longDate(row.date, today)}</div>
                      {diff !== null && (
                        <div className="text-xs text-txt-muted">
                          {formatDelta(diff, unit)} {unit} from previous
                        </div>
                      )}
                    </div>
                    <div className="text-base font-semibold text-white tabular-nums">
                      {formatWeight(row.lb, unit)}
                      <span className="text-xs font-normal text-txt-secondary ml-1">{unit}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEdit(row)}
                      aria-label={`Edit weigh-in for ${longDate(row.date, today)}`}
                      className="w-11 h-11 flex items-center justify-center text-txt-secondary active:text-white"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => { setEditing(null); setConfirmDate(row.date) }}
                      aria-label={`Delete weigh-in for ${longDate(row.date, today)}`}
                      className="w-11 h-11 -mr-2 flex items-center justify-center text-txt-secondary active:text-danger"
                    >
                      <Trash2 size={16} />
                    </button>
                  </li>
                )
              })}
            </ul>
            {history.length > HISTORY_PREVIEW && (
              <button
                type="button"
                onClick={() => setShowAll(!showAll)}
                className="w-full h-11 mt-1 rounded-lg bg-bg-2 text-sm text-txt-secondary flex items-center justify-center gap-1.5"
              >
                {showAll ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                {showAll ? 'Show last 7' : `Show all ${history.length}`}
              </button>
            )}
          </div>
        </>
      )}

      {/* Goal editing is also reachable before the first weigh-in */}
      {!latest && (
        <div className="bg-bg-2 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Target size={16} className="text-success flex-shrink-0" />
              <span className="text-sm text-white font-medium truncate">
                {goalLb > 0
                  ? `Goal ${formatWeight(goalLb, unit)} ${unit} at ${inputValue(lbToUnit(gainLb, unit), 2)} ${unit} a week`
                  : 'No goal weight set'}
              </span>
            </div>
            {!goalOpen && (
              <button
                type="button"
                onClick={openGoal}
                className="h-11 px-2 -my-2 text-sm text-accent flex items-center gap-1.5 flex-shrink-0"
              >
                <Pencil size={14} />
                Edit
              </button>
            )}
          </div>
          {goalOpen && (
            <GoalForm
              unit={unit}
              goalText={goalText}
              gainText={gainText}
              error={goalError}
              onGoal={setGoalText}
              onGain={setGainText}
              onSave={saveGoal}
              onCancel={() => setGoalOpen(false)}
            />
          )}
        </div>
      )}
    </section>
  )
}

function Stat({ label, value, unit, sub }) {
  return (
    <div className="bg-bg-2 rounded-xl px-3 py-2.5 min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-txt-secondary">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span className="text-2xl font-bold text-white tabular-nums">{value}</span>
        {unit && <span className="text-xs text-txt-secondary">{unit}</span>}
      </div>
      <div className="text-[11px] text-txt-muted truncate">{sub}</div>
    </div>
  )
}

function PaceLine({ stats, gainLb, unit, count }) {
  const rate = stats.rate !== null ? `${formatDelta(stats.rate, unit, 2)} ${unit}` : ''
  const target = `${inputValue(lbToUnit(gainLb, unit), 2)} ${unit}`
  let tone = 'text-txt-secondary'
  let Icon = Minus
  let title = ''
  let body = ''

  if (stats.status === 'none') {
    const left = Math.max(1, 7 - stats.span)
    title = 'Not enough data yet'
    body = count < 2
      ? 'Log for 7 days to see your trend.'
      : `Keep logging: ${left} more ${left === 1 ? 'day' : 'days'} until your weekly trend shows.`
  } else if (stats.status === 'on') {
    tone = 'text-success'
    Icon = TrendingUp
    title = 'On pace'
    body = `${rate} a week against a target of ${target}. Keep doing what you are doing.`
  } else if (stats.status === 'slow') {
    tone = 'text-warn'
    Icon = TrendingUp
    title = 'Too slow'
    body = `${rate} a week against a target of ${target}. Try adding about 250 kcal a day.`
  } else if (stats.status === 'losing') {
    tone = 'text-danger'
    Icon = TrendingDown
    title = 'Weight is dropping'
    body = `${rate} a week against a target of ${target}. Try adding about 250 kcal a day and check again in a week.`
  } else {
    tone = 'text-accent'
    Icon = TrendingUp
    title = 'Faster than planned'
    body = `${rate} a week against a target of ${target}. You can ease off a little if you want a leaner gain.`
  }

  return (
    <div className="flex items-start gap-2.5 bg-bg-2 rounded-xl px-3 py-2.5">
      <Icon size={18} className={`${tone} flex-shrink-0 mt-0.5`} />
      <div className="min-w-0">
        <div className={`text-sm font-semibold ${tone}`}>{title}</div>
        <div className="text-sm text-txt-secondary">{body}</div>
      </div>
    </div>
  )
}

function projectionText(stats, count, unit) {
  if (stats.reached) return 'You are at your goal weight. Set a new goal or hold steady.'
  if (stats.rate === null) {
    return count < 2
      ? 'Log for 7 days to see a projected date.'
      : 'Log for a full week to see a projected date.'
  }
  if (stats.projection) {
    const weeks = stats.projection.weeks
    const when = weeks < 1.5 ? 'about a week' : weeks < 9 ? `about ${Math.round(weeks)} weeks` : `about ${Math.round(weeks / 4.345)} months`
    return `At this rate you reach it around ${monthYear(stats.projection.date)} (${when}). Rough estimate.`
  }
  if (stats.rate <= 0) return 'No projected date while your weight is flat or dropping.'
  return `At ${formatDelta(stats.rate, unit, 2)} ${unit} a week the goal is more than 5 years out.`
}

function GoalForm({ unit, goalText, gainText, error, onGoal, onGain, onSave, onCancel }) {
  return (
    <form onSubmit={onSave} className="space-y-2 pt-2 border-t border-bg-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-xs text-txt-secondary">Goal weight ({unit})</span>
          <input
            type="text"
            inputMode="decimal"
            value={goalText}
            onChange={(e) => onGoal(e.target.value)}
            className="mt-1 w-full h-11 bg-bg-3 border border-bg-4 rounded-lg px-3 text-base text-white outline-none focus:border-accent tabular-nums"
          />
        </label>
        <label className="block">
          <span className="text-xs text-txt-secondary">Gain per week ({unit})</span>
          <input
            type="text"
            inputMode="decimal"
            value={gainText}
            onChange={(e) => onGain(e.target.value)}
            className="mt-1 w-full h-11 bg-bg-3 border border-bg-4 rounded-lg px-3 text-base text-white outline-none focus:border-accent tabular-nums"
          />
        </label>
      </div>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="flex-1 h-11 rounded-lg bg-accent text-white text-sm font-semibold">
          Save goal
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 h-11 rounded-lg bg-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
        >
          <X size={14} />
          Cancel
        </button>
      </div>
    </form>
  )
}

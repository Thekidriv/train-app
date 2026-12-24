// Costs: log grocery trips and eating out, and compare against the weekly budget.
import React, { useEffect, useMemo, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Cell,
} from 'recharts'
import { Receipt, ShoppingCart, Utensils, Pencil, Trash2, Plus } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { todayISO, weekOf, addDays, fromISO } from '../../../lib/nutrition/macros'
import {
  weekSpend, weeklySpendSeries, avgCostPerLoggedDay, formatMoney, formatWeekRange,
} from '../../../lib/nutrition/shopping'
import { Sheet, Segmented, EmptyState, BudgetBar, INPUT, parseNum } from './PlanUi'

const KINDS = [
  { id: 'groceries', label: 'Groceries', Icon: ShoppingCart },
  { id: 'eating-out', label: 'Eating out', Icon: Utensils },
]
const SHOWN = 15

function TripFields({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch })
  const eatingOut = value.kind === 'eating-out'
  return (
    <div className="space-y-2">
      <Segmented options={KINDS} value={value.kind} onChange={(kind) => set({ kind })} label="Kind of spend" size="sm" />
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-txt-secondary">$</span>
          <input
            inputMode="decimal"
            value={value.amount}
            onChange={(e) => set({ amount: e.target.value })}
            placeholder="0.00"
            aria-label="Amount in dollars"
            className={`${INPUT} pl-7`}
          />
        </div>
        <input
          type="date"
          value={value.date}
          max={todayISO()}
          onChange={(e) => set({ date: e.target.value || todayISO() })}
          aria-label="Date"
          className={`${INPUT} flex-1 min-w-0`}
        />
      </div>
      <input
        value={value.store}
        onChange={(e) => set({ store: e.target.value })}
        placeholder={eatingOut ? 'Where (optional)' : 'Store (optional)'}
        aria-label={eatingOut ? 'Where' : 'Store'}
        className={INPUT}
      />
      <input
        value={value.note}
        onChange={(e) => set({ note: e.target.value })}
        placeholder="Note (optional)"
        aria-label="Note"
        className={INPUT}
      />
    </div>
  )
}

function blankTrip(kind = 'groceries') {
  return { kind, amount: '', date: todayISO(), store: '', note: '' }
}

function EditTripSheet({ trip, onClose }) {
  const updateGroceryTrip = useNutritionStore((s) => s.updateGroceryTrip)
  const deleteGroceryTrip = useNutritionStore((s) => s.deleteGroceryTrip)
  const [form, setForm] = useState(blankTrip())
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    if (!trip) return
    setConfirm(false)
    setForm({
      kind: trip.kind || 'groceries',
      amount: String(trip.amount ?? ''),
      date: trip.date || todayISO(),
      store: trip.store || '',
      note: trip.note || '',
    })
  }, [trip?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!trip) return null
  const amount = parseNum(form.amount)
  const save = () => {
    if (!(amount > 0)) return
    updateGroceryTrip(trip.id, { ...form, amount, store: form.store.trim(), note: form.note.trim() })
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Edit spend"
      footer={
        <div className="flex gap-2">
          <button
            onClick={() => {
              if (!confirm) { setConfirm(true); return }
              deleteGroceryTrip(trip.id)
              onClose()
            }}
            className="h-11 px-4 rounded-xl bg-bg-2 border border-bg-3 text-danger text-sm font-semibold flex items-center gap-2"
          >
            <Trash2 size={16} /> {confirm ? 'Tap again to delete' : 'Delete'}
          </button>
          <button
            onClick={save}
            disabled={!(amount > 0)}
            className="flex-1 h-11 rounded-xl bg-accent text-white text-sm font-semibold disabled:opacity-40"
          >
            Save
          </button>
        </div>
      }
    >
      <TripFields value={form} onChange={setForm} />
    </Sheet>
  )
}

export default function CostsSection() {
  const trips = useNutritionStore((s) => s.groceryTrips)
  const diary = useNutritionStore((s) => s.diary)
  const budget = useNutritionStore((s) => Number(s.targets.weeklyBudget) || 0)
  const setTargets = useNutritionStore((s) => s.setTargets)
  const addGroceryTrip = useNutritionStore((s) => s.addGroceryTrip)

  const [form, setForm] = useState(blankTrip())
  const [editId, setEditId] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const [budgetDraft, setBudgetDraft] = useState(null) // string while editing

  const today = todayISO()
  const week = useMemo(() => weekOf(today), [today])
  const spent = useMemo(() => weekSpend(trips, week, 'groceries'), [trips, week])
  const eatingOut = useMemo(() => weekSpend(trips, week, 'eating-out'), [trips, week])
  const series = useMemo(() => weeklySpendSeries(trips, today, 8, 'groceries'), [trips, today])
  const hasGroceryHistory = series.some((w) => w.spend > 0)
  const avg8 = useMemo(() => {
    const past = series.slice(0, -1).filter((w) => w.spend > 0)
    return past.length ? past.reduce((a, w) => a + w.spend, 0) / past.length : null
  }, [series])
  const perDay = useMemo(() => avgCostPerLoggedDay(diary, addDays(today, -29)), [diary, today])

  const sorted = useMemo(
    () => [...trips].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [trips]
  )
  const visible = showAll ? sorted : sorted.slice(0, SHOWN)
  const editTrip = trips.find((t) => t.id === editId) || null

  const amount = parseNum(form.amount)
  const submit = (e) => {
    e.preventDefault()
    if (!(amount > 0)) return
    addGroceryTrip({ date: form.date, amount, store: form.store.trim(), note: form.note.trim(), kind: form.kind })
    setForm(blankTrip(form.kind))
  }

  const saveBudget = (e) => {
    e.preventDefault()
    const v = parseNum(budgetDraft)
    if (v >= 0) setTargets({ weeklyBudget: v })
    setBudgetDraft(null)
  }

  const remaining = budget - spent
  const yMax = Math.max(budget, ...series.map((w) => w.spend), 10) * 1.15

  return (
    <>
      {/* This week */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3" aria-label="This week">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs text-txt-secondary">Groceries this week · {formatWeekRange(week)}</div>
            <div className="text-white font-bold text-3xl tabular-nums">
              {formatMoney(spent)}
              {budget > 0 && <span className="text-txt-muted text-base font-semibold"> of {formatMoney(budget, { whole: true })}</span>}
            </div>
          </div>
          {budgetDraft === null && (
            <button
              onClick={() => setBudgetDraft(budget ? String(budget) : '')}
              className="h-11 px-2 -mr-2 -mt-2 text-accent text-sm font-semibold flex items-center gap-1 flex-shrink-0"
            >
              <Pencil size={14} /> Budget
            </button>
          )}
        </div>

        {budgetDraft !== null && (
          <form onSubmit={saveBudget} className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-txt-secondary">$</span>
              <input
                autoFocus
                inputMode="decimal"
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                aria-label="Weekly grocery budget in dollars"
                className={`${INPUT} pl-7`}
              />
            </div>
            <span className="text-sm text-txt-secondary flex-shrink-0">per week</span>
            <button type="submit" className="h-11 px-4 rounded-xl bg-accent text-white text-sm font-semibold">Save</button>
          </form>
        )}

        {budget > 0 ? (
          <>
            <BudgetBar value={spent} max={budget} />
            <p className={`text-sm font-semibold ${remaining < 0 ? 'text-danger' : 'text-success'}`}>
              {remaining < 0 ? `${formatMoney(-remaining)} over budget` : `${formatMoney(remaining)} left this week`}
            </p>
          </>
        ) : (
          <p className="text-sm text-txt-secondary">Set a weekly grocery budget to see what is left.</p>
        )}

        <div className="flex items-center justify-between border-t border-bg-3 pt-3">
          <span className="flex items-center gap-2 text-sm text-txt-secondary">
            <Utensils size={16} /> Eating out this week
          </span>
          <span className="text-white font-semibold tabular-nums">{formatMoney(eatingOut)}</span>
        </div>
        <p className="text-xs text-txt-muted -mt-1">Eating out is tracked on its own and does not count against the grocery budget.</p>
      </section>

      {/* Log */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4" aria-label="Log a spend">
        <h3 className="text-sm font-bold text-white mb-3">Log a spend</h3>
        <form onSubmit={submit} className="space-y-3">
          <TripFields value={form} onChange={setForm} />
          <button
            type="submit"
            disabled={!(amount > 0)}
            className="w-full h-11 rounded-xl bg-accent text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Plus size={16} /> {form.kind === 'eating-out' ? 'Add eating out' : 'Add grocery trip'}
          </button>
        </form>
      </section>

      {/* Last 8 weeks */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4" aria-label="Grocery spend, last 8 weeks">
        <div className="flex items-baseline justify-between mb-2">
          <h3 className="text-sm font-bold text-white">Grocery spend, last 8 weeks</h3>
          {avg8 !== null && <span className="text-xs text-txt-secondary">avg {formatMoney(avg8, { whole: true })} / week</span>}
        </div>
        {!hasGroceryHistory ? (
          <p className="text-sm text-txt-muted py-6 text-center">
            Log a grocery trip and your weekly totals show up here against the budget.
          </p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={series} margin={{ top: 10, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#272727" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#5A5A5A', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  domain={[0, Math.ceil(yMax / 10) * 10]}
                  tick={{ fill: '#5A5A5A', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  contentStyle={{ background: '#161616', border: '1px solid #303030', borderRadius: 8, color: '#fff', fontSize: 12 }}
                  cursor={{ fill: 'rgba(79,134,247,0.06)' }}
                  labelFormatter={(label) => `Week of ${label}`}
                  formatter={(value) => [formatMoney(value), 'Groceries']}
                />
                {budget > 0 && (
                  <ReferenceLine
                    y={budget}
                    stroke="#9B9B9B"
                    strokeDasharray="4 4"
                    label={{ value: `Budget ${formatMoney(budget, { whole: true })}`, position: 'insideTopRight', fill: '#9B9B9B', fontSize: 10 }}
                  />
                )}
                <Bar dataKey="spend" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                  {series.map((w) => (
                    <Cell key={w.weekStart} fill={budget > 0 && w.spend > budget ? '#FF9F0A' : '#4F86F7'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p className="text-xs text-txt-muted mt-1">
              Weeks start on Sunday. {budget > 0 ? 'Orange bars went over budget.' : ''}
            </p>
          </>
        )}
      </section>

      {/* Cost per day from the diary */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4" aria-label="Food cost per day">
        <h3 className="text-sm font-bold text-white">Food cost per logged day</h3>
        {perDay ? (
          <>
            <div className="text-white font-bold text-2xl tabular-nums mt-1">{formatMoney(perDay.avg)}</div>
            <p className="text-xs text-txt-secondary mt-1">
              Average across {perDay.days} {perDay.days === 1 ? 'day' : 'days'} with priced food in your diary over the last 30 days
              {' '}(about {formatMoney(perDay.avg * 7, { whole: true })} a week). Foods without a price are left out.
            </p>
          </>
        ) : (
          <p className="text-sm text-txt-muted mt-1">
            Nothing to average yet. Set prices in the shopping list, then log meals in the diary and the cost of what you eat shows up here.
          </p>
        )}
      </section>

      {/* History */}
      <section aria-label="Logged spends" className="space-y-2">
        <h3 className="text-sm font-bold text-white px-1">Logged spends</h3>
        {sorted.length === 0 ? (
          <EmptyState Icon={Receipt} title="No spends logged yet">
            After a shop, enter the receipt total above. It takes a few seconds and keeps the budget honest.
          </EmptyState>
        ) : (
          <>
            <ul className="bg-bg-1 border border-bg-3 rounded-2xl divide-y divide-bg-3 overflow-hidden">
              {visible.map((t) => {
                const out = t.kind === 'eating-out'
                const Icon = out ? Utensils : ShoppingCart
                const date = fromISO(t.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
                return (
                  <li key={t.id}>
                    <button
                      onClick={() => setEditId(t.id)}
                      aria-label={`Edit ${out ? 'eating out' : 'grocery trip'} on ${date}, ${formatMoney(t.amount)}`}
                      className="w-full min-h-[56px] px-4 py-2 flex items-center gap-3 text-left active:bg-bg-2"
                    >
                      <span className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${out ? 'bg-warn/15 text-warn' : 'bg-accent/15 text-accent'}`}>
                        <Icon size={16} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold text-white truncate">
                          {t.store || (out ? 'Eating out' : 'Groceries')}
                        </span>
                        <span className="block text-xs text-txt-secondary truncate">
                          {date}{t.note ? ` · ${t.note}` : ''}
                        </span>
                      </span>
                      <span className="text-white font-semibold tabular-nums flex-shrink-0">{formatMoney(t.amount)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {sorted.length > SHOWN && (
              <button
                onClick={() => setShowAll((v) => !v)}
                className="w-full h-11 text-sm font-semibold text-accent"
              >
                {showAll ? 'Show fewer' : `Show all ${sorted.length}`}
              </button>
            )}
          </>
        )}
      </section>

      <EditTripSheet trip={editTrip} onClose={() => setEditId(null)} />
    </>
  )
}

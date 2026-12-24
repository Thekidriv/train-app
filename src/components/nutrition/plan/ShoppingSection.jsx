// Shopping list for the selected week: derived from the plan, plus hand-added extras.
import React, { useMemo, useState } from 'react'
import { Check, ClipboardCopy, Share2, Plus, Trash2, Pencil, ShoppingBasket, Tag } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import {
  buildShoppingList, planItemsForWeek, hasPrice, formatGrams, formatMoney,
  formatWeekRange, shoppingListText,
} from '../../../lib/nutrition/shopping'
import { EmptyState, INPUT, parseNum } from './PlanUi'

function Tick({ checked, onClick, label }) {
  return (
    <button
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className="w-11 h-11 flex items-center justify-center flex-shrink-0"
    >
      <span
        className={`w-6 h-6 rounded-md border-2 flex items-center justify-center ${
          checked ? 'bg-success border-success text-black' : 'border-bg-5 text-transparent'
        }`}
      >
        <Check size={14} strokeWidth={3} />
      </span>
    </button>
  )
}

/** Inline "$ buys g" editor for one food's price. */
function PriceEditor({ row, price, onDone }) {
  const setPrice = useNutritionStore((s) => s.setPrice)
  const clearPrice = useNutritionStore((s) => s.clearPrice)
  const unit = row.food?.servingUnit === 'ml' ? 'ml' : 'g'
  const [amount, setAmount] = useState(price?.amount ? String(price.amount) : '')
  const [grams, setGrams] = useState(price?.grams ? String(price.grams) : '')
  const a = parseNum(amount)
  const g = parseNum(grams)
  const valid = a > 0 && g > 0

  const save = (e) => {
    e.preventDefault()
    if (!valid) return
    setPrice(row.food, { amount: a, grams: g })
    onDone()
  }

  return (
    <form onSubmit={save} className="px-3 pb-3 pl-12 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-txt-secondary text-base">$</span>
        <input
          autoFocus
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="4.99"
          aria-label={`Price paid for ${row.name} in dollars`}
          className={`${INPUT} flex-1 min-w-0`}
        />
        <span className="text-txt-secondary text-sm flex-shrink-0">buys</span>
        <input
          inputMode="decimal"
          value={grams}
          onChange={(e) => setGrams(e.target.value)}
          placeholder="1000"
          aria-label={`Amount that price buys in ${unit}`}
          className={`${INPUT} flex-1 min-w-0`}
        />
        <span className="text-txt-secondary text-sm flex-shrink-0">{unit}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={!valid}
          className="h-11 px-4 rounded-xl bg-accent text-white text-sm font-semibold disabled:opacity-40"
        >
          Save price
        </button>
        <button type="button" onClick={onDone} className="h-11 px-3 text-sm font-semibold text-txt-secondary">
          Cancel
        </button>
        {hasPrice(price) && (
          <button
            type="button"
            onClick={() => { clearPrice(row.food); onDone() }}
            className="h-11 px-3 text-sm font-semibold text-danger ml-auto"
          >
            Clear
          </button>
        )}
      </div>
      {valid && (
        <p className="text-xs text-txt-secondary">
          {formatGrams(row.grams, unit)} for this week comes to {formatMoney((a / g) * row.grams)}.
        </p>
      )}
    </form>
  )
}

function ExtraForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [name, setName] = useState(initial?.name || '')
  const [qty, setQty] = useState(initial?.qty || '')
  const [price, setPrice] = useState(initial?.price ? String(initial.price) : '')
  const valid = name.trim().length > 0

  const submit = (e) => {
    e.preventDefault()
    if (!valid) return
    onSubmit({ name: name.trim(), qty: qty.trim(), price: parseNum(price) })
    if (!initial) { setName(''); setQty(''); setPrice('') }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Item, e.g. paper towels"
        aria-label="Item name"
        className={INPUT}
      />
      <div className="flex gap-2">
        <input
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          placeholder="Amount (optional)"
          aria-label="Amount"
          className={`${INPUT} flex-1 min-w-0`}
        />
        <input
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="$ (optional)"
          aria-label="Estimated price in dollars"
          className={`${INPUT} !w-28 flex-shrink-0`}
        />
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!valid}
          className="h-11 px-4 rounded-xl bg-accent text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-40"
        >
          {!initial && <Plus size={16} />} {submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="h-11 px-3 text-sm font-semibold text-txt-secondary">
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

export default function ShoppingSection({ weekDates, onGoWeek }) {
  const weekStart = weekDates[0]
  const plan = useNutritionStore((s) => s.plan)
  const recipes = useNutritionStore((s) => s.recipes)
  const prices = useNutritionStore((s) => s.prices)
  const checked = useNutritionStore((s) => s.shoppingChecked)
  const allExtras = useNutritionStore((s) => s.shoppingExtras)
  const toggleShoppingChecked = useNutritionStore((s) => s.toggleShoppingChecked)
  const addShoppingExtra = useNutritionStore((s) => s.addShoppingExtra)
  const updateShoppingExtra = useNutritionStore((s) => s.updateShoppingExtra)
  const deleteShoppingExtra = useNutritionStore((s) => s.deleteShoppingExtra)

  const [priceKey, setPriceKey] = useState(null)
  const [editExtraId, setEditExtraId] = useState(null)
  const [status, setStatus] = useState('')

  const list = useMemo(
    () => buildShoppingList(planItemsForWeek(plan, weekDates), recipes, prices),
    [plan, weekDates, recipes, prices]
  )
  const extras = useMemo(() => allExtras.filter((x) => x.weekStart === weekStart), [allExtras, weekStart])

  const sums = useMemo(() => {
    let total = 0
    let got = 0
    let ticked = 0
    let unpriced = 0
    for (const row of list) {
      total += row.cost
      if (!hasPrice(prices[row.key])) unpriced += 1
      if (checked[`${weekStart}|${row.key}`]) { got += row.cost; ticked += 1 }
    }
    for (const x of extras) {
      const p = Number(x.price) || 0
      total += p
      if (x.checked) { got += p; ticked += 1 }
    }
    return { total, got, remaining: total - got, ticked, count: list.length + extras.length, unpriced }
  }, [list, extras, checked, prices, weekStart])

  const text = () =>
    shoppingListText({ list, extras, checked, weekStart, title: `Shopping list, ${formatWeekRange(weekDates)}` })

  const flash = (msg) => {
    setStatus(msg)
    window.setTimeout(() => setStatus(''), 2500)
  }

  const copyList = async () => {
    const t = text()
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(t)
      } else {
        const ta = document.createElement('textarea')
        ta.value = t
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        if (!ok) throw new Error('copy failed')
      }
      flash('List copied.')
    } catch {
      flash('Could not copy the list on this device.')
    }
  }

  const shareList = async () => {
    try {
      await navigator.share({ title: 'Shopping list', text: text() })
    } catch {
      // Dismissing the share sheet is not an error worth reporting.
    }
  }

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const nothing = list.length === 0 && extras.length === 0

  return (
    <>
      {/* Totals */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3" aria-label="Shopping totals">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-xs text-txt-secondary">Estimated</div>
            <div className="text-white font-bold text-lg tabular-nums">{formatMoney(sums.total)}</div>
          </div>
          <div>
            <div className="text-xs text-txt-secondary">In the cart</div>
            <div className="text-success font-bold text-lg tabular-nums">{formatMoney(sums.got)}</div>
          </div>
          <div>
            <div className="text-xs text-txt-secondary">Still to buy</div>
            <div className="text-white font-bold text-lg tabular-nums">{formatMoney(sums.remaining)}</div>
          </div>
        </div>
        <p className="text-xs text-txt-secondary text-center">
          {sums.ticked} of {sums.count} items ticked
          {sums.unpriced > 0 ? ` · ${sums.unpriced} without a price, not counted` : ''}
        </p>
        <div className="flex gap-2">
          <button
            onClick={copyList}
            disabled={nothing}
            className="flex-1 h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <ClipboardCopy size={16} /> Copy list
          </button>
          {canShare && (
            <button
              onClick={shareList}
              disabled={nothing}
              className="flex-1 h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Share2 size={16} /> Share
            </button>
          )}
        </div>
        {status && <p className="text-xs text-txt-secondary text-center" role="status">{status}</p>}
      </section>

      {/* From the plan */}
      {list.length === 0 ? (
        <EmptyState Icon={ShoppingBasket} title="No ingredients yet" action="Plan the week" onAction={onGoWeek}>
          Plan meals for this week and every ingredient lands here, added up across recipes.
        </EmptyState>
      ) : (
        <section aria-label="Ingredients from the plan" className="space-y-2">
          {sums.unpriced === list.length && (
            <div className="bg-bg-1 border border-bg-3 rounded-2xl p-4 flex gap-3">
              <Tag size={18} className="text-accent flex-shrink-0 mt-0.5" />
              <p className="text-sm text-txt-secondary">
                <span className="text-white font-semibold">No prices yet.</span> Tap "Set price" on an item and enter what you
                paid and how much you got, like $4.99 buys 1000 g. Prices are remembered for every week and recipe.
              </p>
            </div>
          )}
          <ul className="bg-bg-1 border border-bg-3 rounded-2xl divide-y divide-bg-3 overflow-hidden">
            {list.map((row) => {
              const id = `${weekStart}|${row.key}`
              const isChecked = !!checked[id]
              const price = prices[row.key]
              const priced = hasPrice(price)
              const editing = priceKey === row.key
              return (
                <li key={row.key}>
                  <div className="flex items-center gap-1 pl-1 pr-3 py-1">
                    <Tick
                      checked={isChecked}
                      onClick={() => toggleShoppingChecked(id)}
                      label={`${row.name}, ${formatGrams(row.grams, row.food?.servingUnit)}`}
                    />
                    <div className="flex-1 min-w-0 py-1">
                      <div className={`text-sm font-semibold truncate ${isChecked ? 'text-txt-secondary line-through' : 'text-white'}`}>
                        {row.name}
                      </div>
                      <div className="text-xs text-txt-muted truncate">{row.recipes.join(', ')}</div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className={`text-sm font-semibold tabular-nums ${isChecked ? 'text-txt-secondary' : 'text-white'}`}>
                        {formatGrams(row.grams, row.food?.servingUnit)}
                      </div>
                      <button
                        onClick={() => setPriceKey(editing ? null : row.key)}
                        aria-expanded={editing}
                        className={`min-h-[28px] text-xs font-semibold tabular-nums ${priced ? 'text-txt-secondary' : 'text-accent'}`}
                      >
                        {priced ? formatMoney(row.cost) : 'Set price'}
                      </button>
                    </div>
                  </div>
                  {editing && <PriceEditor row={row} price={price} onDone={() => setPriceKey(null)} />}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* Extras */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3" aria-label="Extras">
        <div>
          <h3 className="text-sm font-bold text-white">Extras</h3>
          <p className="text-xs text-txt-secondary">Anything not in a recipe: snacks, coffee, household.</p>
        </div>
        {extras.length === 0 ? (
          <p className="text-sm text-txt-muted">Nothing added by hand for this week. Add an item below.</p>
        ) : (
          <ul className="divide-y divide-bg-3 border border-bg-3 rounded-xl overflow-hidden">
            {extras.map((x) =>
              editExtraId === x.id ? (
                <li key={x.id} className="p-3 bg-bg-2">
                  <ExtraForm
                    initial={x}
                    submitLabel="Save"
                    onSubmit={(v) => { updateShoppingExtra(x.id, v); setEditExtraId(null) }}
                    onCancel={() => setEditExtraId(null)}
                  />
                </li>
              ) : (
                <li key={x.id} className="flex items-center gap-1 pl-1 bg-bg-2">
                  <Tick
                    checked={!!x.checked}
                    onClick={() => updateShoppingExtra(x.id, { checked: !x.checked })}
                    label={x.name}
                  />
                  <div className="flex-1 min-w-0 py-2">
                    <div className={`text-sm font-semibold truncate ${x.checked ? 'text-txt-secondary line-through' : 'text-white'}`}>
                      {x.name}
                    </div>
                    {(x.qty || Number(x.price) > 0) && (
                      <div className="text-xs text-txt-muted truncate">
                        {[x.qty, Number(x.price) > 0 ? formatMoney(x.price) : ''].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => setEditExtraId(x.id)}
                    aria-label={`Edit ${x.name}`}
                    className="w-11 h-11 flex items-center justify-center text-txt-secondary"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    onClick={() => deleteShoppingExtra(x.id)}
                    aria-label={`Delete ${x.name}`}
                    className="w-11 h-11 flex items-center justify-center text-danger"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              )
            )}
          </ul>
        )}
        <ExtraForm submitLabel="Add item" onSubmit={(v) => addShoppingExtra({ ...v, weekStart })} />
      </section>
    </>
  )
}

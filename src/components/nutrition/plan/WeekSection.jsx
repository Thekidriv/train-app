// Week plan: a summary, then one card per day with its planned meals.
import React, { useMemo, useState } from 'react'
import { Plus, Check, Pencil, Copy, Users, ChefHat, CalendarPlus, Trash2, ShoppingCart } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { MEALS, recipeTotals, fromISO, addDays, todayISO } from '../../../lib/nutrition/macros'
import {
  buildShoppingList, planItemsForWeek, shoppingTotals, formatMoney,
} from '../../../lib/nutrition/shopping'
import { EmptyState, BudgetBar } from './PlanUi'
import { AddPlanSheet, EditPlanSheet } from './PlanItemSheets'

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MEAL_ORDER = Object.fromEntries(MEALS.map((m, i) => [m.id, i]))
const MEAL_LABEL = Object.fromEntries(MEALS.map((m) => [m.id, m.label]))

function fmtPortions(p) {
  const n = Number(p) || 0
  return `${Math.round(n * 100) / 100} ${n === 1 ? 'portion' : 'portions'}`
}

export default function WeekSection({ weekDates, onGoShopping }) {
  const plan = useNutritionStore((s) => s.plan)
  const recipes = useNutritionStore((s) => s.recipes)
  const prices = useNutritionStore((s) => s.prices)
  const budget = useNutritionStore((s) => Number(s.targets.weeklyBudget) || 0)
  const addPlanItem = useNutritionStore((s) => s.addPlanItem)
  const updatePlanItem = useNutritionStore((s) => s.updatePlanItem)
  const deletePlanItem = useNutritionStore((s) => s.deletePlanItem)
  const openRecipe = useNutritionStore((s) => s.openRecipe)
  const setTab = useNutritionStore((s) => s.setTab)

  const [addDate, setAddDate] = useState(null)
  const [editId, setEditId] = useState(null)
  const [notice, setNotice] = useState('')

  const today = todayISO()
  const weekItems = useMemo(() => planItemsForWeek(plan, weekDates), [plan, weekDates])
  const recipeById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])
  const totalsById = useMemo(() => {
    const m = new Map()
    for (const r of recipes) m.set(r.id, recipeTotals(r, prices))
    return m
  }, [recipes, prices])

  const list = useMemo(() => buildShoppingList(weekItems, recipes, prices), [weekItems, recipes, prices])
  const totals = useMemo(() => shoppingTotals(list, prices), [list, prices])
  const dinners = useMemo(
    () => new Set(weekItems.filter((p) => p.meal === 'dinner' && recipeById.has(p.recipeId)).map((p) => p.date)).size,
    [weekItems, recipeById]
  )

  const lastWeekDates = useMemo(() => weekDates.map((d) => addDays(d, -7)), [weekDates])
  const lastWeekItems = useMemo(
    () => planItemsForWeek(plan, lastWeekDates).filter((p) => recipeById.has(p.recipeId)),
    [plan, lastWeekDates, recipeById]
  )

  const copyLastWeek = () => {
    let added = 0
    for (const p of lastWeekItems) {
      const date = addDays(p.date, 7)
      const exists = weekItems.some((w) => w.date === date && w.meal === p.meal && w.recipeId === p.recipeId)
      if (exists) continue
      addPlanItem({ date, meal: p.meal, recipeId: p.recipeId, portions: p.portions, shared: p.shared })
      added += 1
    }
    setNotice(
      added
        ? `Copied ${added} ${added === 1 ? 'meal' : 'meals'} from last week.`
        : lastWeekItems.length
          ? 'Everything from last week is already here.'
          : 'Last week has nothing planned to copy.'
    )
  }

  const itemsByDate = useMemo(() => {
    const m = new Map(weekDates.map((d) => [d, []]))
    for (const p of weekItems) m.get(p.date)?.push(p)
    for (const arr of m.values()) arr.sort((a, b) => (MEAL_ORDER[a.meal] ?? 9) - (MEAL_ORDER[b.meal] ?? 9))
    return m
  }, [weekItems, weekDates])

  // A shared dinner with more than two portions leaves lunch for the next day.
  const leftoversFor = (iso) => {
    const prev = addDays(iso, -1)
    return plan
      .filter((p) => p.date === prev && p.meal === 'dinner' && p.shared && Number(p.portions) > 2 && recipeById.has(p.recipeId))
      .map((p) => recipeById.get(p.recipeId).name)
  }

  const over = budget > 0 && totals.total > budget

  return (
    <>
      {/* Week summary */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3" aria-label="Week summary">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-xs text-txt-secondary">Dinners planned</div>
            <div className="text-white font-bold text-2xl tabular-nums">
              {dinners}
              <span className="text-txt-muted text-base font-semibold"> / 7</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-txt-secondary">Estimated ingredients</div>
            <div className={`font-bold text-2xl tabular-nums ${over ? 'text-danger' : 'text-white'}`}>
              {formatMoney(totals.total)}
              {budget > 0 && <span className="text-txt-muted text-base font-semibold"> / {formatMoney(budget, { whole: true })}</span>}
            </div>
          </div>
        </div>
        {budget > 0 && <BudgetBar value={totals.total} max={budget} />}
        {list.length > 0 && totals.unpriced > 0 && (
          <button
            onClick={onGoShopping}
            className="w-full min-h-[44px] rounded-xl bg-warn/10 border border-warn/30 px-3 py-2 text-left text-sm text-warn flex items-center gap-2"
          >
            <ShoppingCart size={16} className="flex-shrink-0" />
            <span className="flex-1">
              {totals.unpriced} of {list.length} ingredients {totals.unpriced === 1 ? 'has' : 'have'} no price yet, so the estimate runs low. Set prices in the shopping list.
            </span>
          </button>
        )}
        {list.length > 0 && totals.unpriced === 0 && (
          <p className="text-xs text-txt-secondary">
            {budget > 0
              ? over
                ? `${formatMoney(totals.total - budget)} over your weekly budget.`
                : `${formatMoney(budget - totals.total)} of the weekly budget left for everything else.`
              : 'Set a weekly budget under Costs to compare.'}
          </p>
        )}
        <div className="flex gap-2">
          <button
            onClick={copyLastWeek}
            className="flex-1 h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Copy size={16} /> Copy last week
          </button>
          <button
            onClick={onGoShopping}
            disabled={list.length === 0}
            className="flex-1 h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <ShoppingCart size={16} /> Shopping list
          </button>
        </div>
        {notice && <p className="text-xs text-txt-secondary" role="status">{notice}</p>}
      </section>

      {recipes.length === 0 ? (
        <EmptyState Icon={ChefHat} title="No recipes yet" action="Go to recipes" onAction={() => setTab('recipes')}>
          The plan is built from your recipes. Add a few dinners you cook, then plan the week here.
        </EmptyState>
      ) : weekItems.length === 0 ? (
        <EmptyState
          Icon={CalendarPlus}
          title="Nothing planned this week"
          action="Plan a dinner"
          onAction={() => setAddDate(weekDates.includes(today) ? today : weekDates[0])}
        >
          Pick dinners for the week and the shopping list and cost estimate build themselves. A dinner for two makes enough for the next day's lunch.
        </EmptyState>
      ) : null}

      {/* Days */}
      {recipes.length > 0 && (
        <div className="space-y-3">
          {weekDates.map((iso) => {
            const d = fromISO(iso)
            const items = itemsByDate.get(iso) || []
            const isToday = iso === today
            const hasLunch = items.some((p) => p.meal === 'lunch')
            const leftovers = hasLunch ? [] : leftoversFor(iso)
            return (
              <section
                key={iso}
                className={`bg-bg-1 border rounded-2xl overflow-hidden ${isToday ? 'border-accent/60' : 'border-bg-3'}`}
                aria-label={DAY[d.getDay()]}
              >
                <div className="flex items-center justify-between pl-4 pr-1">
                  <h3 className="text-sm font-bold text-white">
                    {DAY[d.getDay()]}
                    <span className="text-txt-muted font-semibold"> {d.getMonth() + 1}/{d.getDate()}</span>
                    {isToday && <span className="ml-2 text-[10px] font-bold uppercase text-accent">Today</span>}
                  </h3>
                  <button
                    onClick={() => setAddDate(iso)}
                    aria-label={`Add a meal on ${DAY[d.getDay()]}`}
                    className="h-11 px-3 flex items-center gap-1 text-accent text-sm font-semibold"
                  >
                    <Plus size={16} /> Add
                  </button>
                </div>

                {items.length === 0 && leftovers.length === 0 && (
                  <p className="px-4 pb-3 -mt-1 text-xs text-txt-muted">Nothing planned</p>
                )}

                {leftovers.length > 0 && (
                  <p className="px-4 pb-2 -mt-1 text-xs text-txt-secondary">
                    Lunch: leftovers from {leftovers.join(', ')}
                  </p>
                )}

                {items.length > 0 && (
                  <ul className="divide-y divide-bg-3 border-t border-bg-3">
                    {items.map((p) => {
                      const recipe = recipeById.get(p.recipeId)
                      const t = totalsById.get(p.recipeId)
                      if (!recipe) {
                        return (
                          <li key={p.id} className="flex items-center gap-2 pl-4 pr-1 min-h-[52px]">
                            <span className="flex-1 text-sm text-txt-secondary">This recipe was deleted</span>
                            <button
                              onClick={() => deletePlanItem(p.id)}
                              aria-label="Remove from plan"
                              className="w-11 h-11 flex items-center justify-center text-danger"
                            >
                              <Trash2 size={18} />
                            </button>
                          </li>
                        )
                      }
                      return (
                        <li key={p.id} className="flex items-center gap-1 pl-2 pr-1 py-1">
                          <button
                            role="checkbox"
                            aria-checked={!!p.done}
                            aria-label={`Mark ${recipe.name} as cooked`}
                            onClick={() => updatePlanItem(p.id, { done: !p.done })}
                            className="w-11 h-11 flex items-center justify-center flex-shrink-0"
                          >
                            <span
                              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                                p.done ? 'bg-success border-success text-black' : 'border-bg-5 text-transparent'
                              }`}
                            >
                              <Check size={14} strokeWidth={3} />
                            </span>
                          </button>
                          <div className="flex-1 min-w-0 py-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <button
                                onClick={() => openRecipe(recipe.id)}
                                className={`text-left text-sm font-semibold truncate underline-offset-2 hover:underline ${
                                  p.done ? 'text-txt-secondary line-through' : 'text-white'
                                }`}
                              >
                                {recipe.name}
                              </button>
                              {p.shared && (
                                <span className="flex-shrink-0 inline-flex items-center gap-1 text-[10px] font-bold uppercase text-accent bg-accent/15 rounded-full px-2 py-0.5">
                                  <Users size={10} /> For two
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-txt-secondary truncate">
                              {MEAL_LABEL[p.meal] || p.meal} · {fmtPortions(p.portions)} · {Math.round(t.perServing.kcal)} kcal
                              {t.cost > 0 ? ` · ${formatMoney(t.costPerServing)}` : ''} each
                            </div>
                          </div>
                          <button
                            onClick={() => setEditId(p.id)}
                            aria-label={`Edit ${recipe.name}`}
                            className="w-11 h-11 flex items-center justify-center text-txt-secondary flex-shrink-0"
                          >
                            <Pencil size={16} />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      )}

      <AddPlanSheet
        open={!!addDate}
        date={addDate || weekDates[0]}
        weekDates={weekDates}
        onClose={() => setAddDate(null)}
      />
      <EditPlanSheet itemId={editId} onClose={() => setEditId(null)} />
    </>
  )
}

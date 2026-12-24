// Bottom sheets for the week plan: choose a recipe to add, and edit a planned meal.
import React, { useEffect, useMemo, useState } from 'react'
import { Search, ChefHat, Trash2, Check, Users, ExternalLink } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { MEALS, recipeTotals, fromISO } from '../../../lib/nutrition/macros'
import { formatMoney } from '../../../lib/nutrition/shopping'
import { Sheet, Segmented, Stepper, EmptyState, INPUT } from './PlanUi'

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MEAL_OPTIONS = MEALS.map((m) => ({ id: m.id, label: m.label }))

function SharedToggle({ shared, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={shared}
      onClick={() => onChange(!shared)}
      className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl border px-3 py-2 text-left ${
        shared ? 'border-accent bg-accent/10' : 'border-bg-3 bg-bg-2'
      }`}
    >
      <Users size={18} className={shared ? 'text-accent' : 'text-txt-secondary'} />
      <span className="flex-1">
        <span className="block text-sm font-semibold text-white">Cooking for two</span>
        <span className="block text-xs text-txt-secondary">Extra goes to the next day's lunch</span>
      </span>
      <span
        className={`w-6 h-6 rounded-md border flex items-center justify-center ${
          shared ? 'bg-accent border-accent text-white' : 'border-bg-5 text-transparent'
        }`}
      >
        <Check size={16} />
      </span>
    </button>
  )
}

/** Choose a recipe and add it to a day and meal. */
export function AddPlanSheet({ open, onClose, date, weekDates }) {
  const recipes = useNutritionStore((s) => s.recipes)
  const prices = useNutritionStore((s) => s.prices)
  const sharedPortions = useNutritionStore((s) => s.prefs.sharedPortions) || 2.5
  const addPlanItem = useNutritionStore((s) => s.addPlanItem)
  const setTab = useNutritionStore((s) => s.setTab)

  const [day, setDay] = useState(date)
  const [meal, setMeal] = useState('dinner')
  const [shared, setShared] = useState(true)
  const [portions, setPortions] = useState(sharedPortions)
  const [query, setQuery] = useState('')

  // Reset each time the sheet opens: dinners default to cooking for two.
  useEffect(() => {
    if (!open) return
    setDay(date)
    setMeal('dinner')
    setShared(true)
    setPortions(sharedPortions)
    setQuery('')
  }, [open, date, sharedPortions])

  const changeMeal = (m) => {
    setMeal(m)
    const s = m === 'dinner'
    setShared(s)
    setPortions(s ? sharedPortions : 1)
  }
  const changeShared = (s) => {
    setShared(s)
    setPortions(s ? sharedPortions : 1)
  }

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return recipes
      .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.tags || []).some((t) => String(t).toLowerCase().includes(q)))
      .map((r) => ({ recipe: r, totals: recipeTotals(r, prices) }))
      .sort((a, b) => a.recipe.name.localeCompare(b.recipe.name))
  }, [recipes, prices, query])

  const pick = (recipe) => {
    addPlanItem({ date: day, meal, recipeId: recipe.id, portions, shared })
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add to plan">
      {recipes.length === 0 ? (
        <EmptyState
          Icon={ChefHat}
          title="No recipes yet"
          action="Go to recipes"
          onAction={() => { onClose(); setTab('recipes') }}
        >
          The plan is built from your recipes. Add one first, then come back to plan the week.
        </EmptyState>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-1" role="radiogroup" aria-label="Day">
            {weekDates.map((iso) => {
              const d = fromISO(iso)
              const active = iso === day
              return (
                <button
                  key={iso}
                  role="radio"
                  aria-checked={active}
                  onClick={() => setDay(iso)}
                  className={`flex-1 h-12 rounded-xl flex flex-col items-center justify-center ${
                    active ? 'bg-accent text-white' : 'bg-bg-2 text-txt-secondary'
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase">{DAY[d.getDay()]}</span>
                  <span className="text-sm font-bold">{d.getDate()}</span>
                </button>
              )
            })}
          </div>

          <Segmented options={MEAL_OPTIONS} value={meal} onChange={changeMeal} label="Meal" size="sm" />

          <SharedToggle shared={shared} onChange={changeShared} />

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-white">Portions to cook</div>
              <div className="text-xs text-txt-secondary">The shopping list scales to this</div>
            </div>
            <Stepper value={portions} onChange={setPortions} label="Portions" />
          </div>

          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search recipes"
              aria-label="Search recipes"
              className={`${INPUT} pl-9`}
            />
          </div>

          {rows.length === 0 ? (
            <p className="text-sm text-txt-secondary text-center py-6">
              No recipe matches "{query.trim()}". Try a shorter search.
            </p>
          ) : (
            <ul className="divide-y divide-bg-3 border border-bg-3 rounded-xl overflow-hidden">
              {rows.map(({ recipe, totals }) => (
                <li key={recipe.id}>
                  <button
                    onClick={() => pick(recipe)}
                    className="w-full min-h-[52px] px-3 py-2 flex items-center gap-3 text-left bg-bg-2 active:bg-bg-3"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block text-white text-sm font-semibold truncate">{recipe.name}</span>
                      <span className="block text-xs text-txt-secondary">
                        {Math.round(totals.perServing.kcal)} kcal · {Math.round(totals.perServing.protein)} g protein
                        {totals.cost > 0 ? ` · ${formatMoney(totals.costPerServing)}` : ''} per portion
                      </span>
                    </span>
                    <span className="text-accent text-sm font-semibold flex-shrink-0">Add</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  )
}

/** Edit one planned meal. Changes save as you make them. */
export function EditPlanSheet({ itemId, onClose }) {
  const item = useNutritionStore((s) => s.plan.find((p) => p.id === itemId) || null)
  const recipe = useNutritionStore((s) => (item ? s.recipes.find((r) => r.id === item.recipeId) || null : null))
  const prices = useNutritionStore((s) => s.prices)
  const sharedPortions = useNutritionStore((s) => s.prefs.sharedPortions) || 2.5
  const updatePlanItem = useNutritionStore((s) => s.updatePlanItem)
  const deletePlanItem = useNutritionStore((s) => s.deletePlanItem)
  const openRecipe = useNutritionStore((s) => s.openRecipe)

  const open = !!item
  const totals = useMemo(() => (recipe ? recipeTotals(recipe, prices) : null), [recipe, prices])
  if (!open) return null

  const portions = Number(item.portions) > 0 ? Number(item.portions) : 1
  const dateLabel = fromISO(item.date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={recipe ? recipe.name : 'Recipe removed'}
      footer={
        <div className="flex gap-2">
          <button
            onClick={() => { deletePlanItem(item.id); onClose() }}
            className="h-11 px-4 rounded-xl bg-bg-2 border border-bg-3 text-danger text-sm font-semibold flex items-center gap-2"
          >
            <Trash2 size={16} /> Remove
          </button>
          <button onClick={onClose} className="flex-1 h-11 rounded-xl bg-accent text-white text-sm font-semibold">
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-txt-secondary">{dateLabel}</p>

        <Segmented
          options={MEAL_OPTIONS}
          value={item.meal}
          onChange={(meal) => updatePlanItem(item.id, { meal })}
          label="Meal"
          size="sm"
        />

        <SharedToggle
          shared={!!item.shared}
          onChange={(shared) => updatePlanItem(item.id, { shared, portions: shared ? sharedPortions : 1 })}
        />

        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-white">Portions to cook</div>
            {totals && (
              <div className="text-xs text-txt-secondary">
                {Math.round(totals.perServing.kcal * portions)} kcal in the pot
                {totals.cost > 0 ? ` · ${formatMoney(totals.costPerServing * portions)}` : ''}
              </div>
            )}
          </div>
          <Stepper value={portions} onChange={(v) => updatePlanItem(item.id, { portions: v })} label="Portions" />
        </div>

        <button
          role="switch"
          aria-checked={!!item.done}
          onClick={() => updatePlanItem(item.id, { done: !item.done })}
          className={`w-full h-11 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 ${
            item.done ? 'border-success text-success bg-success/10' : 'border-bg-3 bg-bg-2 text-white'
          }`}
        >
          <Check size={16} /> {item.done ? 'Cooked' : 'Mark as cooked'}
        </button>

        {recipe && (
          <button
            onClick={() => { onClose(); openRecipe(recipe.id) }}
            className="w-full h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <ExternalLink size={16} /> Open recipe
          </button>
        )}
      </div>
    </Sheet>
  )
}

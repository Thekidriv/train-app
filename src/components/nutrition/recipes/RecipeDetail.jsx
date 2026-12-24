// src/components/nutrition/recipes/RecipeDetail.jsx
// One recipe: nutrition, cost, a portions scaler, ingredients, steps, and
// the actions (log, plan, edit, duplicate, delete).

import React, { useMemo, useState } from 'react'
import {
  ArrowLeft, BookOpenCheck, CalendarPlus, Pencil, Copy, Trash2, ExternalLink, Users,
} from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { recipeTotals, foodKey, costFor, todayISO, MEALS } from '../../../lib/nutrition/macros'
import { deleteImage } from '../../../lib/nutrition/imageStore'
import StoredImage from '../shared/StoredImage'
import {
  Sheet, MacroTiles, MacroLine, Chip, MealChips, Stepper, PrimaryButton,
  inputCls, labelCls, parseNum, fmtMoney, fmtAmount, fmtCount, safeUrl, hostOf, splitSteps,
} from './recipeUi'

const PORTION_PRESETS = [1, 2, 2.5, 4]

function mealLabel(id) {
  return MEALS.find((m) => m.id === id)?.label || id
}

export default function RecipeDetail({ recipe, onBack, onEdit, onOpen, notify }) {
  const prices = useNutritionStore((s) => s.prices)
  const prefs = useNutritionStore((s) => s.prefs)
  const diaryDate = useNutritionStore((s) => s.diaryDate)
  const recipes = useNutritionStore((s) => s.recipes)
  const logRecipe = useNutritionStore((s) => s.logRecipe)
  const addPlanItem = useNutritionStore((s) => s.addPlanItem)
  const saveRecipe = useNutritionStore((s) => s.saveRecipe)
  const deleteRecipe = useNutritionStore((s) => s.deleteRecipe)

  const servings = Number(recipe.servings) > 0 ? Number(recipe.servings) : 1
  const totals = useMemo(() => recipeTotals(recipe, prices), [recipe, prices])
  const ingredients = recipe.ingredients || []
  const pricedCount = ingredients.filter((i) => costFor(prices[foodKey(i.food)], i.grams) > 0).length

  // Portions scaler: display only, never written back to the recipe.
  const [portions, setPortions] = useState(servings)
  const [customOpen, setCustomOpen] = useState(!PORTION_PRESETS.includes(servings))
  const [customText, setCustomText] = useState(fmtCount(servings))
  const factor = portions / servings
  const scaled = Math.abs(factor - 1) > 0.001

  const [sheet, setSheet] = useState(null) // 'log' | 'plan' | 'delete' | null

  // Log to diary
  const [logDate, setLogDate] = useState(diaryDate || todayISO())
  const [logMeal, setLogMeal] = useState('dinner')
  const [logServings, setLogServings] = useState(1)

  // Add to plan
  const sharedPortions = Number(prefs?.sharedPortions) > 0 ? Number(prefs.sharedPortions) : 2.5
  const [planDate, setPlanDate] = useState(diaryDate || todayISO())
  const [planMeal, setPlanMeal] = useState('dinner')
  const [planShared, setPlanShared] = useState(false)
  const [planPortions, setPlanPortions] = useState(1)

  const openLog = () => {
    setLogDate(diaryDate || todayISO())
    setLogServings(1)
    setSheet('log')
  }
  const openPlan = () => {
    setPlanDate(diaryDate || todayISO())
    setPlanShared(false)
    setPlanPortions(1)
    setSheet('plan')
  }

  const doLog = () => {
    const n = parseNum(logServings)
    if (!(n > 0)) return
    const id = logRecipe({ date: logDate || todayISO(), meal: logMeal, recipeId: recipe.id, servings: n })
    setSheet(null)
    notify?.(id ? `Logged ${fmtCount(n)} serving${n === 1 ? '' : 's'} to ${mealLabel(logMeal).toLowerCase()}` : 'Could not log this recipe')
  }

  const doPlan = () => {
    const n = parseNum(planPortions)
    if (!(n > 0)) return
    addPlanItem({ date: planDate || todayISO(), meal: planMeal, recipeId: recipe.id, portions: n, shared: planShared })
    setSheet(null)
    notify?.(`Added to plan for ${planDate}`)
  }

  const doDuplicate = () => {
    const copy = saveRecipe({
      ...recipe,
      id: undefined,
      name: `${recipe.name} (copy)`,
      seeded: false,
      createdAt: undefined,
      ingredients: ingredients.map((i) => ({ food: i.food, grams: i.grams })),
      tags: [...(recipe.tags || [])],
    })
    notify?.('Duplicated')
    onOpen?.(copy.id)
  }

  const doDelete = () => {
    const imageId = recipe.imageId
    // A recipe made from a saved dish shares that dish's screenshot: keep the
    // image while any other recipe or inbox item still shows it.
    const imageShared =
      imageId &&
      (recipes.some((r) => r.id !== recipe.id && r.imageId === imageId) ||
        useNutritionStore.getState().inbox.some((i) => i.imageId === imageId))
    deleteRecipe(recipe.id)
    if (imageId && !imageShared) {
      Promise.resolve()
        .then(() => deleteImage(imageId))
        .catch(() => {})
    }
    setSheet(null)
    notify?.('Recipe deleted')
    onBack?.()
  }

  const steps = splitSteps(recipe.steps)
  const link = safeUrl(recipe.sourceUrl)
  const logN = parseNum(logServings)
  const planN = parseNum(planPortions)

  const scaleN = (n) => {
    const out = {}
    for (const k of Object.keys(totals.perServing)) out[k] = totals.perServing[k] * n
    return out
  }

  return (
    <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
      <div className="flex items-center gap-1 -ml-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to recipes"
          className="w-11 h-11 flex items-center justify-center text-txt-secondary hover:text-white flex-shrink-0"
        >
          <ArrowLeft size={22} />
        </button>
        <h2 className="text-lg font-bold text-white leading-snug min-w-0">{recipe.name}</h2>
      </div>

      {recipe.imageId ? (
        <StoredImage imageId={recipe.imageId} alt={recipe.name} className="w-full h-52 object-cover rounded-2xl bg-bg-2" />
      ) : null}

      {recipe.tags?.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {recipe.tags.map((t) => (
            <span key={t} className="px-2.5 py-1 rounded-full bg-bg-2 text-xs font-medium text-txt-secondary">
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <PrimaryButton onClick={openLog} disabled={ingredients.length === 0}>
          <BookOpenCheck size={18} /> Log to diary
        </PrimaryButton>
        <button
          type="button"
          onClick={openPlan}
          className="min-h-[48px] rounded-xl bg-bg-2 border border-bg-3 text-white font-semibold text-base flex items-center justify-center gap-2"
        >
          <CalendarPlus size={18} /> Add to plan
        </button>
      </div>

      {/* Nutrition and cost */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-white">Per serving</h3>
          <span className="text-xs text-txt-muted">
            {totals.gramsPerServing > 0 ? `about ${fmtAmount(totals.gramsPerServing)} g` : ''}
          </span>
        </div>
        <MacroTiles nutrients={totals.perServing} />
        <div className="text-xs text-txt-muted tabular-nums">
          Fiber {fmtAmount(totals.perServing.fiber)} g · Sugar {fmtAmount(totals.perServing.sugar)} g · Sodium{' '}
          {Math.round(totals.perServing.sodium)} mg
        </div>
        <div className="border-t border-bg-3 pt-3 space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-txt-secondary">
              Whole recipe · {fmtCount(servings)} serving{servings === 1 ? '' : 's'}
            </span>
            <span className="text-xs text-txt-muted">{fmtAmount(totals.grams)} g</span>
          </div>
          <MacroLine nutrients={totals.total} />
        </div>
        <div className="border-t border-bg-3 pt-3">
          {totals.cost > 0 ? (
            <>
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-txt-secondary">Cost per serving</span>
                <span className="text-base font-bold text-white tabular-nums">{fmtMoney(totals.costPerServing)}</span>
              </div>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-sm text-txt-secondary">Whole recipe</span>
                <span className="text-sm text-white tabular-nums">{fmtMoney(totals.cost)}</span>
              </div>
              {pricedCount < ingredients.length && (
                <p className="text-xs text-warn mt-2">
                  {pricedCount} of {ingredients.length} ingredients have a price, so the real cost is higher. Add the rest in Edit.
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-txt-muted">
              No prices yet. Tap Edit and fill in what you pay for each ingredient to see the cost per serving.
            </p>
          )}
        </div>
      </section>

      {/* Ingredients with the portions scaler */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-white">Ingredients</h3>
          <span className="text-xs text-txt-muted">Recipe makes {fmtCount(servings)}</span>
        </div>

        <div>
          <div className={labelCls}>Cook for</div>
          <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1">
            {PORTION_PRESETS.map((p) => (
              <Chip
                key={p}
                active={!customOpen && portions === p}
                onClick={() => {
                  setCustomOpen(false)
                  setPortions(p)
                }}
              >
                {p}
              </Chip>
            ))}
            <Chip
              active={customOpen}
              onClick={() => {
                setCustomOpen(true)
                setCustomText(fmtCount(portions))
              }}
            >
              Custom
            </Chip>
          </div>
          {customOpen && (
            <div className="flex items-center gap-2 mt-2">
              <input
                inputMode="decimal"
                aria-label="Custom portions"
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value)
                  const n = parseNum(e.target.value)
                  if (n > 0) setPortions(n)
                }}
                className={`${inputCls} !w-24 text-center tabular-nums`}
              />
              <span className="text-sm text-txt-secondary">portions</span>
            </div>
          )}
          {scaled && (
            <div className="mt-3 bg-bg-2 rounded-xl p-3 space-y-1">
              <div className="text-xs font-semibold text-txt-secondary">
                {fmtCount(portions)} portion{portions === 1 ? '' : 's'} · amounts ×{fmtCount(factor)}
                {totals.cost > 0 ? ` · ${fmtMoney(totals.costPerServing * portions)}` : ''}
              </div>
              <MacroLine nutrients={scaleN(portions)} />
              <div className="text-[11px] text-txt-muted">Shown for cooking only. The saved recipe does not change.</div>
            </div>
          )}
        </div>

        {ingredients.length === 0 ? (
          <p className="text-sm text-txt-muted">No ingredients yet. Tap Edit to add some so the nutrition can be worked out.</p>
        ) : (
          <ul className="divide-y divide-bg-3">
            {ingredients.map((i) => {
              const cost = costFor(prices[foodKey(i.food)], i.grams * factor)
              return (
                <li key={i.id} className="py-2.5 flex items-baseline gap-3">
                  <span className="w-16 flex-shrink-0 text-right text-sm font-bold text-white tabular-nums">
                    {fmtAmount(i.grams * factor)} {i.food?.servingUnit === 'ml' ? 'ml' : 'g'}
                  </span>
                  <span className="flex-1 min-w-0 text-sm text-white">
                    {i.food?.name}
                    {i.food?.brand ? <span className="text-txt-muted"> · {i.food.brand}</span> : null}
                  </span>
                  {cost > 0 && <span className="text-xs text-txt-muted tabular-nums flex-shrink-0">{fmtMoney(cost)}</span>}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Steps */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-white">Steps</h3>
        {steps.length === 0 ? (
          <p className="text-sm text-txt-muted">No steps written yet. Tap Edit to add them, one per line.</p>
        ) : (
          <ol className="space-y-4">
            {steps.map((s, idx) => (
              <li key={idx} className="flex gap-3">
                <span className="w-7 h-7 rounded-full bg-accent/15 text-accent text-sm font-bold flex items-center justify-center flex-shrink-0">
                  {idx + 1}
                </span>
                <p className="flex-1 text-[15px] leading-relaxed text-white">{s}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {(recipe.notes || recipe.sourceUrl) && (
        <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
          {recipe.notes ? (
            <div>
              <h3 className="text-sm font-bold text-white mb-1">Notes</h3>
              <p className="text-sm leading-relaxed text-txt-secondary whitespace-pre-wrap">{recipe.notes}</p>
            </div>
          ) : null}
          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] flex items-center gap-2 text-sm font-semibold text-accent"
            >
              <ExternalLink size={16} className="flex-shrink-0" />
              <span className="truncate">Source: {hostOf(link)}</span>
            </a>
          ) : recipe.sourceUrl ? (
            <p className="text-sm text-txt-muted break-all">Source: {recipe.sourceUrl}</p>
          ) : null}
        </section>
      )}

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="min-h-[48px] rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
        >
          <Pencil size={16} /> Edit
        </button>
        <button
          type="button"
          onClick={doDuplicate}
          className="min-h-[48px] rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
        >
          <Copy size={16} /> Duplicate
        </button>
        <button
          type="button"
          onClick={() => setSheet('delete')}
          className="min-h-[48px] rounded-xl bg-bg-2 border border-bg-3 text-danger text-sm font-semibold flex items-center justify-center gap-1.5"
        >
          <Trash2 size={16} /> Delete
        </button>
      </div>

      {/* Log to diary */}
      <Sheet
        open={sheet === 'log'}
        onClose={() => setSheet(null)}
        title="Log to diary"
        footer={
          <PrimaryButton onClick={doLog} disabled={!(logN > 0)}>
            Log {logN > 0 ? `${Math.round(totals.perServing.kcal * logN)} kcal` : ''}
          </PrimaryButton>
        }
      >
        <div>
          <label className={labelCls} htmlFor="recipe-log-date">Date</label>
          <input
            id="recipe-log-date"
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <div className={labelCls}>Meal</div>
          <MealChips value={logMeal} onChange={setLogMeal} />
        </div>
        <div>
          <div className={labelCls}>Servings</div>
          <Stepper value={logServings} onChange={setLogServings} step={0.5} min={0.5} label="servings" />
        </div>
        {logN > 0 && (
          <div className="bg-bg-2 rounded-xl p-3">
            <MacroLine nutrients={scaleN(logN)} />
            {totals.cost > 0 && (
              <div className="text-xs text-txt-muted mt-1 tabular-nums">{fmtMoney(totals.costPerServing * logN)}</div>
            )}
          </div>
        )}
      </Sheet>

      {/* Add to plan */}
      <Sheet
        open={sheet === 'plan'}
        onClose={() => setSheet(null)}
        title="Add to plan"
        footer={
          <PrimaryButton onClick={doPlan} disabled={!(planN > 0) || !planDate}>
            Add to plan
          </PrimaryButton>
        }
      >
        <div>
          <label className={labelCls} htmlFor="recipe-plan-date">Date</label>
          <input
            id="recipe-plan-date"
            type="date"
            value={planDate}
            onChange={(e) => setPlanDate(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <div className={labelCls}>Meal</div>
          <MealChips value={planMeal} onChange={setPlanMeal} />
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={planShared}
          onClick={() => {
            const next = !planShared
            setPlanShared(next)
            setPlanPortions(next ? sharedPortions : 1)
          }}
          className="w-full min-h-[52px] bg-bg-2 border border-bg-3 rounded-xl px-3 flex items-center gap-3 text-left"
        >
          <Users size={18} className={planShared ? 'text-accent' : 'text-txt-muted'} />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-white">Cooking for two</span>
            <span className="block text-xs text-txt-muted">Sets portions to {fmtCount(sharedPortions)}</span>
          </span>
          <span className={`w-11 h-6 rounded-full p-0.5 transition-colors flex-shrink-0 ${planShared ? 'bg-accent' : 'bg-bg-4'}`}>
            <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${planShared ? 'translate-x-5' : ''}`} />
          </span>
        </button>
        <div>
          <div className={labelCls}>Portions to cook</div>
          <Stepper value={planPortions} onChange={setPlanPortions} step={0.5} min={0.5} label="portions" />
        </div>
        {planN > 0 && (
          <div className="bg-bg-2 rounded-xl p-3">
            <MacroLine nutrients={scaleN(planN)} />
            {totals.cost > 0 && (
              <div className="text-xs text-txt-muted mt-1 tabular-nums">
                {fmtMoney(totals.costPerServing * planN)} to cook
              </div>
            )}
          </div>
        )}
      </Sheet>

      {/* Delete */}
      <Sheet
        open={sheet === 'delete'}
        onClose={() => setSheet(null)}
        title="Delete this recipe?"
        footer={
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="min-h-[48px] rounded-xl bg-bg-2 border border-bg-3 text-white font-semibold"
            >
              Keep it
            </button>
            <button type="button" onClick={doDelete} className="min-h-[48px] rounded-xl bg-danger text-white font-semibold">
              Delete
            </button>
          </div>
        }
      >
        <p className="text-sm text-txt-secondary leading-relaxed">
          “{recipe.name}” will be removed from your recipes and from your meal plan. Diary entries you already logged
          stay as they are. This cannot be undone.
        </p>
      </Sheet>
    </div>
  )
}

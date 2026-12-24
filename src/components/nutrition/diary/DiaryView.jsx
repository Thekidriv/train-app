// src/components/nutrition/diary/DiaryView.jsx
// The food diary for one day: date navigation, calorie and macro summary,
// four meal sections, and every way of adding or editing an entry.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, MoreHorizontal, Dumbbell, Moon, Copy, CalendarCheck } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { MEALS, todayISO, addDays, fromISO, diaryTotals } from '../../../lib/nutrition/macros'
import { workoutTypeForDate } from '../../../lib/settings'
import FoodPicker from '../shared/FoodPicker'
import { MacroBar, MacroRing, MACRO_COLORS, fmtKcal, fmtG, fmtAmount, fmtServings, fmtMoney } from '../shared/MacroBits'
import EntryEditSheet from './EntryEditSheet'
import { AddChooserSheet, RecipeLogSheet, QuickAddSheet } from './AddSheets'
import { MealMenuSheet, SaveMealSheet, LogSavedMealSheet } from './MealSheets'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function shortDate(iso) {
  const d = fromISO(iso)
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`
}

function dayTitle(iso, today) {
  if (iso === today) return 'Today'
  if (iso === addDays(today, -1)) return 'Yesterday'
  if (iso === addDays(today, 1)) return 'Tomorrow'
  return shortDate(iso)
}

function isRest(type) {
  return !type || /^rest\b/i.test(String(type).trim())
}

function entryAmount(e) {
  if (e.recipeId) {
    const s = Number(e.servings) > 0 ? Number(e.servings) : 1
    return `${fmtServings(s)} ${s === 1 ? 'serving' : 'servings'}`
  }
  if (e.food) return `${fmtAmount(e.grams)} ${e.food.servingUnit === 'ml' ? 'ml' : 'g'}`
  return 'Quick add'
}

export default function DiaryView() {
  const date = useNutritionStore((s) => s.diaryDate)
  const setDiaryDate = useNutritionStore((s) => s.setDiaryDate)
  const diary = useNutritionStore((s) => s.diary)
  const targets = useNutritionStore((s) => s.targets)
  const plan = useNutritionStore((s) => s.plan)
  const recipes = useNutritionStore((s) => s.recipes)
  const savedMeals = useNutritionStore((s) => s.savedMeals)
  const logFood = useNutritionStore((s) => s.logFood)
  const logRecipe = useNutritionStore((s) => s.logRecipe)
  const quickAdd = useNutritionStore((s) => s.quickAdd)
  const copyEntries = useNutritionStore((s) => s.copyEntries)
  const deleteEntry = useNutritionStore((s) => s.deleteEntry)
  const restoreEntry = useNutritionStore((s) => s.restoreEntry)
  const logSavedMeal = useNutritionStore((s) => s.logSavedMeal)
  const saveMealFromDiary = useNutritionStore((s) => s.saveMealFromDiary)
  const updatePlanItem = useNutritionStore((s) => s.updatePlanItem)

  // flow: null | { type, meal?, entryId? }
  // type: 'choose' | 'food' | 'recipe' | 'quick' | 'edit' | 'menu' | 'save' | 'logSaved'
  const [flow, setFlow] = useState(null)
  const [toast, setToast] = useState(null) // { id, text, undo? }
  const toastTimer = useRef(null)
  const close = useCallback(() => setFlow(null), [])

  const today = todayISO()
  const prev = addDays(date, -1)
  const prevLabel = date === today ? 'yesterday' : 'the day before'

  const showToast = useCallback((text, undo) => {
    clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), text, undo })
    toastTimer.current = setTimeout(() => setToast(null), undo ? 6000 : 2500)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  /** Run something that adds diary entries, then offer to undo exactly those. */
  const addWithUndo = useCallback(
    (text, run, alsoUndo) => {
      const before = new Set(useNutritionStore.getState().diary.map((e) => e.id))
      run()
      const added = useNutritionStore.getState().diary.filter((e) => !before.has(e.id)).map((e) => e.id)
      if (!added.length) return 0
      showToast(typeof text === 'function' ? text(added.length) : text, () => {
        for (const id of added) deleteEntry(id)
        alsoUndo?.()
      })
      return added.length
    },
    [deleteEntry, showToast]
  )

  const dayEntries = useMemo(() => diary.filter((e) => e.date === date), [diary, date])
  const prevEntries = useMemo(() => diary.filter((e) => e.date === prev), [diary, prev])
  const totals = useMemo(() => diaryTotals(dayEntries), [dayEntries])
  const dayCost = dayEntries.reduce((a, e) => a + (Number(e.cost) || 0), 0)
  const hasCost = dayEntries.some((e) => Number(e.cost) > 0)

  const workout = workoutTypeForDate(fromISO(date))
  const rest = isRest(workout)

  const target = Number(targets.kcal) || 0
  const remaining = target - totals.kcal
  const over = target > 0 && remaining < 0

  const mealOf = (id) => MEALS.find((m) => m.id === id) || MEALS[0]
  const flowMeal = flow?.meal ? mealOf(flow.meal) : null

  const copyDay = () => {
    if (!prevEntries.length) return
    if (dayEntries.length && !window.confirm(`This day already has entries. Add everything from ${prevLabel} as well?`)) return
    addWithUndo(
      (n) => `Copied ${n} ${n === 1 ? 'item' : 'items'} from ${prevLabel}`,
      () => copyEntries({ fromDate: prev, toDate: date })
    )
  }

  const logPlanned = (item, recipe) => {
    addWithUndo(
      `Logged ${recipe.name}`,
      () => {
        const id = logRecipe({ date, meal: item.meal, recipeId: item.recipeId, servings: 1 })
        if (id) updatePlanItem(item.id, { done: true })
      },
      () => updatePlanItem(item.id, { done: false })
    )
  }

  return (
    <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
      {/* ─── Date header ─────────────────────────────── */}
      <div>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setDiaryDate(prev)}
            aria-label="Previous day"
            className="w-11 h-11 -ml-2 flex items-center justify-center text-txt-secondary hover:text-white"
          >
            <ChevronLeft size={22} />
          </button>
          <div className="flex-1 text-center min-w-0">
            <div className="text-white font-bold text-lg leading-tight">{dayTitle(date, today)}</div>
            <div className="text-[11px] text-txt-muted">
              {shortDate(date)}, {fromISO(date).getFullYear()}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDiaryDate(addDays(date, 1))}
            aria-label="Next day"
            className="w-11 h-11 -mr-2 flex items-center justify-center text-txt-secondary hover:text-white"
          >
            <ChevronRight size={22} />
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 h-11">
          <span
            className={`inline-flex items-center gap-1.5 min-w-0 rounded-full px-3 py-1.5 text-xs font-semibold border ${
              rest ? 'bg-bg-2 border-bg-3 text-txt-secondary' : 'bg-accent/10 border-accent/30 text-accent-light'
            }`}
          >
            {rest ? <Moon size={13} className="flex-shrink-0" /> : <Dumbbell size={13} className="flex-shrink-0" />}
            <span className="truncate">{rest ? 'Rest day' : workout}</span>
          </span>
          <button
            type="button"
            onClick={() => setDiaryDate(today)}
            disabled={date === today}
            aria-hidden={date === today}
            className={`h-11 px-3 rounded-xl text-sm font-semibold text-accent flex items-center gap-1.5 flex-shrink-0 ${
              date === today ? 'invisible' : ''
            }`}
          >
            <CalendarCheck size={15} /> Today
          </button>
        </div>
      </div>

      {/* ─── Summary ─────────────────────────────────── */}
      <div className="bg-bg-1 border border-bg-3 rounded-2xl p-4">
        <div className="flex items-center gap-4">
          <MacroRing value={totals.kcal} target={target}>
            <div className={`text-2xl font-bold tabular-nums leading-none ${over ? 'text-warn' : 'text-white'}`}>
              {fmtKcal(Math.abs(target > 0 ? remaining : totals.kcal))}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-txt-muted mt-1">
              {target > 0 ? (over ? 'kcal over' : 'kcal left') : 'kcal'}
            </div>
          </MacroRing>
          <div className="flex-1 min-w-0 grid grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-txt-muted">Eaten</div>
              <div className="text-xl font-bold text-white tabular-nums">{fmtKcal(totals.kcal)}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-txt-muted">Target</div>
              <div className="text-xl font-bold text-white tabular-nums">{target > 0 ? fmtKcal(target) : 'Not set'}</div>
            </div>
            <div className="col-span-2 text-xs text-txt-secondary tabular-nums min-h-[16px]">
              {hasCost ? `Food cost ${date === today ? 'today' : 'this day'}: ${fmtMoney(dayCost)}` : `Fiber ${fmtG(totals.fiber)} g`}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 mt-4">
          <MacroBar label="Protein" value={totals.protein} target={targets.protein} color={MACRO_COLORS.protein} />
          <MacroBar label="Carbs" value={totals.carbs} target={targets.carbs} color={MACRO_COLORS.carbs} />
          <MacroBar label="Fat" value={totals.fat} target={targets.fat} color={MACRO_COLORS.fat} />
        </div>
      </div>

      {dayEntries.length === 0 ? (
        <div className="bg-bg-1 border border-dashed border-bg-3 rounded-2xl p-4 text-center">
          <div className="text-sm font-semibold text-white">Nothing logged for this day</div>
          <p className="text-xs text-txt-secondary mt-1">
            Tap Add on a meal below{prevEntries.length ? `, or start from ${prevLabel}.` : '.'}
          </p>
          {prevEntries.length ? (
            <button
              type="button"
              onClick={copyDay}
              className="mt-3 h-11 px-4 rounded-xl bg-accent text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Copy size={15} /> Copy all of {prevLabel}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* ─── Meals ───────────────────────────────────── */}
      {MEALS.map((meal) => {
        const entries = dayEntries.filter((e) => e.meal === meal.id)
        const sub = diaryTotals(entries)
        const planned = plan
          .filter((p) => p.date === date && p.meal === meal.id && !p.done)
          .map((p) => ({ item: p, recipe: recipes.find((r) => r.id === p.recipeId) }))
          .filter((x) => x.recipe)
        return (
          <section key={meal.id} className="bg-bg-1 border border-bg-3 rounded-2xl overflow-hidden" aria-label={meal.label}>
            <div className="flex items-center pl-4 pr-1 py-1">
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-bold text-base leading-tight">{meal.label}</h3>
                <div className="text-[11px] text-txt-muted tabular-nums truncate">
                  {entries.length ? (
                    <>
                      <span className="text-txt-secondary">{fmtKcal(sub.kcal)} kcal</span> · P {fmtG(sub.protein)} · C{' '}
                      {fmtG(sub.carbs)} · F {fmtG(sub.fat)}
                    </>
                  ) : (
                    'Nothing yet'
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFlow({ type: 'choose', meal: meal.id })}
                className="h-11 px-3 rounded-xl text-accent text-sm font-semibold flex items-center gap-1"
                aria-label={`Add to ${meal.label}`}
              >
                <Plus size={18} /> Add
              </button>
              <button
                type="button"
                onClick={() => setFlow({ type: 'menu', meal: meal.id })}
                className="w-11 h-11 flex items-center justify-center text-txt-secondary hover:text-white"
                aria-label={`${meal.label} options`}
              >
                <MoreHorizontal size={20} />
              </button>
            </div>

            {planned.map(({ item, recipe }) => (
              <button
                key={item.id}
                type="button"
                onClick={() => logPlanned(item, recipe)}
                className="w-full min-h-[48px] px-4 py-2 border-t border-bg-3 bg-accent/5 flex items-center gap-2 text-left active:bg-accent/10"
              >
                <CalendarCheck size={16} className="text-accent-light flex-shrink-0" />
                <span className="flex-1 min-w-0 text-sm text-accent-light font-semibold truncate">
                  Log planned: {recipe.name}
                </span>
                <span className="text-[11px] text-txt-muted flex-shrink-0">1 serving</span>
              </button>
            ))}

            {entries.length ? (
              <ul>
                {entries.map((e) => (
                  <li key={e.id} className="border-t border-bg-3">
                    <button
                      type="button"
                      onClick={() => setFlow({ type: 'edit', entryId: e.id })}
                      className="w-full min-h-[52px] px-4 py-2 flex items-center gap-3 text-left active:bg-bg-2"
                    >
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-white truncate">{e.name}</span>
                        <span className="block text-xs text-txt-muted truncate tabular-nums">
                          {[entryAmount(e), e.recipeId ? 'Recipe' : e.brand].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="text-sm text-white tabular-nums flex-shrink-0">
                        {fmtKcal(e.nutrients?.kcal)} <span className="text-xs text-txt-muted">kcal</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        )
      })}

      {dayEntries.length > 0 ? (
        <button
          type="button"
          onClick={copyDay}
          disabled={!prevEntries.length}
          className="w-full h-11 rounded-xl bg-bg-1 border border-bg-3 text-sm font-semibold text-txt-secondary flex items-center justify-center gap-2 disabled:opacity-40"
        >
          <Copy size={15} />
          {prevEntries.length ? `Copy all of ${prevLabel}` : `Nothing logged ${prevLabel} to copy`}
        </button>
      ) : null}

      {/* Room for the toast so it never covers the last row. */}
      <div className="h-12" aria-hidden="true" />

      {/* ─── Sheets ──────────────────────────────────── */}
      {flow?.type === 'choose' && flowMeal ? (
        <AddChooserSheet
          mealLabel={flowMeal.label}
          onClose={close}
          onChoose={(type) => setFlow({ type, meal: flowMeal.id })}
        />
      ) : null}

      <FoodPicker
        open={flow?.type === 'food'}
        onClose={close}
        title={flowMeal ? `Add to ${flowMeal.label.toLowerCase()}` : 'Add food'}
        confirmLabel="Add"
        onPick={({ food, grams }) => {
          const meal = flow?.meal
          addWithUndo(`Added ${food.name}`, () => logFood({ date, meal, food, grams }))
        }}
      />

      {flow?.type === 'recipe' && flowMeal ? (
        <RecipeLogSheet
          mealLabel={flowMeal.label}
          onClose={close}
          onLog={({ recipeId, servings }) => {
            const name = recipes.find((r) => r.id === recipeId)?.name || 'recipe'
            addWithUndo(`Added ${name}`, () => logRecipe({ date, meal: flowMeal.id, recipeId, servings }))
            close()
          }}
        />
      ) : null}

      {flow?.type === 'quick' && flowMeal ? (
        <QuickAddSheet
          mealLabel={flowMeal.label}
          onClose={close}
          onAdd={({ name, nutrients }) => {
            addWithUndo(`Added ${name}`, () => quickAdd({ date, meal: flowMeal.id, name, nutrients }))
            close()
          }}
        />
      ) : null}

      {flow?.type === 'edit' ? (
        <EntryEditSheet
          entryId={flow.entryId}
          onClose={close}
          onDeleted={(entry) => showToast(`Deleted ${entry.name}`, () => restoreEntry(entry))}
        />
      ) : null}

      {flow?.type === 'menu' && flowMeal ? (
        <MealMenuSheet
          mealLabel={flowMeal.label}
          prevLabel={prevLabel}
          prevCount={prevEntries.filter((e) => e.meal === flowMeal.id).length}
          foodCount={dayEntries.filter((e) => e.meal === flowMeal.id && e.food).length}
          savedCount={savedMeals.length}
          onClose={close}
          onCopy={() => {
            addWithUndo(
              (n) => `Copied ${n} ${n === 1 ? 'item' : 'items'} to ${flowMeal.label.toLowerCase()}`,
              () => copyEntries({ fromDate: prev, toDate: date, meal: flowMeal.id })
            )
            close()
          }}
          onSave={() => setFlow({ type: 'save', meal: flowMeal.id })}
          onLogSaved={() => setFlow({ type: 'logSaved', meal: flowMeal.id })}
        />
      ) : null}

      {flow?.type === 'save' && flowMeal ? (
        <SaveMealSheet
          mealLabel={flowMeal.label}
          foodCount={dayEntries.filter((e) => e.meal === flowMeal.id && e.food).length}
          skippedCount={dayEntries.filter((e) => e.meal === flowMeal.id && !e.food).length}
          onClose={close}
          onSave={(name) => {
            const saved = saveMealFromDiary({ date, meal: flowMeal.id, name })
            showToast(saved ? `Saved "${saved.name}"` : 'Nothing to save in this meal')
            close()
          }}
        />
      ) : null}

      {flow?.type === 'logSaved' && flowMeal ? (
        <LogSavedMealSheet
          mealLabel={flowMeal.label}
          onClose={close}
          onLog={(saved) => {
            addWithUndo(`Logged ${saved.name}`, () => logSavedMeal({ date, meal: flowMeal.id, savedMealId: saved.id }))
            close()
          }}
        />
      ) : null}

      {/* ─── Toast ───────────────────────────────────── */}
      {toast ? (
        <div className="fixed left-0 right-0 bottom-20 z-40 px-4 flex justify-center pointer-events-none" role="status">
          <div className="pointer-events-auto max-w-md w-full bg-bg-3 border border-bg-4 rounded-xl shadow-lg pl-4 pr-1 min-h-[48px] flex items-center gap-2">
            <span className="flex-1 min-w-0 text-sm text-white truncate">{toast.text}</span>
            {toast.undo ? (
              <button
                type="button"
                onClick={() => {
                  toast.undo()
                  clearTimeout(toastTimer.current)
                  setToast(null)
                }}
                className="h-11 px-3 text-sm font-semibold text-accent-light flex-shrink-0"
              >
                Undo
              </button>
            ) : (
              <span className="w-3" />
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}

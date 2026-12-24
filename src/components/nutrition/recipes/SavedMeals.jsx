// src/components/nutrition/recipes/SavedMeals.jsx
// Saved meals: named groups of foods that are logged together in one tap.

import React, { useMemo, useState } from 'react'
import { Plus, Trash2, Pencil, BookOpenCheck, UtensilsCrossed, SearchX } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { scaleNutrients, sumNutrients, foodKey, costFor, todayISO, MEALS } from '../../../lib/nutrition/macros'
import FoodPicker from '../shared/FoodPicker'
import {
  Sheet, MacroLine, MealChips, PrimaryButton, inputCls, labelCls, parseNum, fmtMoney, fmtAmount, newId,
} from './recipeUi'

function mealTotals(items, prices) {
  const list = items || []
  return {
    nutrients: sumNutrients(list.map((i) => scaleNutrients(i.food?.per100, parseNum(i.grams)))),
    cost: list.reduce((a, i) => a + costFor(prices[foodKey(i.food)], parseNum(i.grams)), 0),
  }
}

function numText(v) {
  const n = Number(v)
  return n > 0 ? String(Math.round(n * 100) / 100) : ''
}

function draftFrom(meal) {
  return {
    id: meal?.id,
    name: meal?.name || '',
    items: (meal?.items || []).map((i) => ({ id: i.id || newId('item'), food: i.food, grams: numText(i.grams) })),
  }
}

export default function SavedMeals({ query = '', notify }) {
  const savedMeals = useNutritionStore((s) => s.savedMeals)
  const prices = useNutritionStore((s) => s.prices)
  const diaryDate = useNutritionStore((s) => s.diaryDate)
  const saveMeal = useNutritionStore((s) => s.saveMeal)
  const deleteSavedMeal = useNutritionStore((s) => s.deleteSavedMeal)
  const logSavedMeal = useNutritionStore((s) => s.logSavedMeal)

  const [logging, setLogging] = useState(null) // saved meal being logged
  const [logDate, setLogDate] = useState(diaryDate || todayISO())
  const [logMeal, setLogMeal] = useState('lunch')

  const [draft, setDraft] = useState(null) // meal being created or edited
  const [initial, setInitial] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const q = query.trim().toLowerCase()
  const shown = useMemo(() => {
    if (!q) return savedMeals
    return savedMeals.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.items || []).some((i) => String(i.food?.name || '').toLowerCase().includes(q))
    )
  }, [savedMeals, q])

  const openEditor = (meal) => {
    const d = draftFrom(meal)
    setDraft(d)
    setInitial(JSON.stringify(d))
  }

  const dirty = draft ? JSON.stringify(draft) !== initial : false

  const closeEditor = () => {
    if (pickerOpen) return
    if (dirty && !window.confirm('Discard your changes to this meal?')) return
    setDraft(null)
  }

  const saveDraft = () => {
    const items = draft.items
      .map((i) => ({ id: i.id, food: i.food, grams: parseNum(i.grams) }))
      .filter((i) => i.grams > 0)
    saveMeal({ id: draft.id, name: draft.name.trim() || 'Saved meal', items })
    notify?.(draft.id ? 'Meal updated' : 'Meal saved')
    setDraft(null)
  }

  const addItem = ({ food, grams }) => {
    if (!food) return
    const f = food.id || food.barcode ? food : { ...food, id: newId('custom') }
    const g = Number(grams) > 0 ? Number(grams) : Number(f.servingSize) > 0 ? Number(f.servingSize) : 100
    setDraft((d) => (d ? { ...d, items: [...d.items, { id: newId('item'), food: f, grams: numText(g) }] } : d))
    setPickerOpen(false)
  }

  const openLog = (meal) => {
    setLogDate(diaryDate || todayISO())
    setLogging(meal)
  }

  const doLog = () => {
    logSavedMeal({ date: logDate || todayISO(), meal: logMeal, savedMealId: logging.id })
    const label = MEALS.find((m) => m.id === logMeal)?.label.toLowerCase() || logMeal
    notify?.(`Logged “${logging.name}” to ${label}`)
    setLogging(null)
  }

  const draftTotals = draft ? mealTotals(draft.items, prices) : null
  const validItems = draft ? draft.items.filter((i) => parseNum(i.grams) > 0).length : 0

  return (
    <>
      <button
        type="button"
        onClick={() => openEditor(null)}
        className="w-full min-h-[48px] rounded-xl border border-dashed border-accent/60 text-accent text-sm font-semibold flex items-center justify-center gap-2"
      >
        <Plus size={18} /> New saved meal
      </button>

      {savedMeals.length === 0 ? (
        <div className="bg-bg-1 border border-bg-3 rounded-2xl p-6 text-center space-y-2">
          <UtensilsCrossed size={28} className="mx-auto text-txt-muted" />
          <p className="text-sm font-semibold text-white">No saved meals yet</p>
          <p className="text-sm text-txt-secondary leading-relaxed">
            A saved meal is a group of foods you eat together, like your usual breakfast. Build one here, or save a
            meal straight from the diary, then log it all in one tap.
          </p>
        </div>
      ) : shown.length === 0 ? (
        <div className="bg-bg-1 border border-bg-3 rounded-2xl p-6 text-center space-y-2">
          <SearchX size={28} className="mx-auto text-txt-muted" />
          <p className="text-sm text-txt-secondary">No saved meals match “{query.trim()}”. Try a shorter search.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {shown.map((m) => {
            const t = mealTotals(m.items, prices)
            const names = (m.items || []).map((i) => i.food?.name).filter(Boolean)
            return (
              <li key={m.id} className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
                <div>
                  <div className="text-base font-bold text-white leading-snug">{m.name}</div>
                  <div className="text-xs text-txt-muted mt-0.5 line-clamp-2">
                    {names.length ? names.join(', ') : 'No foods yet. Tap Edit to add some.'}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <MacroLine nutrients={t.nutrients} />
                  {t.cost > 0 && <span className="text-xs text-txt-secondary tabular-nums">{fmtMoney(t.cost)}</span>}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openLog(m)}
                    disabled={!m.items?.length}
                    className="flex-1 min-h-[44px] rounded-xl bg-accent text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <BookOpenCheck size={16} /> Log
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditor(m)}
                    className="flex-1 min-h-[44px] rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Pencil size={16} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(m)}
                    aria-label={`Delete ${m.name}`}
                    className="w-11 min-h-[44px] rounded-xl bg-bg-2 border border-bg-3 text-danger flex items-center justify-center"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* Log */}
      <Sheet
        open={!!logging}
        onClose={() => setLogging(null)}
        title={logging ? `Log ${logging.name}` : 'Log meal'}
        footer={<PrimaryButton onClick={doLog}>Log {logging?.items?.length || 0} foods</PrimaryButton>}
      >
        <div>
          <label className={labelCls} htmlFor="saved-meal-date">Date</label>
          <input
            id="saved-meal-date"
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
        {logging && (
          <div className="bg-bg-2 rounded-xl p-3">
            <MacroLine nutrients={mealTotals(logging.items, prices).nutrients} />
          </div>
        )}
      </Sheet>

      {/* Create, rename, edit items */}
      <Sheet
        open={!!draft}
        onClose={closeEditor}
        title={draft?.id ? 'Edit saved meal' : 'New saved meal'}
        footer={
          <PrimaryButton onClick={saveDraft} disabled={!draft || validItems === 0}>
            Save meal
          </PrimaryButton>
        }
      >
        {draft && (
          <>
            <div>
              <label className={labelCls} htmlFor="saved-meal-name">Name</label>
              <input
                id="saved-meal-name"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. Usual breakfast"
                className={inputCls}
              />
            </div>
            <div className="space-y-2">
              <div className={labelCls}>Foods</div>
              {draft.items.length === 0 ? (
                <p className="text-sm text-txt-muted">Nothing in this meal yet. Add the foods you eat together.</p>
              ) : (
                <ul className="space-y-2">
                  {draft.items.map((i) => (
                    <li key={i.id} className="bg-bg-2 rounded-xl p-3 flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-white leading-snug">{i.food?.name}</div>
                        <div className="text-xs text-txt-muted tabular-nums">
                          {Math.round(((Number(i.food?.per100?.kcal) || 0) * parseNum(i.grams)) / 100)} kcal
                        </div>
                      </div>
                      <input
                        inputMode="decimal"
                        aria-label={`Amount of ${i.food?.name}`}
                        value={i.grams}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            items: draft.items.map((x) => (x.id === i.id ? { ...x, grams: e.target.value } : x)),
                          })
                        }
                        className="w-20 bg-bg-3 border border-bg-4 rounded-lg px-2 min-h-[44px] text-base text-white text-right tabular-nums focus:outline-none focus:border-accent"
                      />
                      <span className="text-sm text-txt-secondary w-5">{i.food?.servingUnit === 'ml' ? 'ml' : 'g'}</span>
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, items: draft.items.filter((x) => x.id !== i.id) })}
                        aria-label={`Remove ${i.food?.name}`}
                        className="w-11 h-11 flex items-center justify-center text-txt-muted hover:text-danger"
                      >
                        <Trash2 size={17} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="w-full min-h-[48px] rounded-xl border border-dashed border-accent/60 text-accent text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Plus size={18} /> Add food
              </button>
            </div>
            {draft.items.length > 0 && (
              <div className="bg-bg-2 rounded-xl p-3 flex items-center justify-between gap-2">
                <MacroLine nutrients={draftTotals.nutrients} />
                <span className="text-xs text-txt-muted tabular-nums">
                  {fmtAmount(draft.items.reduce((a, i) => a + parseNum(i.grams), 0))} g
                </span>
              </div>
            )}
          </>
        )}
      </Sheet>

      {/* Delete */}
      <Sheet
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this saved meal?"
        footer={
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDeleting(null)}
              className="min-h-[48px] rounded-xl bg-bg-2 border border-bg-3 text-white font-semibold"
            >
              Keep it
            </button>
            <button
              type="button"
              onClick={() => {
                deleteSavedMeal(deleting.id)
                notify?.('Saved meal deleted')
                setDeleting(null)
              }}
              className="min-h-[48px] rounded-xl bg-danger text-white font-semibold"
            >
              Delete
            </button>
          </div>
        }
      >
        <p className="text-sm text-txt-secondary leading-relaxed">
          “{deleting?.name}” will be removed. Anything you already logged from it stays in your diary.
        </p>
      </Sheet>

      {/* Rendered last so it sits above the edit sheet. */}
      <FoodPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={addItem}
        title="Add food to meal"
        confirmLabel="Add to meal"
      />
    </>
  )
}

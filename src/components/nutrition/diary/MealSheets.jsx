// src/components/nutrition/diary/MealSheets.jsx
// Per-meal menu and the two saved-meal sheets (save this meal, log a saved meal).

import React, { useMemo, useState } from 'react'
import { Copy, BookmarkPlus, ListPlus, Trash2 } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { scaleNutrients, sumNutrients } from '../../../lib/nutrition/macros'
import FoodSheet, { FoodField, FoodPrimaryButton } from '../shared/FoodSheet'
import { fmtKcal } from '../shared/MacroBits'

function MenuRow({ Icon, label, hint, disabled, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full min-h-[56px] px-3 rounded-xl bg-bg-2 border border-bg-3 flex items-center gap-3 text-left active:bg-bg-3 disabled:opacity-40"
    >
      <Icon size={18} className="text-accent-light flex-shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-white">{label}</span>
        {hint ? <span className="block text-xs text-txt-muted truncate">{hint}</span> : null}
      </span>
    </button>
  )
}

export function MealMenuSheet({ mealLabel, prevLabel, prevCount, foodCount, savedCount, onClose, onCopy, onSave, onLogSaved }) {
  const lower = mealLabel.toLowerCase()
  return (
    <FoodSheet open onClose={onClose} title={mealLabel}>
      <div className="p-3 space-y-2">
        <MenuRow
          Icon={Copy}
          label={`Copy ${lower} from ${prevLabel}`}
          hint={prevCount ? `${prevCount} ${prevCount === 1 ? 'item' : 'items'}` : `Nothing logged for ${lower} ${prevLabel}`}
          disabled={!prevCount}
          onClick={onCopy}
        />
        <MenuRow
          Icon={ListPlus}
          label="Log a saved meal"
          hint={savedCount ? `${savedCount} saved` : 'Save a meal first to reuse it'}
          disabled={!savedCount}
          onClick={onLogSaved}
        />
        <MenuRow
          Icon={BookmarkPlus}
          label="Save as a saved meal"
          hint={
            foodCount
              ? `${foodCount} ${foodCount === 1 ? 'food' : 'foods'} in this meal`
              : 'Add foods to this meal first'
          }
          disabled={!foodCount}
          onClick={onSave}
        />
      </div>
    </FoodSheet>
  )
}

export function SaveMealSheet({ mealLabel, foodCount, skippedCount, onClose, onSave }) {
  const [name, setName] = useState(`My ${mealLabel.toLowerCase()}`)
  const valid = name.trim().length > 0
  return (
    <FoodSheet open onClose={onClose} title="Save meal">
      <div className="p-4 space-y-3">
        <FoodField
          label="Name"
          numeric={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.target.select()}
          autoCapitalize="sentences"
        />
        <p className="text-xs text-txt-secondary">
          Saves {foodCount} {foodCount === 1 ? 'food' : 'foods'} so you can log them together later.
          {skippedCount > 0
            ? ` Recipes and quick adds (${skippedCount}) are not included.`
            : ''}
        </p>
      </div>
      <div className="sticky bottom-0 bg-bg-1 border-t border-bg-3 p-3">
        <FoodPrimaryButton onClick={() => valid && onSave(name.trim())} disabled={!valid}>
          Save meal
        </FoodPrimaryButton>
      </div>
    </FoodSheet>
  )
}

export function LogSavedMealSheet({ mealLabel, onClose, onLog }) {
  const savedMeals = useNutritionStore((s) => s.savedMeals)
  const deleteSavedMeal = useNutritionStore((s) => s.deleteSavedMeal)

  const rows = useMemo(
    () =>
      savedMeals.map((m) => ({
        meal: m,
        kcal: sumNutrients(m.items.map((i) => scaleNutrients(i.food?.per100, i.grams))).kcal,
      })),
    [savedMeals]
  )

  return (
    <FoodSheet open onClose={onClose} title={`Saved meals → ${mealLabel.toLowerCase()}`}>
      {rows.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="text-sm font-semibold text-white">No saved meals</div>
          <p className="text-xs text-txt-secondary mt-1">
            Log a meal you eat often, then use its menu to save it.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-bg-3">
          {rows.map(({ meal, kcal }) => (
            <li key={meal.id} className="flex items-stretch">
              <button
                type="button"
                onClick={() => onLog(meal)}
                className="flex-1 min-w-0 min-h-[56px] px-4 py-2 flex items-center gap-3 text-left active:bg-bg-2"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-sm text-white font-medium truncate">{meal.name}</span>
                  <span className="block text-xs text-txt-muted truncate">
                    {meal.items.map((i) => i.food?.name).filter(Boolean).join(', ')}
                  </span>
                </span>
                <span className="text-sm text-white tabular-nums flex-shrink-0">
                  {fmtKcal(kcal)} <span className="text-xs text-txt-muted">kcal</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete the saved meal "${meal.name}"?`)) deleteSavedMeal(meal.id)
                }}
                aria-label={`Delete ${meal.name}`}
                className="w-12 flex items-center justify-center text-txt-muted hover:text-danger"
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </FoodSheet>
  )
}

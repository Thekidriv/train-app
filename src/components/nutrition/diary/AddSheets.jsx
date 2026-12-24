// src/components/nutrition/diary/AddSheets.jsx
// The add flow for a meal: a chooser with three ways in (Food, Recipe,
// Quick add), plus the Recipe and Quick add sheets. Food uses FoodPicker.

import React, { useMemo, useState } from 'react'
import { Apple, ChefHat, Zap, ChevronRight, Search } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { recipeTotals, kcalFromMacros, NUTRIENT_KEYS } from '../../../lib/nutrition/macros'
import FoodSheet, { FoodField, FoodStepper, FoodPrimaryButton } from '../shared/FoodSheet'
import { MacroPreview, parseNum, fmtKcal, fmtG, fmtServings, fmtMoney } from '../shared/MacroBits'

export function AddChooserSheet({ mealLabel, onClose, onChoose }) {
  const options = [
    { id: 'food', Icon: Apple, label: 'Food', body: 'Search, scan a barcode, or pick a recent food' },
    { id: 'recipe', Icon: ChefHat, label: 'Recipe', body: 'Log servings of one of your recipes' },
    { id: 'quick', Icon: Zap, label: 'Quick add', body: 'Just type calories and macros' },
  ]
  return (
    <FoodSheet open onClose={onClose} title={`Add to ${mealLabel.toLowerCase()}`}>
      <div className="p-3 space-y-2">
        {options.map(({ id, Icon, label, body }) => (
          <button
            key={id}
            type="button"
            onClick={() => onChoose(id)}
            className="w-full min-h-[64px] px-3 rounded-xl bg-bg-2 border border-bg-3 flex items-center gap-3 text-left active:bg-bg-3"
          >
            <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent-light flex items-center justify-center flex-shrink-0">
              <Icon size={18} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-white">{label}</span>
              <span className="block text-xs text-txt-muted truncate">{body}</span>
            </span>
            <ChevronRight size={16} className="text-txt-muted flex-shrink-0" />
          </button>
        ))}
      </div>
    </FoodSheet>
  )
}

export function RecipeLogSheet({ mealLabel, onClose, onLog }) {
  const recipes = useNutritionStore((s) => s.recipes)
  const prices = useNutritionStore((s) => s.prices)
  const setTab = useNutritionStore((s) => s.setTab)

  const [query, setQuery] = useState('')
  const [recipeId, setRecipeId] = useState(null)
  const [servings, setServings] = useState(1)

  const rows = useMemo(
    () =>
      recipes
        .map((r) => ({ recipe: r, totals: recipeTotals(r, prices) }))
        .sort((a, b) => a.recipe.name.localeCompare(b.recipe.name)),
    [recipes, prices]
  )
  const q = query.trim().toLowerCase()
  const shown = q ? rows.filter((r) => r.recipe.name.toLowerCase().includes(q)) : rows
  const picked = recipeId ? rows.find((r) => r.recipe.id === recipeId) : null

  if (picked) {
    const scaled = {}
    for (const k of NUTRIENT_KEYS) scaled[k] = picked.totals.perServing[k] * servings
    const cost = picked.totals.costPerServing * servings
    return (
      <FoodSheet open onClose={onClose} onBack={() => setRecipeId(null)} title="How many servings?">
        <div className="p-4 space-y-4">
          <div>
            <div className="text-white font-bold text-base leading-snug break-words">{picked.recipe.name}</div>
            <div className="text-xs text-txt-secondary mt-0.5">
              Makes {fmtServings(picked.recipe.servings)} · {fmtKcal(picked.totals.perServing.kcal)} kcal per serving
            </div>
          </div>
          <MacroPreview nutrients={scaled} />
          <FoodStepper value={servings} onChange={setServings} step={0.5} min={0.5} label="servings" format={fmtServings} />
          <div className="text-xs text-txt-muted min-h-[16px] tabular-nums">
            {cost > 0 ? `About ${fmtMoney(cost)}` : ''}
          </div>
        </div>
        <div className="sticky bottom-0 bg-bg-1 border-t border-bg-3 p-3">
          <FoodPrimaryButton onClick={() => onLog({ recipeId: picked.recipe.id, servings })}>
            Add to {mealLabel.toLowerCase()}
          </FoodPrimaryButton>
        </div>
      </FoodSheet>
    )
  }

  return (
    <FoodSheet open onClose={onClose} title="Log a recipe">
      {rows.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="text-sm font-semibold text-white">No recipes yet</div>
          <p className="text-xs text-txt-secondary mt-1">
            Build a recipe once and log it here in two taps.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose()
              setTab('recipes')
            }}
            className="mt-4 h-11 px-4 rounded-xl bg-accent text-white text-sm font-semibold"
          >
            Go to Recipes
          </button>
        </div>
      ) : (
        <>
          {rows.length > 6 ? (
            <div className="p-3 border-b border-bg-3">
              <div className="flex items-center h-12 bg-bg-2 border border-bg-3 rounded-xl px-3 focus-within:border-accent">
                <Search size={18} className="text-txt-muted flex-shrink-0" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search recipes"
                  aria-label="Search recipes"
                  className="flex-1 min-w-0 bg-transparent text-white text-base outline-none px-2 placeholder:text-txt-muted"
                />
              </div>
            </div>
          ) : null}
          {shown.length === 0 ? (
            <p className="px-6 py-10 text-center text-xs text-txt-secondary">No recipe matches "{query.trim()}".</p>
          ) : (
            <ul className="divide-y divide-bg-3">
              {shown.map(({ recipe, totals }) => (
                <li key={recipe.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setServings(1)
                      setRecipeId(recipe.id)
                    }}
                    className="w-full min-h-[56px] px-4 py-2 flex items-center gap-3 text-left active:bg-bg-2"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm text-white font-medium truncate">{recipe.name}</span>
                      <span className="block text-xs text-txt-muted truncate tabular-nums">
                        P {fmtG(totals.perServing.protein)} · C {fmtG(totals.perServing.carbs)} · F{' '}
                        {fmtG(totals.perServing.fat)} g per serving
                      </span>
                    </span>
                    <span className="text-sm text-white tabular-nums flex-shrink-0">
                      {fmtKcal(totals.perServing.kcal)} <span className="text-xs text-txt-muted">kcal</span>
                    </span>
                    <ChevronRight size={16} className="text-txt-muted flex-shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </FoodSheet>
  )
}

export function QuickAddSheet({ mealLabel, onClose, onAdd }) {
  const [name, setName] = useState('')
  const [vals, setVals] = useState({ kcal: '', protein: '', carbs: '', fat: '' })

  const macros = { protein: parseNum(vals.protein), carbs: parseNum(vals.carbs), fat: parseNum(vals.fat) }
  const implied = kcalFromMacros(macros)
  const kcalTyped = vals.kcal.trim() !== ''
  const kcal = kcalTyped ? parseNum(vals.kcal) : implied
  const valid = kcal > 0 || implied > 0

  const add = () => {
    if (!valid) return
    onAdd({ name: name.trim() || 'Quick add', nutrients: { kcal, ...macros } })
  }

  return (
    <FoodSheet open onClose={onClose} title="Quick add">
      <div className="p-4 space-y-4">
        <FoodField
          label="Name (optional)"
          numeric={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Lunch out"
          autoCapitalize="sentences"
        />
        <FoodField
          label="Calories"
          suffix="kcal"
          value={vals.kcal}
          onChange={(e) => setVals((v) => ({ ...v, kcal: e.target.value }))}
          placeholder={implied > 0 ? fmtKcal(implied) : '0'}
        />
        <div className="grid grid-cols-3 gap-3">
          {[
            { key: 'protein', label: 'Protein' },
            { key: 'carbs', label: 'Carbs' },
            { key: 'fat', label: 'Fat' },
          ].map((f) => (
            <FoodField
              key={f.key}
              label={f.label}
              suffix="g"
              value={vals[f.key]}
              onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))}
              placeholder="0"
            />
          ))}
        </div>
        <p className="text-[11px] text-txt-muted min-h-[16px]">
          {!kcalTyped && implied > 0
            ? `Calories left blank: ${fmtKcal(implied)} kcal worked out from the macros.`
            : 'Macros are optional.'}
        </p>
      </div>
      <div className="sticky bottom-0 bg-bg-1 border-t border-bg-3 p-3">
        <FoodPrimaryButton onClick={add} disabled={!valid}>
          Add {fmtKcal(kcal)} kcal to {mealLabel.toLowerCase()}
        </FoodPrimaryButton>
      </div>
    </FoodSheet>
  )
}

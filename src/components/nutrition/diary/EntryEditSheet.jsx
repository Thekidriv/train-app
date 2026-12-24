// src/components/nutrition/diary/EntryEditSheet.jsx
// Edit one diary entry: change the amount (grams or servings) with a live
// preview, move it to another meal, or delete it. Three kinds of entry:
// a food (re-scaled from per-100 values), a recipe (scaled by servings from
// the snapshot) and a quick add (name and numbers typed directly).

import React, { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { MEALS, scaleNutrients, servingGrams, normalizeNutrients, NUTRIENT_KEYS } from '../../../lib/nutrition/macros'
import FoodSheet, { FoodField, FoodStepper, FoodPrimaryButton } from '../shared/FoodSheet'
import { MacroPreview, parseNum, inputNum, fmtAmount, fmtServings, fmtMoney } from '../shared/MacroBits'

export default function EntryEditSheet({ entryId, onClose, onDeleted }) {
  const entry = useNutritionStore((s) => s.diary.find((e) => e.id === entryId))
  if (!entry) return null
  // Keyed so local form state resets when a different entry is opened.
  return <EditBody key={entry.id} entry={entry} onClose={onClose} onDeleted={onDeleted} />
}

function EditBody({ entry, onClose, onDeleted }) {
  const updateEntryGrams = useNutritionStore((s) => s.updateEntryGrams)
  const updateEntry = useNutritionStore((s) => s.updateEntry)
  const deleteEntry = useNutritionStore((s) => s.deleteEntry)

  const kind = entry.food ? 'food' : entry.recipeId ? 'recipe' : 'quick'
  const serving = entry.food ? servingGrams(entry.food) : 0
  const unit = entry.food?.servingUnit === 'ml' ? 'ml' : 'g'
  const baseServings = Number(entry.servings) > 0 ? Number(entry.servings) : 1

  const [meal, setMeal] = useState(entry.meal)
  const [grams, setGrams] = useState(() => inputNum(entry.grams))
  const [servings, setServings] = useState(baseServings)
  const [name, setName] = useState(entry.name)
  const [vals, setVals] = useState(() => ({
    kcal: inputNum(entry.nutrients?.kcal, 0) || '0',
    protein: inputNum(entry.nutrients?.protein),
    carbs: inputNum(entry.nutrients?.carbs),
    fat: inputNum(entry.nutrients?.fat),
  }))

  const g = parseNum(grams)

  const preview = useMemo(() => {
    if (kind === 'food') return scaleNutrients(entry.food.per100, g)
    if (kind === 'recipe') {
      const f = servings / baseServings
      const out = {}
      for (const k of NUTRIENT_KEYS) out[k] = (Number(entry.nutrients?.[k]) || 0) * f
      return out
    }
    return normalizeNutrients({ ...entry.nutrients, ...vals })
  }, [kind, entry, g, servings, baseServings, vals])

  const previewCost =
    kind === 'recipe'
      ? (Number(entry.cost) || 0) * (servings / baseServings)
      : kind === 'food' && entry.grams > 0
        ? ((Number(entry.cost) || 0) / entry.grams) * g
        : 0

  const valid = kind === 'food' ? g > 0 : kind === 'recipe' ? servings > 0 : name.trim().length > 0

  const save = () => {
    if (!valid) return
    if (kind === 'food') {
      if (g !== entry.grams) updateEntryGrams(entry.id, g)
      if (meal !== entry.meal) updateEntry(entry.id, { meal })
    } else if (kind === 'recipe') {
      const f = servings / baseServings
      updateEntry(entry.id, {
        meal,
        servings,
        grams: (Number(entry.grams) || 0) * f,
        nutrients: normalizeNutrients(preview),
        cost: (Number(entry.cost) || 0) * f,
      })
    } else {
      updateEntry(entry.id, { meal, name: name.trim(), nutrients: normalizeNutrients(preview) })
    }
    onClose()
  }

  const remove = () => {
    deleteEntry(entry.id)
    onDeleted?.(entry)
    onClose()
  }

  return (
    <FoodSheet open onClose={onClose} title="Edit entry">
      <div className="p-4 space-y-4">
        {kind === 'quick' ? (
          <FoodField label="Name" numeric={false} value={name} onChange={(e) => setName(e.target.value)} />
        ) : (
          <div>
            <div className="text-white font-bold text-base leading-snug break-words">{entry.name}</div>
            <div className="text-xs text-txt-secondary mt-0.5 truncate">
              {kind === 'recipe' ? 'Recipe' : entry.brand || entry.food?.servingLabel || `${fmtAmount(serving)} ${unit} serving`}
            </div>
          </div>
        )}

        <MacroPreview nutrients={preview} />

        {kind === 'food' ? (
          <>
            <FoodField
              label="Amount"
              suffix={unit}
              value={grams}
              onChange={(e) => setGrams(e.target.value)}
              onFocus={(e) => e.target.select()}
              placeholder="0"
            />
            <FoodStepper
              value={Math.round((g / serving) * 100) / 100}
              onChange={(n) => setGrams(inputNum(n * serving))}
              step={0.5}
              min={0.5}
              label={`servings of ${fmtAmount(serving)} ${unit}`}
              format={fmtServings}
            />
          </>
        ) : null}

        {kind === 'recipe' ? (
          <FoodStepper value={servings} onChange={setServings} step={0.5} min={0.5} label="servings" format={fmtServings} />
        ) : null}

        {kind === 'quick' ? (
          <div className="grid grid-cols-2 gap-3">
            {[
              { key: 'kcal', label: 'Calories', suffix: 'kcal' },
              { key: 'protein', label: 'Protein', suffix: 'g' },
              { key: 'carbs', label: 'Carbs', suffix: 'g' },
              { key: 'fat', label: 'Fat', suffix: 'g' },
            ].map((f) => (
              <FoodField
                key={f.key}
                label={f.label}
                suffix={f.suffix}
                value={vals[f.key]}
                onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))}
                placeholder="0"
              />
            ))}
          </div>
        ) : null}

        <div className="text-xs text-txt-muted min-h-[16px] tabular-nums">
          {previewCost > 0 ? `About ${fmtMoney(previewCost)}` : ''}
        </div>

        <div>
          <div className="text-[11px] font-semibold text-txt-secondary mb-1">Meal</div>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Meal">
            {MEALS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={meal === m.id}
                onClick={() => setMeal(m.id)}
                className={`h-11 rounded-xl text-xs font-semibold border ${
                  meal === m.id ? 'bg-accent/15 border-accent text-accent-light' : 'bg-bg-2 border-bg-3 text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 bg-bg-1 border-t border-bg-3 p-3 flex gap-2">
        <button
          type="button"
          onClick={remove}
          className="h-12 px-4 rounded-xl bg-danger/10 border border-danger/30 text-danger text-sm font-semibold flex items-center gap-2"
        >
          <Trash2 size={16} /> Delete
        </button>
        <FoodPrimaryButton onClick={save} disabled={!valid} className="flex-1">
          Save
        </FoodPrimaryButton>
      </div>
    </FoodSheet>
  )
}

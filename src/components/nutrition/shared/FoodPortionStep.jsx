// src/components/nutrition/shared/FoodPortionStep.jsx
// "How much?" step of the food picker: grams, quick serving chips, a servings
// stepper, live nutrients, favorite toggle and an optional price.

import React, { useMemo, useState } from 'react'
import { Star, ChevronDown, ChevronUp } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { scaleNutrients, servingGrams, foodKey, costFor } from '../../../lib/nutrition/macros'
import { FoodField, FoodStepper, FoodPrimaryButton } from './FoodSheet'
import { MacroPreview, parseNum, inputNum, fmtAmount, fmtServings, fmtMoney } from './MacroBits'

const CHIPS = [0.5, 1, 1.5, 2]

export default function FoodPortionStep({ food, confirmLabel = 'Add', onConfirm }) {
  const key = foodKey(food)
  const isFavorite = useNutritionStore((s) => s.favorites.includes(key))
  const savedPrice = useNutritionStore((s) => s.prices[key])
  const toggleFavorite = useNutritionStore((s) => s.toggleFavorite)
  const touchRecent = useNutritionStore((s) => s.touchRecent)
  const setPrice = useNutritionStore((s) => s.setPrice)
  const clearPrice = useNutritionStore((s) => s.clearPrice)

  const serving = servingGrams(food)
  const unit = food.servingUnit === 'ml' ? 'ml' : 'g'

  const [grams, setGrams] = useState(() => inputNum(serving))
  const [priceOpen, setPriceOpen] = useState(() => !!savedPrice)
  const [priceAmount, setPriceAmount] = useState(() => inputNum(savedPrice?.amount, 2))
  const [priceGrams, setPriceGrams] = useState(() => inputNum(savedPrice?.grams))

  const g = parseNum(grams)
  const servings = g / serving
  const nutrients = useMemo(() => scaleNutrients(food.per100, g), [food, g])

  const pa = parseNum(priceAmount)
  const pg = parseNum(priceGrams)
  const priceValid = pa > 0 && pg > 0
  const pricePartial = !priceValid && (priceAmount.trim() !== '' || priceGrams.trim() !== '')
  const cost = priceValid ? costFor({ amount: pa, grams: pg }, g) : 0

  const setServings = (n) => setGrams(inputNum(n * serving))

  const onFavorite = () => {
    // Keep a copy in Recent so the Favorites list can show it later.
    if (!isFavorite) touchRecent(food)
    toggleFavorite(food)
  }

  const confirm = () => {
    if (!(g > 0)) return
    if (priceValid) {
      if (!savedPrice || savedPrice.amount !== pa || savedPrice.grams !== pg) {
        setPrice(food, { amount: pa, grams: pg })
      }
    } else if (savedPrice && priceAmount.trim() === '' && priceGrams.trim() === '') {
      clearPrice(food)
    }
    onConfirm({ food, grams: g })
  }

  return (
    <div className="flex flex-col min-h-full">
      <div className="p-4 space-y-4 flex-1">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <div className="text-white font-bold text-base leading-snug break-words">{food.name}</div>
            <div className="text-xs text-txt-secondary mt-0.5 truncate">
              {[food.brand, food.servingLabel || `${fmtAmount(serving)} ${unit} serving`].filter(Boolean).join(' · ')}
            </div>
          </div>
          <button
            type="button"
            onClick={onFavorite}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className={`w-11 h-11 flex-shrink-0 rounded-xl border flex items-center justify-center ${
              isFavorite ? 'bg-warn/10 border-warn/40 text-warn' : 'bg-bg-2 border-bg-3 text-txt-secondary'
            }`}
          >
            <Star size={18} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        </div>

        <MacroPreview nutrients={nutrients} showFiber />

        <FoodField
          label="Amount"
          suffix={unit}
          value={grams}
          onChange={(e) => setGrams(e.target.value)}
          onFocus={(e) => e.target.select()}
          placeholder="0"
          aria-label={`Amount in ${unit}`}
        />

        <div className="grid grid-cols-4 gap-2">
          {CHIPS.map((m) => {
            const active = Math.abs(servings - m) < 0.005
            return (
              <button
                key={m}
                type="button"
                onClick={() => setServings(m)}
                className={`h-11 rounded-xl text-sm font-semibold border tabular-nums ${
                  active ? 'bg-accent/15 border-accent text-accent-light' : 'bg-bg-2 border-bg-3 text-white'
                }`}
              >
                {m}x
              </button>
            )
          })}
        </div>

        <FoodStepper
          value={Math.round(servings * 100) / 100}
          onChange={setServings}
          step={0.5}
          min={0.5}
          label={`servings of ${fmtAmount(serving)} ${unit}`}
          format={fmtServings}
        />

        <div className="border border-bg-3 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setPriceOpen((v) => !v)}
            aria-expanded={priceOpen}
            className="w-full min-h-[44px] px-3 flex items-center justify-between text-sm text-txt-secondary"
          >
            <span>
              Price <span className="text-txt-muted">(optional)</span>
            </span>
            <span className="flex items-center gap-2">
              {cost > 0 ? <span className="text-white tabular-nums">{fmtMoney(cost)} for this amount</span> : null}
              {priceOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </span>
          </button>
          {priceOpen ? (
            <div className="px-3 pb-3">
              <div className="flex items-end gap-2">
                <FoodField
                  label="Price"
                  prefix="$"
                  className="flex-1"
                  value={priceAmount}
                  onChange={(e) => setPriceAmount(e.target.value)}
                  placeholder="0.00"
                />
                <span className="h-12 flex items-center text-sm text-txt-muted">for</span>
                <FoodField
                  label="Package size"
                  suffix={unit}
                  className="flex-1"
                  value={priceGrams}
                  onChange={(e) => setPriceGrams(e.target.value)}
                  placeholder="e.g. 500"
                />
              </div>
              <p className="text-[11px] mt-2 min-h-[16px] text-txt-muted">
                {pricePartial ? 'Fill in both fields to save a price.' : 'Used for meal and shopping costs.'}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="sticky bottom-0 bg-bg-1 border-t border-bg-3 p-3">
        <FoodPrimaryButton onClick={confirm} disabled={!(g > 0)}>
          {confirmLabel} · {fmtAmount(g)} {unit}
        </FoodPrimaryButton>
      </div>
    </div>
  )
}

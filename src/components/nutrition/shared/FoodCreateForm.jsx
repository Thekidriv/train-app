// src/components/nutrition/shared/FoodCreateForm.jsx
// Create a custom food. Values can be typed per serving or per 100 g; they
// are converted to per-100 before saving, which is how every Food is stored.

import React, { useMemo, useState } from 'react'
import useNutritionStore from '../../../store/useNutritionStore'
import { kcalFromMacros } from '../../../lib/nutrition/macros'
import { FoodField, FoodPrimaryButton } from './FoodSheet'
import { parseNum, fmtKcal, fmtAmount } from './MacroBits'

const FIELDS = [
  { key: 'kcal', label: 'Calories', suffix: 'kcal' },
  { key: 'protein', label: 'Protein', suffix: 'g' },
  { key: 'carbs', label: 'Carbs', suffix: 'g' },
  { key: 'fat', label: 'Fat', suffix: 'g' },
  { key: 'fiber', label: 'Fiber', suffix: 'g' },
]

export default function FoodCreateForm({ initialName = '', barcode = '', onSaved }) {
  const saveCustomFood = useNutritionStore((s) => s.saveCustomFood)

  const [name, setName] = useState(initialName)
  const [brand, setBrand] = useState('')
  const [code, setCode] = useState(barcode)
  const [serving, setServing] = useState('100')
  const [basis, setBasis] = useState('serving') // 'serving' | '100'
  const [vals, setVals] = useState({ kcal: '', protein: '', carbs: '', fat: '', fiber: '' })
  const [tried, setTried] = useState(false)

  const servingG = parseNum(serving)
  const nameOk = name.trim().length > 0
  const servingOk = servingG > 0
  const kcalOk = vals.kcal.trim() !== '' && parseNum(vals.kcal) >= 0
  const valid = nameOk && servingOk && kcalOk

  const per100 = useMemo(() => {
    const factor = basis === 'serving' && servingG > 0 ? 100 / servingG : 1
    const out = {}
    for (const f of FIELDS) out[f.key] = Math.max(0, parseNum(vals[f.key])) * factor
    return out
  }, [vals, basis, servingG])

  // Gentle sanity check: typed calories far from what the macros imply.
  const implied = kcalFromMacros(per100)
  const mismatch =
    kcalOk && implied > 20 && per100.kcal > 0 && Math.abs(implied - per100.kcal) / Math.max(implied, per100.kcal) > 0.35

  const save = () => {
    setTried(true)
    if (!valid) return
    const saved = saveCustomFood({
      name: name.trim(),
      brand: brand.trim(),
      source: 'custom',
      barcode: code.trim(),
      servingSize: servingG,
      servingUnit: 'g',
      servingLabel: '',
      per100,
    })
    onSaved?.(saved)
  }

  return (
    <div className="flex flex-col min-h-full">
      <div className="p-4 space-y-4 flex-1">
        <FoodField
          label="Name"
          numeric={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Greek yogurt"
          autoCapitalize="sentences"
          enterKeyHint="next"
        />
        <div className="grid grid-cols-2 gap-3">
          <FoodField
            label="Brand (optional)"
            numeric={false}
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="Brand"
          />
          <FoodField
            label="Serving size"
            suffix="g"
            value={serving}
            onChange={(e) => setServing(e.target.value)}
            onFocus={(e) => e.target.select()}
            placeholder="100"
          />
        </div>

        <div>
          <div className="text-[11px] font-semibold text-txt-secondary mb-1">Nutrition values are</div>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Nutrition values are">
            {[
              { id: 'serving', label: servingOk ? `Per serving (${fmtAmount(servingG)} g)` : 'Per serving' },
              { id: '100', label: 'Per 100 g' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={basis === b.id}
                onClick={() => setBasis(b.id)}
                className={`h-11 rounded-xl text-sm font-semibold border ${
                  basis === b.id ? 'bg-accent/15 border-accent text-accent-light' : 'bg-bg-2 border-bg-3 text-white'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {FIELDS.map((f) => (
            <FoodField
              key={f.key}
              label={f.label}
              suffix={f.suffix}
              className={f.key === 'kcal' ? 'col-span-2' : ''}
              value={vals[f.key]}
              onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))}
              placeholder="0"
            />
          ))}
          <FoodField
            label="Barcode (optional)"
            inputMode="numeric"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="None"
          />
        </div>

        <p className="text-[11px] min-h-[32px] text-txt-muted" aria-live="polite">
          {tried && !valid ? (
            <span className="text-danger">
              {!nameOk ? 'Give the food a name.' : !servingOk ? 'Serving size must be more than 0 g.' : 'Enter the calories.'}
            </span>
          ) : mismatch ? (
            <span className="text-warn">
              The macros add up to about {fmtKcal(basis === 'serving' && servingOk ? (implied * servingG) / 100 : implied)}{' '}
              kcal. Check the numbers if that looks off.
            </span>
          ) : basis === 'serving' && servingOk && kcalOk ? (
            `Saved as ${fmtKcal(per100.kcal)} kcal per 100 g.`
          ) : (
            'Copy the numbers from the label. You can leave macros blank.'
          )}
        </p>
      </div>

      <div className="sticky bottom-0 bg-bg-1 border-t border-bg-3 p-3">
        <FoodPrimaryButton onClick={save}>Save food</FoodPrimaryButton>
      </div>
    </div>
  )
}

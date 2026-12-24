import { describe, it, expect } from 'vitest'
import {
  scaleNutrients, sumNutrients, divideNutrients, roundNutrients, kcalFromMacros,
  toISO, fromISO, addDays, weekOf, foodKey, servingGrams, costFor, recipeTotals,
  diaryTotals, pct, weeklyWeightRate, normalizeNutrients,
} from './macros'

const rice = { id: 'staple:rice', name: 'Rice, cooked', per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 } }
const salmon = { id: 'staple:salmon', name: 'Salmon, cooked', per100: { kcal: 206, protein: 22, carbs: 0, fat: 12 } }

describe('nutrient math', () => {
  it('scales per-100 g values by grams', () => {
    const n = scaleNutrients(rice.per100, 250)
    expect(n.kcal).toBeCloseTo(325)
    expect(n.protein).toBeCloseTo(6.75)
    expect(n.fiber).toBe(0)
  })

  it('treats missing or bad values as zero', () => {
    expect(normalizeNutrients({ kcal: 'abc', protein: '12.5' })).toMatchObject({ kcal: 0, protein: 12.5, fat: 0 })
    expect(scaleNutrients(undefined, 100).kcal).toBe(0)
    expect(scaleNutrients(rice.per100, 'x').kcal).toBe(0)
  })

  it('sums, divides and rounds', () => {
    const total = sumNutrients([scaleNutrients(rice.per100, 200), scaleNutrients(salmon.per100, 150), null])
    expect(total.kcal).toBeCloseTo(260 + 309)
    const per = divideNutrients(total, 2)
    expect(per.kcal).toBeCloseTo(284.5)
    expect(roundNutrients(per).kcal).toBe(285)
    expect(roundNutrients({ protein: 19.24 }).protein).toBe(19.2)
    expect(divideNutrients(total, 0).kcal).toBeCloseTo(total.kcal)
  })

  it('computes calories from macros', () => {
    expect(kcalFromMacros({ protein: 130, carbs: 405, fat: 95 })).toBe(130 * 4 + 405 * 4 + 95 * 9)
  })

  it('computes percent of target safely', () => {
    expect(pct(1500, 3000)).toBe(50)
    expect(pct(10, 0)).toBe(0)
    expect(pct(-5, 100)).toBe(0)
  })
})

describe('dates', () => {
  it('round-trips local dates without UTC drift', () => {
    expect(toISO(fromISO('2026-12-24'))).toBe('2026-12-24')
    expect(toISO(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('adds days across month, year and DST boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09')
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02')
  })

  it('builds a Sunday-start week', () => {
    const w = weekOf('2026-12-24') // a Thursday
    expect(w).toHaveLength(7)
    expect(w[0]).toBe('2026-12-20')
    expect(w[6]).toBe('2026-12-26')
    expect(fromISO(w[0]).getDay()).toBe(0)
  })
})

describe('foods and costs', () => {
  it('keys foods by barcode, then id, then name', () => {
    expect(foodKey({ barcode: '012345678905', id: 'x' })).toBe('bc:012345678905')
    expect(foodKey({ id: 'staple:rice' })).toBe('id:staple:rice')
    expect(foodKey({ name: ' Oats ', brand: 'Acme' })).toBe('nm:oats|acme')
    expect(foodKey(null)).toBe('')
  })

  it('falls back to 100 g servings', () => {
    expect(servingGrams({ servingSize: 50 })).toBe(50)
    expect(servingGrams({})).toBe(100)
  })

  it('prices by weight and returns 0 when unknown', () => {
    expect(costFor({ amount: 6, grams: 454 }, 227)).toBeCloseTo(3)
    expect(costFor(undefined, 200)).toBe(0)
    expect(costFor({ amount: 5, grams: 0 }, 200)).toBe(0)
  })
})

describe('recipes and diary', () => {
  const recipe = {
    servings: 2,
    ingredients: [
      { id: 'a', food: rice, grams: 400 },
      { id: 'b', food: salmon, grams: 300 },
    ],
  }

  it('totals a recipe per serving with costs', () => {
    const prices = { 'id:staple:salmon': { amount: 12, grams: 454 } }
    const t = recipeTotals(recipe, prices)
    expect(t.total.kcal).toBeCloseTo(520 + 618)
    expect(t.perServing.kcal).toBeCloseTo(569)
    expect(t.perServing.protein).toBeCloseTo((10.8 + 66) / 2)
    expect(t.grams).toBe(700)
    expect(t.gramsPerServing).toBe(350)
    expect(t.cost).toBeCloseTo((12 / 454) * 300)
    expect(t.costPerServing).toBeCloseTo(t.cost / 2)
  })

  it('handles empty recipes', () => {
    const t = recipeTotals({ servings: 0, ingredients: [] })
    expect(t.total.kcal).toBe(0)
    expect(t.perServing.kcal).toBe(0)
    expect(t.cost).toBe(0)
  })

  it('totals diary entries', () => {
    const t = diaryTotals([{ nutrients: { kcal: 500, protein: 30 } }, { nutrients: { kcal: 250, protein: 10 } }, {}])
    expect(t.kcal).toBe(750)
    expect(t.protein).toBe(40)
  })
})

describe('weight trend', () => {
  it('needs at least a week of data', () => {
    expect(weeklyWeightRate([])).toBeNull()
    expect(weeklyWeightRate([{ date: '2026-12-01', lb: 148 }, { date: '2026-12-04', lb: 149 }])).toBeNull()
  })

  it('finds a steady weekly gain', () => {
    const weights = Array.from({ length: 5 }, (_, i) => ({ date: addDays('2026-11-01', i * 7), lb: 148 + i * 0.75 }))
    expect(weeklyWeightRate(weights)).toBeCloseTo(0.75, 2)
  })

  it('ignores invalid rows', () => {
    const weights = [
      { date: '2026-11-01', lb: 148 },
      { date: '2026-11-05', lb: 0 },
      null,
      { date: '2026-11-15', lb: 150 },
    ]
    expect(weeklyWeightRate(weights)).toBeCloseTo(1, 2)
  })
})

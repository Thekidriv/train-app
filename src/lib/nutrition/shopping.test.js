import { describe, it, expect } from 'vitest'
import {
  buildShoppingList, planItemsForWeek, weekSpend, weeklySpendSeries, shoppingTotals,
  avgCostPerLoggedDay, formatGrams, formatMoney, shoppingListText,
} from './shopping'
import { weekOf, foodKey } from './macros'

const rice = { id: 'rice', name: 'Rice', brand: '', barcode: '', servingUnit: 'g' }
const chicken = { id: 'chicken', name: 'Chicken breast', brand: '', barcode: '', servingUnit: 'g' }
const oil = { id: 'oil', name: 'Olive oil', brand: '', barcode: '123', servingUnit: 'ml' }

const bowl = {
  id: 'r1', name: 'Chicken rice bowl', servings: 2,
  ingredients: [
    { id: 'a', food: rice, grams: 200 },
    { id: 'b', food: chicken, grams: 400 },
  ],
}
const stirFry = {
  id: 'r2', name: 'Stir fry', servings: 4,
  ingredients: [
    { id: 'c', food: rice, grams: 400 },
    { id: 'd', food: oil, grams: 40 },
  ],
}
const recipes = [bowl, stirFry]

describe('buildShoppingList', () => {
  it('scales ingredients by portions / servings', () => {
    const list = buildShoppingList([{ id: 'p', recipeId: 'r1', portions: 2.5 }], recipes, {})
    const byName = Object.fromEntries(list.map((r) => [r.name, r]))
    expect(byName['Rice'].grams).toBeCloseTo(250)
    expect(byName['Chicken breast'].grams).toBeCloseTo(500)
  })

  it('merges the same food across recipes and plan items, sorted by name', () => {
    const list = buildShoppingList(
      [
        { id: 'p1', recipeId: 'r1', portions: 2 },
        { id: 'p2', recipeId: 'r2', portions: 2 },
        { id: 'p3', recipeId: 'r1', portions: 1 },
      ],
      recipes,
      {}
    )
    expect(list.map((r) => r.name)).toEqual(['Chicken breast', 'Olive oil', 'Rice'])
    const r = list.find((x) => x.key === foodKey(rice))
    expect(r.grams).toBeCloseTo(200 + 200 + 100)
    expect(r.recipes).toEqual(['Chicken rice bowl', 'Stir fry'])
    expect(list.find((x) => x.key === 'bc:123').grams).toBeCloseTo(20)
  })

  it('prices rows from the price map and uses 0 when a price is missing', () => {
    const prices = { [foodKey(rice)]: { amount: 4, grams: 1000 }, [foodKey(oil)]: { amount: 0, grams: 500 } }
    const list = buildShoppingList(
      [{ id: 'p1', recipeId: 'r1', portions: 2 }, { id: 'p2', recipeId: 'r2', portions: 4 }],
      recipes,
      prices
    )
    const byName = Object.fromEntries(list.map((r) => [r.name, r]))
    expect(byName['Rice'].cost).toBeCloseTo(2.4)
    expect(byName['Chicken breast'].cost).toBe(0)
    expect(byName['Olive oil'].cost).toBe(0)
    const totals = shoppingTotals(list, prices)
    expect(totals.total).toBeCloseTo(2.4)
    expect(totals.unpriced).toBe(2)
    expect(totals.priced).toBe(1)
  })

  it('skips plan items whose recipe no longer exists', () => {
    const list = buildShoppingList(
      [{ id: 'p1', recipeId: 'gone', portions: 3 }, { id: 'p2', recipeId: 'r1', portions: 2 }],
      recipes,
      {}
    )
    expect(list).toHaveLength(2)
    expect(buildShoppingList([{ id: 'p1', recipeId: 'gone', portions: 3 }], recipes, {})).toEqual([])
  })

  it('copes with empty input and bad numbers', () => {
    expect(buildShoppingList()).toEqual([])
    expect(buildShoppingList(null, null, null)).toEqual([])
    const odd = { id: 'r3', name: 'Odd', servings: 0, ingredients: [{ id: 'x', food: rice, grams: 100 }, { id: 'y', food: chicken, grams: 0 }] }
    const list = buildShoppingList([{ id: 'p', recipeId: 'r3', portions: 0 }], [odd], {})
    expect(list).toHaveLength(1)
    expect(list[0].grams).toBe(100)
  })
})

describe('week helpers', () => {
  const week = weekOf('2026-12-23') // Sun Dec 20 .. Sat Dec 26

  it('weekOf is Sunday-start', () => {
    expect(week[0]).toBe('2026-12-20')
    expect(week[6]).toBe('2026-12-26')
  })

  it('planItemsForWeek keeps only items in the week', () => {
    const plan = [{ id: 1, date: '2026-12-19' }, { id: 2, date: '2026-12-20' }, { id: 3, date: '2026-12-26' }, { id: 4, date: '2026-12-27' }]
    expect(planItemsForWeek(plan, week).map((p) => p.id)).toEqual([2, 3])
    expect(planItemsForWeek(undefined, week)).toEqual([])
  })

  const trips = [
    { id: 'a', date: '2026-12-20', amount: 80, kind: 'groceries' },
    { id: 'b', date: '2026-12-24', amount: 35.5, kind: 'groceries' },
    { id: 'c', date: '2026-12-24', amount: 22, kind: 'eating-out' },
    { id: 'd', date: '2026-12-14', amount: 100, kind: 'groceries' },
    { id: 'e', date: '2026-12-22', amount: 10 }, // no kind: counts as groceries
  ]

  it('weekSpend sums by kind inside the week', () => {
    expect(weekSpend(trips, week)).toBeCloseTo(125.5)
    expect(weekSpend(trips, week, 'eating-out')).toBe(22)
    expect(weekSpend(trips, week, null)).toBeCloseTo(147.5)
    expect(weekSpend([], week)).toBe(0)
  })

  it('weeklySpendSeries returns the last N weeks, oldest first', () => {
    const series = weeklySpendSeries(trips, '2026-12-23', 8)
    expect(series).toHaveLength(8)
    expect(series[7]).toMatchObject({ weekStart: '2026-12-20', label: '12/20', spend: 125.5 })
    expect(series[6]).toMatchObject({ weekStart: '2026-12-13', spend: 100 })
    expect(series[0].weekStart).toBe('2026-11-01')
    expect(series[0].spend).toBe(0)
  })
})

describe('avgCostPerLoggedDay', () => {
  it('averages over days that have a cost', () => {
    const diary = [
      { date: '2026-12-20', cost: 6 }, { date: '2026-12-20', cost: 4 },
      { date: '2026-12-21', cost: 20 }, { date: '2026-12-22', cost: 0 },
    ]
    expect(avgCostPerLoggedDay(diary)).toEqual({ avg: 15, days: 2, total: 30 })
    expect(avgCostPerLoggedDay(diary, '2026-12-21')).toEqual({ avg: 20, days: 1, total: 20 })
  })
  it('is null with no costs', () => {
    expect(avgCostPerLoggedDay([{ date: '2026-12-20', cost: 0 }])).toBeNull()
    expect(avgCostPerLoggedDay()).toBeNull()
  })
})

describe('formatting', () => {
  it('formatGrams', () => {
    expect(formatGrams(850)).toBe('850 g')
    expect(formatGrams(1200)).toBe('1.2 kg')
    expect(formatGrams(1000)).toBe('1 kg')
    expect(formatGrams(12400)).toBe('12 kg')
    expect(formatGrams(7.25)).toBe('7.3 g')
    expect(formatGrams(1500, 'ml')).toBe('1.5 L')
    expect(formatGrams(250, 'ml')).toBe('250 ml')
    expect(formatGrams(undefined)).toBe('0 g')
  })
  it('formatMoney', () => {
    expect(formatMoney(12.5)).toBe('$12.50')
    expect(formatMoney(189.6, { whole: true })).toBe('$190')
    expect(formatMoney(-3)).toBe('-$3.00')
  })
  it('shoppingListText leaves out ticked rows', () => {
    const list = buildShoppingList([{ id: 'p', recipeId: 'r2', portions: 4 }], recipes, {})
    const text = shoppingListText({
      list,
      extras: [{ id: 'x', name: 'Paper towels', qty: '2', checked: false }, { id: 'y', name: 'Soap', qty: '', checked: true }],
      checked: { [`2026-12-20|${foodKey(rice)}`]: true },
      weekStart: '2026-12-20',
      title: 'Groceries',
    })
    expect(text).toBe('Groceries\n- Olive oil: 40 ml\n- Paper towels: 2')
  })
})

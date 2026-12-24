import { describe, it, expect } from 'vitest'
import { STARTER_RECIPES } from './starterRecipes'
import { STAPLES } from './staples'
import { recipeTotals, kcalFromMacros } from './macros'

const staplesById = new Map(STAPLES.map((f) => [f.id, f]))
const ingredients = STARTER_RECIPES.flatMap((r) => r.ingredients.map((i) => ({ recipe: r.name, ...i })))

describe('starter recipes', () => {
  it('have unique names, servings and weighed ingredients', () => {
    expect(STARTER_RECIPES.length).toBeGreaterThan(0)
    expect(new Set(STARTER_RECIPES.map((r) => r.name)).size).toBe(STARTER_RECIPES.length)
    for (const r of STARTER_RECIPES) {
      expect(r.name).toBeTruthy()
      expect(r.servings).toBeGreaterThan(0)
      expect(r.ingredients.length).toBeGreaterThan(1)
      for (const i of r.ingredients) expect(i.grams).toBeGreaterThan(0)
      const perServing = recipeTotals(r).perServing
      expect(perServing.kcal).toBeGreaterThan(200)
      expect(perServing.kcal).toBeLessThan(1300)
    }
  })

  it('use per-100 g values whose calories agree with their macros', () => {
    for (const { food } of ingredients) {
      const p = food.per100
      expect(p.protein + p.carbs + p.fat).toBeLessThanOrEqual(100.5)
      const fromMacros = kcalFromMacros(p)
      expect(Math.abs(fromMacros - p.kcal)).toBeLessThanOrEqual(Math.max(25, p.kcal * 0.15))
    }
  })

  // Prices and the shopping list are keyed by food id: the same food must not
  // exist under one id in a starter recipe and another in the staples list.
  it('share ids with the staples list for foods that are in both', () => {
    const shared = [
      'salmon-raw', 'cod-raw', 'chicken-thigh-raw', 'egg-whole-raw', 'greek-yogurt-2', 'whey-protein',
      'white-rice-dry', 'potato-raw', 'oats-rolled-dry', 'bell-pepper-raw', 'peanut-butter', 'miso',
    ]
    const used = new Set(ingredients.map((i) => i.food.id))
    for (const slug of shared) {
      expect(staplesById.has(`staple:${slug}`)).toBe(true)
      expect(used.has(`staple:${slug}`)).toBe(true)
    }
    for (const { food } of ingredients) {
      const staple = staplesById.get(food.id)
      if (!staple) continue
      expect(Math.abs(staple.per100.kcal - food.per100.kcal)).toBeLessThanOrEqual(staple.per100.kcal * 0.05 + 1)
    }
  })

  it('follow the house rules: no pork, no shellfish, never meat with dairy', () => {
    const banned = /pork|bacon|\bham\b|prosciutto|pepperoni|salami|lard|shrimp|prawn|crab|lobster|clam|oyster|mussel|scallops?\b|squid|calamari/i
    const meat = /chicken|beef|steak|lamb|turkey|veal|duck/i
    const dairy = /milk|yogurt|cheese|butter\b|cream|whey|casein|ghee|kefir/i
    const notDairy = /peanut butter|almond butter|oat milk|soy milk|almond milk|coconut milk/i
    for (const r of STARTER_RECIPES) {
      const names = r.ingredients.map((i) => i.food.name)
      for (const n of names) expect(banned.test(n)).toBe(false)
      const hasMeat = names.some((n) => meat.test(n))
      const hasDairy = names.some((n) => dairy.test(n) && !notDairy.test(n))
      expect(hasMeat && hasDairy).toBe(false)
    }
  })
})

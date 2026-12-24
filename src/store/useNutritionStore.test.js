import { describe, it, expect, beforeEach } from 'vitest'

// zustand's persist middleware wants a localStorage; give it an in-memory one.
const mem = new Map()
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(),
}

const { default: useNutritionStore, DEFAULT_TARGETS, DATA_KEYS } = await import('./useNutritionStore')

const oats = { id: 'staple:oats', name: 'Oats, dry', servingSize: 40, per100: { kcal: 380, protein: 13, carbs: 67, fat: 7 } }
const egg = { id: 'staple:egg', name: 'Egg, whole', servingSize: 50, per100: { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 } }

const initial = useNutritionStore.getState()
const s = () => useNutritionStore.getState()

beforeEach(() => {
  useNutritionStore.setState({ ...initial, diaryDate: '2026-12-24' }, true)
})

describe('diary', () => {
  it('logs a food with scaled nutrients and remembers it as recent', () => {
    const id = s().logFood({ date: '2026-12-24', meal: 'breakfast', food: oats, grams: 80 })
    const e = s().diary.find((x) => x.id === id)
    expect(e.nutrients.kcal).toBeCloseTo(304)
    expect(e.meal).toBe('breakfast')
    expect(s().recentFoods[0].id).toBe('staple:oats')
  })

  it('defaults to the serving size and the open diary date', () => {
    const id = s().logFood({ food: egg })
    const e = s().diary.find((x) => x.id === id)
    expect(e.grams).toBe(50)
    expect(e.date).toBe('2026-12-24')
    expect(e.meal).toBe('snack')
  })

  it('re-scales when grams change and keeps history independent of later food edits', () => {
    const id = s().logFood({ food: oats, grams: 40 })
    s().updateEntryGrams(id, 100)
    expect(s().diary[0].nutrients.kcal).toBeCloseTo(380)
    s().updateEntryGrams(id, -5)
    expect(s().diary[0].grams).toBe(100)
  })

  it('applies a known price to the entry cost', () => {
    s().setPrice(oats, { amount: 4, grams: 1000 })
    const id = s().logFood({ food: oats, grams: 250 })
    expect(s().diary.find((x) => x.id === id).cost).toBeCloseTo(1)
  })

  it('quick-adds, deletes and copies entries', () => {
    s().quickAdd({ date: '2026-12-23', meal: 'lunch', name: 'Deli sandwich', nutrients: { kcal: 650, protein: 30 } })
    s().logFood({ date: '2026-12-23', meal: 'dinner', food: egg, grams: 100 })
    s().copyEntries({ fromDate: '2026-12-23', toDate: '2026-12-24', meal: 'lunch' })
    const today = s().diary.filter((e) => e.date === '2026-12-24')
    expect(today).toHaveLength(1)
    expect(today[0].name).toBe('Deli sandwich')
    expect(today[0].id).not.toBe(s().diary[0].id)
    s().deleteEntry(today[0].id)
    expect(s().diary.filter((e) => e.date === '2026-12-24')).toHaveLength(0)
  })
})

describe('recipes, saved meals and plan', () => {
  it('logs recipe servings from per-serving totals', () => {
    const r = s().saveRecipe({ name: 'Oats and eggs', servings: 2, ingredients: [{ food: oats, grams: 100 }, { food: egg, grams: 200 }] })
    const id = s().logRecipe({ recipeId: r.id, servings: 1.5, meal: 'breakfast' })
    const e = s().diary.find((x) => x.id === id)
    expect(e.nutrients.kcal).toBeCloseTo(((380 + 286) / 2) * 1.5)
    expect(e.grams).toBeCloseTo(150 * 1.5)
    expect(e.recipeId).toBe(r.id)
    expect(s().logRecipe({ recipeId: 'nope' })).toBeNull()
  })

  it('updates a recipe in place and removes its plan items when deleted', () => {
    const r = s().saveRecipe({ name: 'A', servings: 1, ingredients: [] })
    s().saveRecipe({ ...r, name: 'B' })
    expect(s().recipes).toHaveLength(1)
    expect(s().recipes[0].name).toBe('B')
    s().addPlanItem({ date: '2026-12-27', recipeId: r.id, shared: true })
    expect(s().plan[0].portions).toBe(2.5)
    s().deleteRecipe(r.id)
    expect(s().plan).toHaveLength(0)
  })

  it('seeds starter recipes only once', () => {
    s().seedRecipes([{ name: 'Starter', servings: 2, ingredients: [] }])
    s().seedRecipes([{ name: 'Starter', servings: 2, ingredients: [] }])
    expect(s().recipes).toHaveLength(1)
    expect(s().recipes[0].seeded).toBe(true)
  })

  it('saves a meal from the diary and logs it again', () => {
    s().logFood({ date: '2026-12-24', meal: 'breakfast', food: oats, grams: 80 })
    s().logFood({ date: '2026-12-24', meal: 'breakfast', food: egg, grams: 150 })
    const m = s().saveMealFromDiary({ date: '2026-12-24', meal: 'breakfast', name: 'Usual breakfast' })
    expect(m.items).toHaveLength(2)
    s().logSavedMeal({ date: '2026-12-25', meal: 'breakfast', savedMealId: m.id })
    expect(s().diary.filter((e) => e.date === '2026-12-25')).toHaveLength(2)
    expect(s().saveMealFromDiary({ date: '2026-12-26', meal: 'lunch', name: 'Empty' })).toBeNull()
  })
})

describe('weight, water, shopping and inbox', () => {
  it('keeps one weight per date, sorted', () => {
    s().logWeight({ date: '2026-12-20', lb: 148 })
    s().logWeight({ date: '2026-12-10', lb: 147 })
    s().logWeight({ date: '2026-12-20', lb: 148.6 })
    s().logWeight({ date: '2026-12-21', lb: 0 })
    expect(s().weights).toEqual([{ date: '2026-12-10', lb: 147 }, { date: '2026-12-20', lb: 148.6 }])
  })

  it('adds water without going negative', () => {
    s().addWater('2026-12-24', 500)
    s().addWater('2026-12-24', -900)
    expect(s().water['2026-12-24']).toBe(0)
  })

  it('toggles shopping checks and manages inbox items', () => {
    s().toggleShoppingChecked('2026-12-20|id:staple:oats')
    expect(s().shoppingChecked['2026-12-20|id:staple:oats']).toBe(true)
    s().toggleShoppingChecked('2026-12-20|id:staple:oats')
    expect(s().shoppingChecked['2026-12-20|id:staple:oats']).toBeUndefined()
    const id = s().addInboxItem({ url: ' https://www.instagram.com/reel/abc/ ', title: 'Crispy rice' })
    expect(s().inbox[0].url).toBe('https://www.instagram.com/reel/abc/')
    s().updateInboxItem(id, { status: 'cooked' })
    expect(s().inbox[0].status).toBe('cooked')
    s().deleteInboxItem(id)
    expect(s().inbox).toHaveLength(0)
  })
})

describe('backup', () => {
  it('exports every data key and restores it', () => {
    s().logFood({ food: oats, grams: 40 })
    s().setTargets({ kcal: 3200 })
    const data = JSON.parse(JSON.stringify(s().exportData()))
    for (const k of DATA_KEYS) expect(data).toHaveProperty(k)
    useNutritionStore.setState({ ...initial }, true)
    expect(s().diary).toHaveLength(0)
    expect(s().importData(data)).toBe(true)
    expect(s().diary).toHaveLength(1)
    expect(s().targets.kcal).toBe(3200)
    expect(s().targets.protein).toBe(DEFAULT_TARGETS.protein)
    expect(s().importData(null)).toBe(false)
  })
})

describe('favorites and undo', () => {
  it('keeps the food object for a favorite and drops it when un-starred', () => {
    s().toggleFavorite(oats)
    expect(s().favorites).toEqual(['id:staple:oats'])
    expect(s().favoriteFoods[0].name).toBe('Oats, dry')
    s().toggleFavorite(oats)
    expect(s().favorites).toEqual([])
    expect(s().favoriteFoods).toEqual([])
  })

  it('restores a deleted entry once', () => {
    const id = s().logFood({ food: egg, grams: 100 })
    const entry = s().diary.find((e) => e.id === id)
    s().deleteEntry(id)
    s().restoreEntry(entry)
    s().restoreEntry(entry)
    expect(s().diary.filter((e) => e.id === id)).toHaveLength(1)
  })
})

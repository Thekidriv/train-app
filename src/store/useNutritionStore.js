// src/store/useNutritionStore.js
// Single source of truth for everything nutrition: diary, foods, recipes,
// saved meals, weight, water, targets, prices, meal plan, shopping, grocery
// spend, and the inspiration inbox. Persisted to localStorage (local-first);
// optional Google Sheets sync lives in src/lib/nutrition/sync.js.
//
// Data shapes are documented in docs/NUTRITION.md. Keep them in step.

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nanoid } from './nanoid'
import { scaleNutrients, normalizeNutrients, foodKey, costFor, todayISO, recipeTotals } from '../lib/nutrition/macros'

export const STORAGE_KEY = 'grind-nutrition-v1'

export const DEFAULT_TARGETS = {
  kcal: 3000,
  protein: 130,
  carbs: 405,
  fat: 95,
  waterMl: 3000,
  weeklyBudget: 190, // groceries, USD
  goalWeightLb: 170,
  gainPerWeekLb: 0.75,
}

const RECENT_LIMIT = 40

/** Keys that make up the user's data (used by export, import and sync). */
export const DATA_KEYS = [
  'targets', 'diary', 'customFoods', 'recentFoods', 'favorites', 'favoriteFoods', 'recipes',
  'savedMeals', 'weights', 'water', 'prices', 'plan', 'shoppingChecked',
  'shoppingExtras', 'groceryTrips', 'inbox', 'prefs',
]

function cleanFood(food) {
  return {
    id: food.id || nanoid(),
    name: String(food.name || 'Unnamed food').trim(),
    brand: String(food.brand || '').trim(),
    source: food.source || 'custom',
    barcode: food.barcode ? String(food.barcode) : '',
    servingSize: Number(food.servingSize) > 0 ? Number(food.servingSize) : 100,
    servingUnit: food.servingUnit === 'ml' ? 'ml' : 'g',
    servingLabel: String(food.servingLabel || '').trim(),
    per100: normalizeNutrients(food.per100),
  }
}

const useNutritionStore = create(
  persist(
    (set, get) => ({
      // ─── Navigation inside the Food tab ───────────────────────────
      tab: 'diary', // 'diary' | 'recipes' | 'plan' | 'inbox' | 'body'
      diaryDate: todayISO(),
      setTab: (tab) => set({ tab }),
      setDiaryDate: (diaryDate) => set({ diaryDate }),
      // Ask the Recipes tab to open one recipe (used by Inbox and Plan).
      openRecipeId: null,
      openRecipe: (recipeId) => set({ tab: 'recipes', openRecipeId: recipeId }),
      clearOpenRecipe: () => set({ openRecipeId: null }),

      // ─── Targets and preferences ──────────────────────────────────
      targets: { ...DEFAULT_TARGETS },
      setTargets: (updates) => set((s) => ({ targets: { ...s.targets, ...updates } })),
      resetTargets: () => set({ targets: { ...DEFAULT_TARGETS } }),

      prefs: {
        usdaApiKey: '',        // optional; DEMO_KEY is used when empty
        weightUnit: 'lb',      // 'lb' | 'kg' (stored values are always lb)
        waterStepMl: 250,
        sharedPortions: 2.5,   // default portions when cooking for two
        syncEnabled: false,
        lastSyncAt: null,
      },
      setPrefs: (updates) => set((s) => ({ prefs: { ...s.prefs, ...updates } })),

      // ─── Diary ────────────────────────────────────────────────────
      // entry: { id, date, meal, name, brand, grams, nutrients, cost,
      //          food (snapshot or null), recipeId, servings, createdAt }
      diary: [],

      /** Log `grams` of a food to a meal. Returns the new entry id. */
      logFood: ({ date, meal, food, grams }) => {
        const f = cleanFood(food)
        const g = Number(grams) > 0 ? Number(grams) : f.servingSize
        const price = get().prices[foodKey(f)]
        const entry = {
          id: nanoid(),
          date: date || get().diaryDate,
          meal: meal || 'snack',
          name: f.name,
          brand: f.brand,
          grams: g,
          nutrients: scaleNutrients(f.per100, g),
          cost: costFor(price, g),
          food: f,
          recipeId: null,
          servings: null,
          createdAt: new Date().toISOString(),
        }
        set((s) => ({ diary: [...s.diary, entry] }))
        get().touchRecent(f)
        return entry.id
      },

      /** Log servings of a recipe to a meal. Returns the new entry id. */
      logRecipe: ({ date, meal, recipeId, servings = 1 }) => {
        const recipe = get().recipes.find((r) => r.id === recipeId)
        if (!recipe) return null
        const n = Number(servings) > 0 ? Number(servings) : 1
        const t = recipeTotals(recipe, get().prices)
        const nutrients = {}
        for (const k of Object.keys(t.perServing)) nutrients[k] = t.perServing[k] * n
        const entry = {
          id: nanoid(),
          date: date || get().diaryDate,
          meal: meal || 'dinner',
          name: recipe.name,
          brand: 'Recipe',
          grams: t.gramsPerServing * n,
          nutrients,
          cost: t.costPerServing * n,
          food: null,
          recipeId,
          servings: n,
          createdAt: new Date().toISOString(),
        }
        set((s) => ({ diary: [...s.diary, entry] }))
        return entry.id
      },

      /** Log calories and macros directly, with no food behind them. */
      quickAdd: ({ date, meal, name, nutrients }) => {
        const entry = {
          id: nanoid(),
          date: date || get().diaryDate,
          meal: meal || 'snack',
          name: String(name || 'Quick add').trim(),
          brand: '',
          grams: 0,
          nutrients: normalizeNutrients(nutrients),
          cost: 0,
          food: null,
          recipeId: null,
          servings: null,
          createdAt: new Date().toISOString(),
        }
        set((s) => ({ diary: [...s.diary, entry] }))
        return entry.id
      },

      /** Change the amount of a food entry (re-scales nutrients and cost). */
      updateEntryGrams: (entryId, grams) =>
        set((s) => ({
          diary: s.diary.map((e) => {
            if (e.id !== entryId || !e.food) return e
            const g = Number(grams) > 0 ? Number(grams) : e.grams
            return {
              ...e,
              grams: g,
              nutrients: scaleNutrients(e.food.per100, g),
              cost: costFor(s.prices[foodKey(e.food)], g),
            }
          }),
        })),

      updateEntry: (entryId, updates) =>
        set((s) => ({ diary: s.diary.map((e) => (e.id === entryId ? { ...e, ...updates } : e)) })),

      deleteEntry: (entryId) => set((s) => ({ diary: s.diary.filter((e) => e.id !== entryId) })),

      /** Put back an entry that was just deleted (used for Undo). */
      restoreEntry: (entry) =>
        set((s) => (entry && !s.diary.some((e) => e.id === entry.id) ? { diary: [...s.diary, entry] } : {})),

      /** Copy every entry of one meal (or the whole day) to another date. */
      copyEntries: ({ fromDate, toDate, meal = null }) =>
        set((s) => {
          const src = s.diary.filter((e) => e.date === fromDate && (!meal || e.meal === meal))
          const copies = src.map((e) => ({
            ...e,
            id: nanoid(),
            date: toDate,
            createdAt: new Date().toISOString(),
          }))
          return { diary: [...s.diary, ...copies] }
        }),

      // ─── Foods ────────────────────────────────────────────────────
      customFoods: [],
      recentFoods: [],
      favorites: [], // array of foodKey strings
      favoriteFoods: [], // the food objects behind `favorites`, so they never drop off

      saveCustomFood: (food) => {
        const f = cleanFood({ ...food, source: food.source || 'custom' })
        set((s) => {
          const exists = s.customFoods.some((c) => c.id === f.id)
          return {
            customFoods: exists
              ? s.customFoods.map((c) => (c.id === f.id ? f : c))
              : [f, ...s.customFoods],
          }
        })
        return f
      },

      deleteCustomFood: (foodId) =>
        set((s) => ({ customFoods: s.customFoods.filter((c) => c.id !== foodId) })),

      touchRecent: (food) =>
        set((s) => {
          const f = cleanFood(food)
          const key = foodKey(f)
          const rest = s.recentFoods.filter((r) => foodKey(r) !== key)
          return { recentFoods: [f, ...rest].slice(0, RECENT_LIMIT) }
        }),

      toggleFavorite: (food) =>
        set((s) => {
          const key = foodKey(food)
          const on = s.favorites.includes(key)
          const others = (s.favoriteFoods || []).filter((f) => foodKey(f) !== key)
          return {
            favorites: on ? s.favorites.filter((k) => k !== key) : [...s.favorites, key],
            favoriteFoods: on ? others : [cleanFood(food), ...others],
          }
        }),

      // ─── Prices ───────────────────────────────────────────────────
      // prices[foodKey] = { amount, grams, name, updatedAt }
      // meaning: `amount` dollars buys `grams` grams of this food.
      prices: {},

      setPrice: (food, { amount, grams }) =>
        set((s) => ({
          prices: {
            ...s.prices,
            [foodKey(food)]: {
              amount: Number(amount) || 0,
              grams: Number(grams) || 0,
              name: food.name || '',
              updatedAt: new Date().toISOString(),
            },
          },
        })),

      clearPrice: (food) =>
        set((s) => {
          const next = { ...s.prices }
          delete next[foodKey(food)]
          return { prices: next }
        }),

      // ─── Recipes ──────────────────────────────────────────────────
      // recipe: { id, name, servings, ingredients: [{ id, food, grams }],
      //           steps, tags: [], sourceUrl, imageId, notes, seeded,
      //           createdAt, updatedAt }
      recipes: [],
      seededRecipes: false,

      saveRecipe: (recipe) => {
        const now = new Date().toISOString()
        const r = {
          id: recipe.id || nanoid(),
          name: String(recipe.name || 'Untitled recipe').trim(),
          servings: Number(recipe.servings) > 0 ? Number(recipe.servings) : 1,
          ingredients: (recipe.ingredients || []).map((i) => ({
            id: i.id || nanoid(),
            food: cleanFood(i.food),
            grams: Number(i.grams) > 0 ? Number(i.grams) : 0,
          })),
          steps: String(recipe.steps || ''),
          tags: Array.isArray(recipe.tags) ? recipe.tags : [],
          sourceUrl: String(recipe.sourceUrl || ''),
          imageId: recipe.imageId || '',
          notes: String(recipe.notes || ''),
          seeded: !!recipe.seeded,
          createdAt: recipe.createdAt || now,
          updatedAt: now,
        }
        set((s) => {
          const exists = s.recipes.some((x) => x.id === r.id)
          return { recipes: exists ? s.recipes.map((x) => (x.id === r.id ? r : x)) : [r, ...s.recipes] }
        })
        return r
      },

      deleteRecipe: (recipeId) =>
        set((s) => ({
          recipes: s.recipes.filter((r) => r.id !== recipeId),
          plan: s.plan.filter((p) => p.recipeId !== recipeId),
        })),

      /** Add starter recipes once. Safe to call on every load. */
      seedRecipes: (list) => {
        if (get().seededRecipes) return
        set({ seededRecipes: true })
        for (const r of list || []) get().saveRecipe({ ...r, seeded: true })
      },

      // ─── Saved meals (a named group of foods logged together) ─────
      // savedMeal: { id, name, items: [{ id, food, grams }] }
      savedMeals: [],

      saveMeal: (meal) => {
        const m = {
          id: meal.id || nanoid(),
          name: String(meal.name || 'Saved meal').trim(),
          items: (meal.items || []).map((i) => ({
            id: i.id || nanoid(),
            food: cleanFood(i.food),
            grams: Number(i.grams) > 0 ? Number(i.grams) : 0,
          })),
        }
        set((s) => {
          const exists = s.savedMeals.some((x) => x.id === m.id)
          return { savedMeals: exists ? s.savedMeals.map((x) => (x.id === m.id ? m : x)) : [m, ...s.savedMeals] }
        })
        return m
      },

      deleteSavedMeal: (mealId) =>
        set((s) => ({ savedMeals: s.savedMeals.filter((m) => m.id !== mealId) })),

      /** Log every item of a saved meal to a diary meal slot. */
      logSavedMeal: ({ date, meal, savedMealId }) => {
        const sm = get().savedMeals.find((m) => m.id === savedMealId)
        if (!sm) return
        for (const item of sm.items) get().logFood({ date, meal, food: item.food, grams: item.grams })
      },

      /** Save the current contents of a diary meal slot as a saved meal. */
      saveMealFromDiary: ({ date, meal, name }) => {
        const items = get()
          .diary.filter((e) => e.date === date && e.meal === meal && e.food)
          .map((e) => ({ food: e.food, grams: e.grams }))
        if (!items.length) return null
        return get().saveMeal({ name, items })
      },

      // ─── Weight (always stored in lb) ─────────────────────────────
      // weights: [{ date, lb }], one per date, sorted ascending
      weights: [],

      logWeight: ({ date, lb }) =>
        set((s) => {
          const d = date || todayISO()
          const v = Number(lb)
          if (!(v > 0)) return {}
          const rest = s.weights.filter((w) => w.date !== d)
          return { weights: [...rest, { date: d, lb: v }].sort((a, b) => a.date.localeCompare(b.date)) }
        }),

      deleteWeight: (date) => set((s) => ({ weights: s.weights.filter((w) => w.date !== date) })),

      // ─── Water ────────────────────────────────────────────────────
      // water[date] = ml
      water: {},

      addWater: (date, ml) =>
        set((s) => {
          const d = date || todayISO()
          const next = Math.max(0, (s.water[d] || 0) + Number(ml || 0))
          return { water: { ...s.water, [d]: next } }
        }),

      setWater: (date, ml) =>
        set((s) => ({ water: { ...s.water, [date || todayISO()]: Math.max(0, Number(ml) || 0) } })),

      // ─── Meal plan ────────────────────────────────────────────────
      // plan item: { id, date, meal, recipeId, portions, shared, done }
      // `portions` is how many servings to cook; `shared` marks a dinner
      // cooked for two (defaults to prefs.sharedPortions).
      plan: [],

      addPlanItem: ({ date, meal = 'dinner', recipeId, portions, shared = false }) => {
        const item = {
          id: nanoid(),
          date,
          meal,
          recipeId,
          portions: Number(portions) > 0 ? Number(portions) : shared ? get().prefs.sharedPortions : 1,
          shared: !!shared,
          done: false,
        }
        set((s) => ({ plan: [...s.plan, item] }))
        return item.id
      },

      updatePlanItem: (itemId, updates) =>
        set((s) => ({ plan: s.plan.map((p) => (p.id === itemId ? { ...p, ...updates } : p)) })),

      deletePlanItem: (itemId) => set((s) => ({ plan: s.plan.filter((p) => p.id !== itemId) })),

      // ─── Shopping list ────────────────────────────────────────────
      // The list itself is derived from the plan (see lib/nutrition/shopping.js).
      // Here we only keep what the user ticked and what they added by hand.
      shoppingChecked: {}, // { [`${weekStartISO}|${foodKey}`]: true }
      shoppingExtras: [],  // [{ id, name, qty, price, checked, weekStart }]

      toggleShoppingChecked: (key) =>
        set((s) => {
          const next = { ...s.shoppingChecked }
          if (next[key]) delete next[key]
          else next[key] = true
          return { shoppingChecked: next }
        }),

      addShoppingExtra: ({ name, qty = '', price = 0, weekStart }) =>
        set((s) => ({
          shoppingExtras: [
            ...s.shoppingExtras,
            { id: nanoid(), name: String(name || '').trim(), qty: String(qty), price: Number(price) || 0, checked: false, weekStart },
          ],
        })),

      updateShoppingExtra: (id, updates) =>
        set((s) => ({ shoppingExtras: s.shoppingExtras.map((x) => (x.id === id ? { ...x, ...updates } : x)) })),

      deleteShoppingExtra: (id) =>
        set((s) => ({ shoppingExtras: s.shoppingExtras.filter((x) => x.id !== id) })),

      // ─── Grocery spend ────────────────────────────────────────────
      // trip: { id, date, amount, store, note, kind: 'groceries' | 'eating-out' }
      groceryTrips: [],

      addGroceryTrip: ({ date, amount, store = '', note = '', kind = 'groceries' }) =>
        set((s) => ({
          groceryTrips: [
            ...s.groceryTrips,
            { id: nanoid(), date: date || todayISO(), amount: Number(amount) || 0, store, note, kind },
          ],
        })),

      updateGroceryTrip: (id, updates) =>
        set((s) => ({ groceryTrips: s.groceryTrips.map((t) => (t.id === id ? { ...t, ...updates } : t)) })),

      deleteGroceryTrip: (id) =>
        set((s) => ({ groceryTrips: s.groceryTrips.filter((t) => t.id !== id) })),

      // ─── Inspiration inbox (saved reels, links, screenshots) ──────
      // item: { id, url, title, note, tags: [], imageId, status, recipeId,
      //         createdAt }  status: 'saved' | 'want' | 'cooked'
      // Images live in IndexedDB (lib/nutrition/imageStore.js), keyed by imageId.
      inbox: [],

      addInboxItem: ({ url = '', title = '', note = '', tags = [], imageId = '' }) => {
        const item = {
          id: nanoid(),
          url: String(url).trim(),
          title: String(title).trim(),
          note: String(note),
          tags: Array.isArray(tags) ? tags : [],
          imageId,
          status: 'saved',
          recipeId: null,
          createdAt: new Date().toISOString(),
        }
        set((s) => ({ inbox: [item, ...s.inbox] }))
        return item.id
      },

      updateInboxItem: (id, updates) =>
        set((s) => ({ inbox: s.inbox.map((i) => (i.id === id ? { ...i, ...updates } : i)) })),

      deleteInboxItem: (id) => set((s) => ({ inbox: s.inbox.filter((i) => i.id !== id) })),

      // ─── Backup / restore / sync ──────────────────────────────────
      /** Plain object with all user data (no navigation state). */
      exportData: () => {
        const s = get()
        const out = { version: 1, exportedAt: new Date().toISOString() }
        for (const k of DATA_KEYS) out[k] = s[k]
        out.seededRecipes = s.seededRecipes
        return out
      },

      /** Replace user data with a previously exported object. */
      importData: (data) => {
        if (!data || typeof data !== 'object') return false
        const patch = {}
        for (const k of DATA_KEYS) if (data[k] !== undefined) patch[k] = data[k]
        if (patch.targets) patch.targets = { ...DEFAULT_TARGETS, ...patch.targets }
        if (patch.prefs) patch.prefs = { ...get().prefs, ...patch.prefs }
        if (data.seededRecipes !== undefined) patch.seededRecipes = !!data.seededRecipes
        set(patch)
        return true
      },
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      // Navigation state is not worth persisting; always open on today.
      partialize: (s) => {
        const out = { seededRecipes: s.seededRecipes }
        for (const k of DATA_KEYS) out[k] = s[k]
        return out
      },
      merge: (persisted, current) => ({
        ...current,
        ...(persisted || {}),
        targets: { ...current.targets, ...(persisted?.targets || {}) },
        prefs: { ...current.prefs, ...(persisted?.prefs || {}) },
      }),
    }
  )
)

export default useNutritionStore

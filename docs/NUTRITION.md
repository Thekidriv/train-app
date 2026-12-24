# Nutrition tracker: architecture and contracts

The Food tab adds a calorie and macro tracker to Grind: food diary, food
search, barcode scanning, recipes and saved meals, weight and water tracking,
a weekly meal plan with shopping list and costs, and an inbox for saved reels
and screenshots.

It is local-first. Everything lives in one zustand store persisted to
localStorage (`grind-nutrition-v1`); images live in IndexedDB. Google Sheets
sync is optional and layered on top.

## Rules for everyone working here

- **The store is the contract.** `src/store/useNutritionStore.js` and
  `src/lib/nutrition/macros.js` are shared. Read them first. Do not change
  their existing behaviour or signatures.
- **Stay in your own files** (see ownership below). Do not edit files owned by
  another workstream, `App.jsx`, `BottomNav.jsx`, `NutritionHub.jsx`,
  `BodyView.jsx`, `package.json`, or anything under the existing workout code.
- **No new dependencies.** Available: react 18, zustand, lucide-react,
  recharts, @zxing/browser, @zxing/library, idb-keyval, tailwind. vitest for tests.
- **No git commands, no npm install.** The lead integrates and commits.
- **Check your work** with a syntax pass on your own files:
  `npx esbuild <file> --loader:.jsx=jsx --loader:.js=jsx --log-level=warning > /dev/null`
  and at the very end one full build to a private folder:
  `npx vite build --outDir /tmp/out-<yourname> --emptyOutDir`.
  If that build fails only because of a file you do not own (another
  workstream may be mid-edit), note it in your report and move on.
- Never use `toISOString()` for calendar dates. Use `toISO` / `todayISO` /
  `addDays` / `weekOf` from `macros.js` (local time).
- This is its own product with its own look. Do not copy any other app's
  name, logo, wording, or screen layouts.

## Look and feel

Match the existing app (see `CalendarHome.jsx`, `SettingsModal.jsx`,
`tailwind.config.js`). Dark, mobile-first, thumb-friendly.

- Surfaces: `bg-bg` page, `bg-bg-1` cards, `bg-bg-2`/`bg-bg-3` inputs and
  chips, `border-bg-3` hairlines, `rounded-xl` or `rounded-2xl` cards.
- Text: `text-white`, `text-txt-secondary`, `text-txt-muted`.
- Colour: `accent` (blue) for primary actions, `success`, `warn`, `danger`.
  Macro colours, used consistently everywhere: protein `#4F86F7`, carbs
  `#34C759`, fat `#FF9F0A`, calories white.
- Icons from `lucide-react`. Tap targets at least 44px high. Inputs use
  `inputMode="decimal"` for numbers and a 16px font so iOS does not zoom.
- Bottom sheets and modals: fixed overlay `bg-black/60`, sheet
  `bg-bg-1 rounded-t-2xl` sliding from the bottom on mobile, `max-h-[90vh]`
  with internal scroll, `pb-safe`, visible close button, closes on backdrop tap.
- Each view renders inside a scrolling container already provided by
  `NutritionHub`. Use `p-4 space-y-4 max-w-2xl mx-auto w-full` as the outer
  wrapper. Every list needs a real empty state that says what to do next.
- Copy: plain, short, sentence case, US units for body weight (lb) and money
  (USD), grams for food.

## Data shapes

```
Food = {
  id, name, brand,
  source: 'staple' | 'off' | 'usda' | 'custom',
  barcode,                 // '' when none
  servingSize,             // grams (or ml) in one default serving
  servingUnit: 'g' | 'ml',
  servingLabel,            // e.g. '1 cup (240 g)', may be ''
  per100: { kcal, protein, carbs, fat, fiber, sugar, sodium }  // sodium in mg
}
DiaryEntry = { id, date, meal, name, brand, grams, nutrients, cost,
               food | null, recipeId | null, servings | null, createdAt }
Recipe = { id, name, servings, ingredients: [{ id, food, grams }], steps,
           tags: [], sourceUrl, imageId, notes, seeded, createdAt, updatedAt }
SavedMeal = { id, name, items: [{ id, food, grams }] }
Weight = { date, lb }
PlanItem = { id, date, meal, recipeId, portions, shared, done }
Price (prices[foodKey(food)]) = { amount, grams, name, updatedAt }
GroceryTrip = { id, date, amount, store, note, kind: 'groceries' | 'eating-out' }
InboxItem = { id, url, title, note, tags: [], imageId, status, recipeId, createdAt }
```

`meal` is one of `breakfast | lunch | snack | dinner` (`MEALS` in macros.js).
Dates are local `YYYY-MM-DD` strings.

## File ownership and public interfaces

| Workstream | Owns | Must export |
|---|---|---|
| 1 Food database | `lib/nutrition/foodApi.js`, `lib/nutrition/staples.js`, `lib/nutrition/foodApi.test.js` | `searchStaples(query, limit?) => Food[]` (sync, offline); `searchFoods(query, { signal, usdaApiKey }?) => Promise<Food[]>` (staples first, then online, de-duplicated); `lookupBarcode(code, { signal }?) => Promise<Food \| null>` |
| 2 Diary | `components/nutrition/diary/*`, `components/nutrition/shared/FoodPicker.jsx`, other new files in `shared/` prefixed `Food` or `Macro` | `DiaryView` (default, no props); `FoodPicker` (default) props `{ open, onClose, onPick({ food, grams }), title?, confirmLabel? }` |
| 3 Barcode scanner | `components/nutrition/scan/*` | `BarcodeScanner` (default) props `{ open, onClose, onDetected(code: string) }` |
| 4 Recipes | `components/nutrition/recipes/*`, `lib/nutrition/starterRecipes.js` | `RecipesView` (default, no props); `STARTER_RECIPES: Recipe[]` |
| 5 Weight | `components/nutrition/body/WeightCard.jsx` (+ helpers prefixed `Weight`) | `WeightCard` (default, no props) |
| 6 Water, targets, settings | `components/nutrition/body/WaterCard.jsx`, `body/TargetsCard.jsx`, `settings/NutritionSettings.jsx` | each default export, no props. `NutritionSettings` renders `<SyncCard />` |
| 7 Plan, shopping, costs | `components/nutrition/plan/*`, `lib/nutrition/shopping.js`, `lib/nutrition/shopping.test.js` | `PlanView` (default, no props); `buildShoppingList(planItems, recipes, prices) => [{ key, food, name, grams, cost, recipes: [name] }]` |
| 8 Inbox | `components/nutrition/inbox/*`, `shared/StoredImage.jsx`, `lib/nutrition/imageStore.js`, `lib/nutrition/shareTarget.js`, `public/*`, `index.html` | `InboxView` (default, no props); `StoredImage` props `{ imageId, className?, alt? }`; `saveImage(fileOrBlob) => Promise<imageId>`, `getImageURL(imageId) => Promise<string \| null>`, `deleteImage(imageId) => Promise<void>`; `consumeSharedPayload() => { url, title, note } \| null` |
| 9 Sheets sync | `lib/nutrition/sync.js`, `lib/nutrition/sync.test.js`, `components/nutrition/settings/SyncCard.jsx`, `docs/APPS_SCRIPT_NUTRITION.md` | `SyncCard` (default, no props); `pushAll()`, `pullAll()` returning `{ ok, error?, ... }` |

Lead owns: the store, `macros.js`, `NutritionHub.jsx`, `BodyView.jsx`,
`App.jsx`, `BottomNav.jsx`, `package.json`, this file.

Cross-workstream use: Recipes (4) and Plan (7) import `FoodPicker` from (2).
Diary (2) imports `BarcodeScanner` from (3) and the functions from (1).
Recipes (4) and Inbox (8) use `StoredImage` / `imageStore`. Placeholders with
the right signatures exist for all of these, so code against the interface.

## Store actions (summary)

Navigation: `tab`, `setTab`, `diaryDate`, `setDiaryDate`, `openRecipeId`,
`openRecipe(id)`, `clearOpenRecipe()`.
Targets and prefs: `targets`, `setTargets`, `resetTargets`, `prefs`, `setPrefs`.
Diary: `diary`, `logFood`, `logRecipe`, `quickAdd`, `updateEntryGrams`,
`updateEntry`, `deleteEntry`, `copyEntries`.
Foods: `customFoods`, `recentFoods`, `favorites`, `saveCustomFood`,
`deleteCustomFood`, `touchRecent`, `toggleFavorite`.
Prices: `prices`, `setPrice(food, { amount, grams })`, `clearPrice(food)`.
Recipes: `recipes`, `saveRecipe`, `deleteRecipe`, `seedRecipes`.
Saved meals: `savedMeals`, `saveMeal`, `deleteSavedMeal`, `logSavedMeal`,
`saveMealFromDiary`.
Weight: `weights`, `logWeight`, `deleteWeight`. Water: `water`, `addWater`, `setWater`.
Plan: `plan`, `addPlanItem`, `updatePlanItem`, `deletePlanItem`.
Shopping: `shoppingChecked`, `toggleShoppingChecked`, `shoppingExtras`,
`addShoppingExtra`, `updateShoppingExtra`, `deleteShoppingExtra`.
Spend: `groceryTrips`, `addGroceryTrip`, `updateGroceryTrip`, `deleteGroceryTrip`.
Inbox: `inbox`, `addInboxItem`, `updateInboxItem`, `deleteInboxItem`.
Backup: `exportData()`, `importData(obj)`, plus exported `DATA_KEYS`,
`DEFAULT_TARGETS`, `STORAGE_KEY`.

If you need a store action that does not exist, do not add it. Keep the state
local to your component and say so in your report.

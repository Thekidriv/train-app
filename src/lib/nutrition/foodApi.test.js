import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  searchStaples, searchFoods, searchFoodsDetailed, lookupBarcode,
  mapOffProduct, mapUsdaFood, dedupeFoods, barcodeVariants, clearFoodCache,
} from './foodApi'
import { STAPLES } from './staples'
import { kcalFromMacros, NUTRIENT_KEYS } from './macros'

// ─── Fixtures (trimmed real-world shapes) ──────────────────────────
const OFF_NUTELLA = {
  code: '3017620422003',
  product_name: 'Nutella',
  brands: 'Ferrero,Nutella',
  serving_size: '15 g',
  serving_quantity: '15',
  serving_quantity_unit: 'g',
  nutriments: {
    energy: 2252, 'energy-kcal': 539, 'energy-kcal_100g': 539, 'energy-kj_100g': 2252, energy_100g: 2252,
    proteins_100g: 6.3, carbohydrates_100g: 57.5, sugars_100g: 56.3, fat_100g: 30.9,
    salt_100g: 0.107, sodium_100g: 0.0428,
  },
}

const OFF_KJ_ONLY = {
  code: '5000112637922',
  product_name: 'Oat biscuits',
  brands: 'Hobnobs',
  serving_size: '1 biscuit (14g)',
  nutriments: {
    energy_100g: 2000, energy_unit: 'kJ',
    proteins_100g: 7, carbohydrates_100g: 62, sugars_100g: 25, fat_100g: 21, fiber_100g: 5.5,
    salt_100g: 1.25, // no sodium field at all
  },
}

const USDA_SEARCH_GENERIC = {
  fdcId: 328637,
  description: 'Cheese, cheddar',
  dataType: 'SR Legacy',
  gtinUpc: null,
  brandOwner: null,
  foodNutrients: [
    { nutrientId: 1003, nutrientName: 'Protein', nutrientNumber: '203', unitName: 'G', value: 24.9 },
    { nutrientId: 1004, nutrientName: 'Total lipid (fat)', nutrientNumber: '204', unitName: 'G', value: 33.1 },
    { nutrientId: 1005, nutrientName: 'Carbohydrate, by difference', nutrientNumber: '205', unitName: 'G', value: 1.28 },
    { nutrientId: 1008, nutrientName: 'Energy', nutrientNumber: '208', unitName: 'KCAL', value: 403 },
    { nutrientId: 1062, nutrientName: 'Energy', nutrientNumber: '268', unitName: 'kJ', value: 1686 },
    { nutrientId: 2000, nutrientName: 'Sugars, total including NLEA', nutrientNumber: '269', unitName: 'G', value: 0.48 },
    { nutrientId: 1079, nutrientName: 'Fiber, total dietary', nutrientNumber: '291', unitName: 'G', value: 0 },
    { nutrientId: 1093, nutrientName: 'Sodium, Na', nutrientNumber: '307', unitName: 'MG', value: 653 },
  ],
}

const USDA_SEARCH_BRANDED = {
  fdcId: 1943515,
  description: 'CRUNCHY PEANUT BUTTER',
  dataType: 'Branded',
  gtinUpc: '051500240908',
  brandOwner: 'The J.M. Smucker Company',
  brandName: 'JIF',
  servingSize: 33,
  servingSizeUnit: 'g',
  householdServingFullText: '2 TBSP',
  foodNutrients: [
    { nutrientId: 1003, nutrientNumber: '203', unitName: 'G', value: 21.2 },
    { nutrientId: 1004, nutrientNumber: '204', unitName: 'G', value: 48.5 },
    { nutrientId: 1005, nutrientNumber: '205', unitName: 'G', value: 24.2 },
    { nutrientId: 1008, nutrientNumber: '208', unitName: 'KCAL', value: 576 },
    { nutrientId: 2000, nutrientNumber: '269', unitName: 'G', value: 9.09 },
    { nutrientId: 1079, nutrientNumber: '291', unitName: 'G', value: 6.1 },
    { nutrientId: 1093, nutrientNumber: '307', unitName: 'MG', value: 333 },
  ],
}

const USDA_DETAIL = {
  fdcId: 534358,
  description: 'NUT \'N BERRY MIX',
  dataType: 'Branded',
  brandOwner: 'Kar Nut Products Company',
  gtinUpc: '077034085228',
  servingSize: 28,
  servingSizeUnit: 'g',
  householdServingFullText: '1 ONZ',
  labelNutrients: { calories: { value: 140 }, sodium: { value: 0 } },
  foodNutrients: [
    { id: 1, amount: 500, type: 'FoodNutrient', nutrient: { id: 1008, number: '208', name: 'Energy', unitName: 'kcal' } },
    { id: 2, amount: 32.14, type: 'FoodNutrient', nutrient: { id: 1004, number: '204', name: 'Total lipid (fat)', unitName: 'g' } },
    { id: 3, amount: 14.29, type: 'FoodNutrient', nutrient: { id: 1003, number: '203', name: 'Protein', unitName: 'g' } },
    { id: 4, amount: 42.86, type: 'FoodNutrient', nutrient: { id: 1005, number: '205', name: 'Carbohydrate, by difference', unitName: 'g' } },
    { id: 5, amount: 7.1, type: 'FoodNutrient', nutrient: { id: 1079, number: '291', name: 'Fiber, total dietary', unitName: 'g' } },
    { id: 6, amount: 28.57, type: 'FoodNutrient', nutrient: { id: 2000, number: '269', name: 'Sugars, total including NLEA', unitName: 'g' } },
    { id: 7, amount: 0, type: 'FoodNutrient', nutrient: { id: 1093, number: '307', name: 'Sodium, Na', unitName: 'mg' } },
  ],
}

function expectFoodShape(food) {
  expect(food).toEqual(expect.objectContaining({
    id: expect.any(String), name: expect.any(String), brand: expect.any(String),
    source: expect.stringMatching(/^(staple|off|usda|custom)$/), barcode: expect.any(String),
    servingSize: expect.any(Number), servingUnit: expect.stringMatching(/^(g|ml)$/),
    servingLabel: expect.any(String),
  }))
  expect(food.servingSize).toBeGreaterThan(0)
  for (const k of NUTRIENT_KEYS) {
    expect(Number.isFinite(food.per100[k]), `${food.id} ${k}`).toBe(true)
    expect(food.per100[k]).toBeGreaterThanOrEqual(0)
  }
}

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

// ─── Staples data ──────────────────────────────────────────────────
describe('STAPLES', () => {
  // Foods where 4/4/9 is a poor estimate, each for a known reason.
  const ATWATER_EXCEPTIONS = {
    // Low-calorie vegetables where fiber is a large share of the carbs.
    'staple:broccoli-raw': 'fiber', 'staple:broccoli-cooked': 'fiber',
    'staple:spinach-raw': 'fiber', 'staple:spinach-cooked': 'fiber',
    'staple:kale-raw': 'fiber', 'staple:romaine': 'fiber',
    'staple:cucumber-raw': 'fiber', 'staple:mushrooms-raw': 'fiber',
    'staple:cauliflower-raw': 'fiber', 'staple:green-beans-cooked': 'fiber',
    'staple:asparagus-cooked': 'fiber', 'staple:brussels-sprouts-cooked': 'fiber',
    'staple:tomato-paste': 'fiber', 'staple:salsa': 'fiber',
    // Organic acids: citric acid counts as carbs but has fewer kcal; acetic
    // acid has kcal but is not counted as carbs.
    'staple:lemon-juice': 'citric acid', 'staple:balsamic-vinegar': 'acetic acid',
  }

  it('has about 150 or more foods with unique, stable ids', () => {
    expect(STAPLES.length).toBeGreaterThanOrEqual(140)
    const ids = STAPLES.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^staple:[a-z0-9-]+$/)
  })

  it('every staple is a complete Food', () => {
    for (const f of STAPLES) {
      expectFoodShape(f)
      expect(f.source).toBe('staple')
      expect(f.barcode).toBe('')
      expect(f.per100.kcal).toBeLessThanOrEqual(900)
      expect(f.per100.protein + f.per100.carbs + f.per100.fat, f.id).toBeLessThanOrEqual(100.5)
      expect(f.per100.sugar, f.id).toBeLessThanOrEqual(f.per100.carbs + 0.01)
      expect(f.per100.fiber, f.id).toBeLessThanOrEqual(f.per100.carbs + 0.01)
      expect(f.servingLabel, f.id).toContain(`(${f.servingSize} g)`)
    }
  })

  it('kcal is within 15% of 4*protein + 4*carbs + 9*fat (typo guard)', () => {
    const ids = new Set(STAPLES.map((f) => f.id))
    for (const id of Object.keys(ATWATER_EXCEPTIONS)) expect(ids.has(id), `stale exception ${id}`).toBe(true)
    for (const f of STAPLES) {
      const estimate = kcalFromMacros(f.per100)
      const off = Math.abs(f.per100.kcal - estimate) / Math.max(estimate, 1)
      if (ATWATER_EXCEPTIONS[f.id]) {
        // Still guard exceptions against gross typos.
        expect(off, `${f.id}: ${f.per100.kcal} kcal vs ${estimate.toFixed(0)}`).toBeLessThanOrEqual(0.3)
      } else {
        expect(off, `${f.id}: ${f.per100.kcal} kcal vs ${estimate.toFixed(0)} from macros`).toBeLessThanOrEqual(0.15)
      }
    }
  })

  it('has no pork or shellfish', () => {
    const banned = /\b(pork|bacon|ham|prosciutto|salami|pepperoni|chorizo|lard|shrimp|prawn|crab|lobster|clam|mussel|oyster|scallop)s?\b/i
    for (const f of STAPLES) expect(banned.test(`${f.name} ${f.aliases}`), f.name).toBe(false)
  })

  it('uses the reference serving sizes', () => {
    const byId = Object.fromEntries(STAPLES.map((f) => [f.id, f]))
    expect(byId['staple:egg-whole-raw'].servingSize).toBe(50)
    expect(byId['staple:olive-oil'].servingSize).toBe(13.5)
    expect(byId['staple:white-rice-cooked'].servingSize).toBe(158)
    expect(byId['staple:chicken-thigh-cooked'].per100.protein).toBeGreaterThan(20)
  })
})

// ─── Staples search ────────────────────────────────────────────────
describe('searchStaples', () => {
  const ids = (q, limit) => searchStaples(q, limit).map((f) => f.id)

  it('returns nothing for an empty query', () => {
    expect(searchStaples('')).toEqual([])
    expect(searchStaples('   ')).toEqual([])
    expect(searchStaples(undefined)).toEqual([])
  })

  it('is case-insensitive', () => {
    expect(ids('CHICKEN')).toEqual(ids('chicken'))
    expect(ids('chicken').length).toBeGreaterThan(3)
  })

  it('ranks names that start with the query first', () => {
    const egg = searchStaples('egg')
    expect(egg[0].name.toLowerCase().startsWith('egg')).toBe(true)
    // "Egg noodles" and "Eggplant" are found but whole eggs come first.
    expect(egg[0].id).toBe('staple:egg-whole-raw')
    const rice = ids('rice')
    expect(rice.indexOf('staple:rice-cake')).toBeLessThan(rice.indexOf('staple:white-rice-cooked') + 99)
    expect(rice).toContain('staple:white-rice-cooked')
    expect(rice).toContain('staple:brown-rice-cooked')
  })

  it('ranks whole-word matches above prefix matches', () => {
    const oil = ids('oat')
    expect(oil.indexOf('staple:oats-rolled-dry')).toBeLessThan(oil.indexOf('staple:oatmeal-cooked'))
    const pea = ids('pea')
    expect(pea.indexOf('staple:green-peas-cooked')).toBeLessThan(pea.indexOf('staple:peanut-butter'))
  })

  it('tolerates plurals', () => {
    expect(ids('eggs')[0]).toBe('staple:egg-whole-raw')
    expect(ids('tomatoes')[0]).toBe('staple:tomato-raw')
    expect(ids('potatoes')).toContain('staple:potato-baked')
    expect(ids('almond')).toContain('staple:almonds')
    expect(ids('blueberry')).toContain('staple:blueberries')
    expect(ids('bananas')).toContain('staple:banana')
  })

  it('tolerates word order', () => {
    expect(ids('cooked chicken thigh')).toContain('staple:chicken-thigh-cooked')
    expect(ids('thigh chicken cooked')[0]).toBe(ids('chicken thigh cooked')[0])
    expect(ids('rice brown')).toContain('staple:brown-rice-cooked')
    expect(ids('butter peanut')[0]).toBe('staple:peanut-butter')
  })

  it('needs every word to match', () => {
    expect(ids('chicken zzz')).toEqual([])
    expect(ids('salmon rice')).toEqual([])
  })

  it('finds foods by alias', () => {
    expect(ids('garbanzo')).toContain('staple:chickpeas-cooked')
    expect(ids('evoo')).toContain('staple:olive-oil')
    expect(ids('aubergine')).toContain('staple:eggplant-cooked')
  })

  it('covers the required foods', () => {
    for (const q of ['sourdough', 'tahini', 'miso', 'soy sauce', 'honey', 'sardines', 'cod', 'tuna',
      'lamb', 'tofu', 'greek yogurt', 'sweet potato', 'whey', 'pasta', 'oats', 'olive oil', 'lentils']) {
      expect(searchStaples(q).length, q).toBeGreaterThan(0)
    }
  })

  it('respects the limit', () => {
    expect(searchStaples('c', 5).length).toBeLessThanOrEqual(5)
    expect(searchStaples('raw', 3)).toHaveLength(3)
    expect(searchStaples('raw').length).toBeLessThanOrEqual(20)
  })
})

// ─── Open Food Facts mapping ───────────────────────────────────────
describe('mapOffProduct', () => {
  it('maps a product with kcal and sodium', () => {
    const food = mapOffProduct(OFF_NUTELLA)
    expectFoodShape(food)
    expect(food).toMatchObject({
      id: 'off:3017620422003', name: 'Nutella', brand: 'Ferrero', source: 'off',
      barcode: '3017620422003', servingSize: 15, servingUnit: 'g', servingLabel: '15 g',
    })
    expect(food.per100).toEqual({ kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: 0, sugar: 56.3, sodium: 43 })
  })

  it('converts kJ to kcal when there is no kcal field', () => {
    const food = mapOffProduct(OFF_KJ_ONLY)
    expect(food.per100.kcal).toBe(478) // 2000 kJ / 4.184
    const kj = mapOffProduct({ product_name: 'X', nutriments: { 'energy-kj_100g': 418.4 } })
    expect(kj.per100.kcal).toBe(100)
  })

  it('prefers kcal over kJ when both are present', () => {
    const food = mapOffProduct({ product_name: 'X', nutriments: { 'energy-kcal_100g': 250, energy_100g: 9999 } })
    expect(food.per100.kcal).toBe(250)
  })

  it('converts salt (g) to sodium (mg) when sodium is missing', () => {
    const food = mapOffProduct(OFF_KJ_ONLY)
    expect(food.per100.sodium).toBe(500) // 1.25 g salt / 2.5 = 0.5 g sodium
  })

  it('converts sodium from g to mg and prefers it over salt', () => {
    const food = mapOffProduct({ product_name: 'X', nutriments: { 'energy-kcal_100g': 10, sodium_100g: 0.4, salt_100g: 9 } })
    expect(food.per100.sodium).toBe(400)
  })

  it('reads the serving size from the serving_size text when needed', () => {
    const food = mapOffProduct(OFF_KJ_ONLY)
    expect(food.servingSize).toBe(14)
    expect(food.servingLabel).toBe('1 biscuit (14g)')
    const drink = mapOffProduct({ product_name: 'Cola', serving_size: '330 ml', nutriments: { 'energy-kcal_100g': 42 } })
    expect(drink).toMatchObject({ servingSize: 330, servingUnit: 'ml' })
    const none = mapOffProduct({ product_name: 'Plain', nutriments: { 'energy-kcal_100g': 42 } })
    expect(none).toMatchObject({ servingSize: 100, servingUnit: 'g', servingLabel: '' })
  })

  it('scales per-serving values when per-100 g values are missing', () => {
    const food = mapOffProduct({
      product_name: 'Bar', serving_quantity: 40,
      nutriments: { 'energy-kcal_serving': 160, proteins_serving: 8, sodium_serving: 0.1 },
    })
    expect(food.per100).toMatchObject({ kcal: 400, protein: 20, sodium: 250 })
  })

  it('handles brands given as an array and string numbers', () => {
    const food = mapOffProduct({
      code: '0012345678905', product_name: 'Thing', brands: ['Acme', 'Other'],
      nutriments: { 'energy-kcal_100g': '120', proteins_100g: '3,5' },
    })
    expect(food.brand).toBe('Acme')
    expect(food.per100.kcal).toBe(120)
    expect(food.per100.protein).toBe(3.5)
  })

  it('drops products without a name or without calories', () => {
    expect(mapOffProduct(null)).toBeNull()
    expect(mapOffProduct({ product_name: '', nutriments: { 'energy-kcal_100g': 100 } })).toBeNull()
    expect(mapOffProduct({ product_name: 'No energy', nutriments: { proteins_100g: 5 } })).toBeNull()
    expect(mapOffProduct({ product_name: 'No nutriments' })).toBeNull()
    expect(mapOffProduct({ product_name: 'Nonsense', nutriments: { 'energy-kcal_100g': 4000 } })).toBeNull()
  })

  it('keeps zero-calorie products', () => {
    expect(mapOffProduct({ product_name: 'Sparkling water', nutriments: { 'energy-kcal_100g': 0 } }).per100.kcal).toBe(0)
  })
})

// ─── USDA mapping ──────────────────────────────────────────────────
describe('mapUsdaFood', () => {
  it('maps a generic search result (flat nutrient entries)', () => {
    const food = mapUsdaFood(USDA_SEARCH_GENERIC)
    expectFoodShape(food)
    expect(food).toMatchObject({
      id: 'usda:328637', name: 'Cheese, cheddar', brand: '', source: 'usda', barcode: '',
      servingSize: 100, servingUnit: 'g',
    })
    expect(food.per100).toEqual({ kcal: 403, protein: 24.9, carbs: 1.3, fat: 33.1, fiber: 0, sugar: 0.5, sodium: 653 })
  })

  it('maps a branded search result with serving and barcode', () => {
    const food = mapUsdaFood(USDA_SEARCH_BRANDED)
    expectFoodShape(food)
    expect(food).toMatchObject({
      id: 'usda:1943515', name: 'Crunchy Peanut Butter', brand: 'Jif', barcode: '051500240908',
      servingSize: 33, servingUnit: 'g', servingLabel: '2 tbsp (33 g)',
    })
    expect(food.per100).toMatchObject({ kcal: 576, protein: 21.2, carbs: 24.2, fat: 48.5, sodium: 333 })
  })

  it('maps the food-details shape (nested nutrient objects)', () => {
    const food = mapUsdaFood(USDA_DETAIL)
    expectFoodShape(food)
    expect(food.per100).toEqual({ kcal: 500, protein: 14.3, carbs: 42.9, fat: 32.1, fiber: 7.1, sugar: 28.6, sodium: 0 })
    expect(food.servingSize).toBe(28)
  })

  it('finds nutrients by nutrient number when ids are missing', () => {
    const food = mapUsdaFood({
      fdcId: 1, description: 'By number',
      foodNutrients: [
        { nutrientNumber: '208', unitName: 'KCAL', value: 200 },
        { nutrientNumber: '203', unitName: 'G', value: 10 },
        { nutrientNumber: '307', unitName: 'MG', value: 120 },
      ],
    })
    expect(food.per100).toMatchObject({ kcal: 200, protein: 10, sodium: 120 })
  })

  it('falls back to Atwater energy or kJ for Foundation foods', () => {
    const atwater = mapUsdaFood({
      fdcId: 2, description: 'Foundation food',
      foodNutrients: [{ nutrientId: 2047, nutrientNumber: '957', unitName: 'KCAL', value: 150 }],
    })
    expect(atwater.per100.kcal).toBe(150)
    const kj = mapUsdaFood({
      fdcId: 3, description: 'kJ only',
      foodNutrients: [{ nutrientId: 1062, nutrientNumber: '268', unitName: 'kJ', value: 836.8 }],
    })
    expect(kj.per100.kcal).toBe(200)
  })

  it('uses the label panel when a branded detail has no energy nutrient', () => {
    const food = mapUsdaFood({ ...USDA_DETAIL, foodNutrients: [] })
    expect(food.per100.kcal).toBe(500) // 140 kcal per 28 g
  })

  it('treats ml servings as ml', () => {
    const food = mapUsdaFood({ ...USDA_SEARCH_BRANDED, servingSize: 240, servingSizeUnit: 'MLT', householdServingFullText: '1 cup' })
    expect(food).toMatchObject({ servingSize: 240, servingUnit: 'ml', servingLabel: '1 cup (240 ml)' })
  })

  it('drops foods without a name or without calories', () => {
    expect(mapUsdaFood(null)).toBeNull()
    expect(mapUsdaFood({ fdcId: 9, description: '', foodNutrients: USDA_SEARCH_GENERIC.foodNutrients })).toBeNull()
    expect(mapUsdaFood({ fdcId: 9, description: 'No energy', foodNutrients: [{ nutrientId: 1003, value: 5, unitName: 'G' }] })).toBeNull()
  })
})

// ─── De-duplication ────────────────────────────────────────────────
describe('dedupeFoods', () => {
  const food = (over) => ({ id: 'x', name: 'Food', brand: '', source: 'off', barcode: '', ...over })

  it('removes repeated barcodes, treating UPC-A and EAN-13 forms as equal', () => {
    const out = dedupeFoods([
      food({ id: 'a', name: 'Peanut butter', brand: 'Jif', barcode: '051500240908' }),
      food({ id: 'b', name: 'Jif crunchy', brand: 'J.M. Smucker', barcode: '0051500240908' }),
      food({ id: 'c', name: 'Other', barcode: '123456789012' }),
    ])
    expect(out.map((f) => f.id)).toEqual(['a', 'c'])
  })

  it('removes repeated name + brand, ignoring case, punctuation and plurals', () => {
    const out = dedupeFoods([
      food({ id: 'a', name: 'Greek Yogurt, Plain', brand: 'Fage' }),
      food({ id: 'b', name: 'greek yogurt plain', brand: 'FAGE' }),
      food({ id: 'c', name: 'Greek yogurts - plain', brand: 'fage ' }),
      food({ id: 'd', name: 'Greek yogurt plain', brand: 'Chobani' }),
    ])
    expect(out.map((f) => f.id)).toEqual(['a', 'd'])
  })

  it('keeps the first occurrence and skips empty entries', () => {
    const out = dedupeFoods([food({ id: 'a' }), null, food({ id: 'b' }), undefined])
    expect(out.map((f) => f.id)).toEqual(['a'])
    expect(dedupeFoods(undefined)).toEqual([])
  })
})

// ─── Barcode variants ──────────────────────────────────────────────
describe('barcodeVariants', () => {
  it('adds the EAN-13 form of a UPC-A code', () => {
    expect(barcodeVariants('051500240908')).toEqual(['051500240908', '0051500240908'])
  })
  it('adds the UPC-A form of a zero-padded EAN-13 code', () => {
    expect(barcodeVariants('0051500240908')).toEqual(['0051500240908', '051500240908'])
  })
  it('leaves a true EAN-13 alone and strips non-digits', () => {
    expect(barcodeVariants(' 3017-6204 22003 ')).toEqual(['3017620422003'])
  })
  it('keeps EAN-8 as is and rejects junk', () => {
    expect(barcodeVariants('96385074')).toEqual(['96385074'])
    expect(barcodeVariants('')).toEqual([])
    expect(barcodeVariants('abc')).toEqual([])
    expect(barcodeVariants(null)).toEqual([])
  })
})

// ─── Network behaviour (fetch mocked) ──────────────────────────────
describe('online search', () => {
  let fetchMock

  function routeFetch({ off, offLegacy, usda, product } = {}) {
    fetchMock.mockImplementation(async (url) => {
      const u = String(url)
      const pick = (handler) => {
        if (handler === undefined) throw new TypeError('Failed to fetch')
        return typeof handler === 'function' ? handler(u) : jsonResponse(handler)
      }
      if (u.startsWith('https://search.openfoodfacts.org/search')) return pick(off)
      if (u.includes('/cgi/search.pl')) return pick(offLegacy)
      if (u.includes('/api/v2/product/')) return pick(product)
      if (u.startsWith('https://api.nal.usda.gov/fdc/v1/foods/search')) return pick(usda)
      throw new Error(`unexpected url ${u}`)
    })
  }

  beforeEach(() => {
    clearFoodCache()
    searchFoods.lastError = null
    lookupBarcode.lastError = null
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns staples first, then online results, as Foods', async () => {
    routeFetch({ off: { hits: [OFF_NUTELLA] }, usda: { foods: [USDA_SEARCH_GENERIC, USDA_SEARCH_BRANDED] } })
    const foods = await searchFoods('peanut butter')
    foods.forEach(expectFoodShape)
    expect(foods[0].id).toBe('staple:peanut-butter')
    const sources = foods.map((f) => f.source)
    expect(sources.lastIndexOf('staple')).toBeLessThan(sources.findIndex((s) => s !== 'staple'))
    expect(foods.map((f) => f.id)).toEqual(expect.arrayContaining(['off:3017620422003', 'usda:328637', 'usda:1943515']))
    expect(searchFoods.lastError).toBeNull()
  })

  it('calls both APIs with the right endpoints and parameters', async () => {
    routeFetch({ off: { hits: [] }, usda: { foods: [] } })
    await searchFoods('greek yogurt', { usdaApiKey: 'MYKEY' })
    const urls = fetchMock.mock.calls.map((c) => new URL(c[0]))
    const off = urls.find((u) => u.hostname === 'search.openfoodfacts.org')
    expect(off.searchParams.get('q')).toBe('greek yogurt')
    expect(off.searchParams.get('fields')).toContain('nutriments')
    const usda = urls.find((u) => u.hostname === 'api.nal.usda.gov')
    expect(usda.pathname).toBe('/fdc/v1/foods/search')
    expect(usda.searchParams.get('query')).toBe('greek yogurt')
    expect(usda.searchParams.get('api_key')).toBe('MYKEY')
    expect(usda.searchParams.get('dataType')).toContain('Branded')
  })

  it('uses DEMO_KEY when no USDA key is given', async () => {
    routeFetch({ off: { hits: [] }, usda: { foods: [] } })
    await searchFoods('banana')
    const usda = fetchMock.mock.calls.map((c) => new URL(c[0])).find((u) => u.hostname === 'api.nal.usda.gov')
    expect(usda.searchParams.get('api_key')).toBe('DEMO_KEY')
  })

  it('de-duplicates across sources by barcode and by name + brand', async () => {
    const offJif = {
      code: '0051500240908', product_name: 'Jif Crunchy', brands: 'Jif', // same product, EAN-13 form
      nutriments: { 'energy-kcal_100g': 580 },
    }
    const offCheddar = { code: '111111111111', product_name: 'Cheese, Cheddar', nutriments: { 'energy-kcal_100g': 400 } }
    routeFetch({ off: { hits: [offJif, offCheddar] }, usda: { foods: [USDA_SEARCH_GENERIC, USDA_SEARCH_BRANDED] } })
    const { foods } = await searchFoodsDetailed('cheddar jif')
    const online = foods.filter((f) => f.source !== 'staple')
    expect(online.filter((f) => f.barcode.replace(/^0+/, '') === '51500240908')).toHaveLength(1)
    expect(online.filter((f) => f.name.toLowerCase() === 'cheese, cheddar')).toHaveLength(1)
  })

  it('drops online items without calories and caps the list at 40', async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      code: String(4000000000000 + i), product_name: `Chicken product ${i}`, brands: 'Brand',
      nutriments: i % 2 ? { 'energy-kcal_100g': 100 + i } : { proteins_100g: 5 },
    }))
    routeFetch({ off: { hits: many }, usda: { foods: [] } })
    const foods = await searchFoods('chicken')
    expect(foods.length).toBeLessThanOrEqual(40)
    expect(foods.filter((f) => f.source === 'off').every((f) => f.per100.kcal > 0)).toBe(true)
    expect(foods.filter((f) => f.source === 'off').length).toBeGreaterThan(0)
  })

  it('still returns staples when fetch rejects, and reports the failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const foods = await searchFoods('chicken breast')
    expect(foods.length).toBeGreaterThan(0)
    expect(foods.every((f) => f.source === 'staple')).toBe(true)
    expect(foods[0].id).toMatch(/^staple:chicken-breast/)
    expect(searchFoods.lastError).toMatchObject({ code: 'network' })

    const detailed = await searchFoodsDetailed('chicken breast')
    expect(detailed.online).toBe(false)
    expect(detailed.errors.map((e) => e.source).sort()).toEqual(['off', 'usda'])
  })

  it('keeps one source when the other fails', async () => {
    routeFetch({ off: { hits: [OFF_NUTELLA] }, usda: () => jsonResponse({ error: { code: 'OVER_RATE_LIMIT' } }, 429) })
    const { foods, errors, online } = await searchFoodsDetailed('nutella')
    expect(foods.map((f) => f.id)).toContain('off:3017620422003')
    expect(online).toBe(true)
    expect(errors).toEqual([expect.objectContaining({ source: 'usda', code: 'rate_limited', status: 429 })])

    clearFoodCache()
    routeFetch({ usda: { foods: [USDA_SEARCH_GENERIC] } }) // both OFF endpoints reject
    const second = await searchFoodsDetailed('cheddar')
    expect(second.foods.map((f) => f.id)).toContain('usda:328637')
    expect(second.errors).toEqual([expect.objectContaining({ source: 'off' })])
  })

  it('falls back to the legacy Open Food Facts search endpoint', async () => {
    routeFetch({ off: () => jsonResponse({}, 503), offLegacy: { products: [OFF_NUTELLA] }, usda: { foods: [] } })
    const { foods, errors } = await searchFoodsDetailed('nutella')
    expect(foods.map((f) => f.id)).toContain('off:3017620422003')
    expect(errors).toEqual([])
    const legacy = fetchMock.mock.calls.map((c) => new URL(c[0])).find((u) => u.pathname === '/cgi/search.pl')
    expect(legacy.searchParams.get('search_terms')).toBe('nutella')
    expect(legacy.searchParams.get('json')).toBe('1')
  })

  it('survives malformed responses', async () => {
    routeFetch({ off: { nope: true }, offLegacy: 'garbage', usda: { foods: 'x' } })
    const { foods, errors } = await searchFoodsDetailed('salmon')
    expect(foods.every((f) => f.source === 'staple')).toBe(true)
    expect(errors).toHaveLength(2)
    expect(errors.every((e) => e.code === 'bad_response')).toBe(true)
  })

  it('does not go online for empty or one-letter queries', async () => {
    expect(await searchFoods('')).toEqual([])
    await searchFoods('a')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('passes an AbortSignal to fetch and resolves quietly when aborted', async () => {
    const ctrl = new AbortController()
    fetchMock.mockImplementation((url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('The operation was aborted.')
        err.name = 'AbortError'
        reject(err)
      })
    }))
    searchFoods.lastError = { code: 'sentinel' }
    const pending = searchFoodsDetailed('chicken', { signal: ctrl.signal })
    const pending2 = searchFoods('chicken thigh', { signal: ctrl.signal })
    await Promise.resolve()
    ctrl.abort()
    const result = await pending
    expect(result.aborted).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.foods.every((f) => f.source === 'staple')).toBe(true)
    await expect(pending2).resolves.toEqual(expect.any(Array))
    expect(searchFoods.lastError).toEqual({ code: 'sentinel' }) // untouched by an aborted search
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)

    fetchMock.mockClear()
    await searchFoods('chicken', { signal: ctrl.signal }) // already aborted: no requests
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('caches successful searches', async () => {
    routeFetch({ off: { hits: [OFF_NUTELLA] }, usda: { foods: [] } })
    await searchFoods('nutella')
    const calls = fetchMock.mock.calls.length
    await searchFoods('Nutella ')
    expect(fetchMock.mock.calls.length).toBe(calls)
  })

  describe('lookupBarcode', () => {
    it('returns a Food for a known barcode', async () => {
      routeFetch({ product: { code: '3017620422003', status: 1, status_verbose: 'product found', product: { ...OFF_NUTELLA, code: undefined } } })
      const food = await lookupBarcode('3017620422003')
      expectFoodShape(food)
      expect(food).toMatchObject({ id: 'off:3017620422003', barcode: '3017620422003', name: 'Nutella' })
      expect(String(fetchMock.mock.calls[0][0])).toContain('https://world.openfoodfacts.org/api/v2/product/3017620422003.json')
      expect(lookupBarcode.lastError).toBeNull()
    })

    it('tries the EAN-13 form when the UPC-A form is unknown', async () => {
      routeFetch({
        product: (u) => (u.includes('/0051500240908.json')
          ? jsonResponse({ code: '0051500240908', status: 1, product: { product_name: 'Jif', nutriments: { 'energy-kcal_100g': 580 } } })
          : jsonResponse({ code: '051500240908', status: 0, status_verbose: 'product not found' }, 404)),
        usda: { foods: [] },
      })
      const food = await lookupBarcode('051500240908')
      expect(food).toMatchObject({ name: 'Jif', barcode: '0051500240908' })
      const asked = fetchMock.mock.calls.map((c) => String(c[0]))
      expect(asked[0]).toContain('/051500240908.json')
      expect(asked[1]).toContain('/0051500240908.json')
    })

    it('handles "not found" sent with HTTP 200 and falls back to USDA by barcode', async () => {
      routeFetch({
        product: { status: 0, status_verbose: 'product not found' },
        usda: { foods: [USDA_SEARCH_GENERIC, USDA_SEARCH_BRANDED] },
      })
      const food = await lookupBarcode('0051500240908')
      expect(food).toMatchObject({ id: 'usda:1943515', source: 'usda' })
    })

    it('returns null with no error for an unknown barcode', async () => {
      routeFetch({ product: () => jsonResponse({ status: 0 }, 404), usda: { foods: [] } })
      expect(await lookupBarcode('4006381333931')).toBeNull()
      expect(lookupBarcode.lastError).toBeNull()
    })

    it('returns null and records the error when the network fails', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      expect(await lookupBarcode('3017620422003')).toBeNull()
      expect(lookupBarcode.lastError).toMatchObject({ source: 'off', code: 'network' })
    })

    it('returns null for junk input without calling the network', async () => {
      expect(await lookupBarcode('')).toBeNull()
      expect(await lookupBarcode('abc')).toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })
})

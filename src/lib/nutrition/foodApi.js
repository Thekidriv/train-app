// src/lib/nutrition/foodApi.js
// Food search for the nutrition tracker. Three sources, one Food shape
// (see docs/NUTRITION.md):
//
//   1. STAPLES            offline list of generic foods (./staples.js)
//   2. Open Food Facts    branded products and barcodes, no key needed
//   3. USDA FoodData Central   generic + branded, key = prefs.usdaApiKey or DEMO_KEY
//
// Everything runs straight from the browser (both APIs send CORS headers and
// need no secret), so this works on a static site with no proxy.
//
// Public API
//   searchStaples(query, limit = 20) => Food[]            sync, offline
//   searchFoods(query, { signal, usdaApiKey }?) => Promise<Food[]>
//   searchFoodsDetailed(query, { signal, usdaApiKey }?)
//       => Promise<{ foods, errors, online, aborted }>
//   lookupBarcode(code, { signal, usdaApiKey }?) => Promise<Food | null>
//   barcodeVariants(code) => string[]
//   clearFoodCache()
//   Pure mappers (exported for tests): mapOffProduct, mapUsdaFood, dedupeFoods
//
// HOW THE UI LEARNS THAT ONLINE SEARCH FAILED
//   searchFoods never throws: on any network / API failure it still resolves
//   with the staples matches. To find out whether online search worked, either
//   - call searchFoodsDetailed and read `errors`: an array of
//     { source: 'off' | 'usda', code, message, status }, where code is one of
//     'network' | 'timeout' | 'rate_limited' | 'http' | 'bad_response'.
//     Empty array = every source answered. `online` is false when both failed.
//   - or read searchFoods.lastError right after awaiting searchFoods: the
//     first error of the most recent completed search, or null.
//   An aborted search (AbortSignal) resolves with staples only, `aborted: true`
//   and no errors; lastError is left untouched. Callers should ignore the
//   result of a search they aborted.
//   lookupBarcode works the same way: it resolves null when the product is
//   unknown OR the lookup failed; lookupBarcode.lastError is null for a clean
//   "not found" and an error object when the network / API failed.
//
// Limits worth knowing
//   - USDA DEMO_KEY: 30 requests per hour and 50 per day per IP. A free
//     personal key (api.data.gov signup) gets 1,000 per hour. Rate limiting
//     shows up as an error with code 'rate_limited'.
//   - Open Food Facts: about 10 search requests and 15 product reads per
//     minute per IP. Debounce typing (300 ms or more) before calling.
//   - Successful online results are cached in memory per query for the
//     session to save quota.

import { STAPLES } from './staples'

const OFF_SEARCH_URL = 'https://search.openfoodfacts.org/search'
const OFF_LEGACY_SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl'
const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/api/v2/product'
const USDA_SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search'

const OFF_FIELDS = [
  'code', 'product_name', 'product_name_en', 'generic_name', 'brands',
  'quantity', 'serving_size', 'serving_quantity', 'serving_quantity_unit',
  'nutriments',
].join(',')

const KJ_PER_KCAL = 4.184
const MAX_RESULTS = 40
const PER_SOURCE = 20
const TIMEOUT_MS = 9000
const MIN_ONLINE_QUERY = 2

// ─── Text helpers ──────────────────────────────────────────────────
function normalizeText(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim()
}

/** Crude singular form so "eggs" finds "egg" and "tomatoes" finds "tomato". */
function stem(word) {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.length > 4 && word.endsWith('oes')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1)
  return word
}

function tokens(s) {
  const n = normalizeText(s)
  return n ? n.split(' ').map(stem) : []
}

function titleCase(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/(^|[\s(/-])([a-z])/g, (_, pre, ch) => pre + ch.toUpperCase())
}

/** Upper-case shouting names (common in USDA branded data) become Title Case. */
function tidyName(s) {
  const str = String(s || '').replace(/\s+/g, ' ').trim()
  if (!str) return ''
  return /[a-z]/.test(str) ? str : titleCase(str)
}

function toNumber(v) {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v
  return Number.isFinite(n) ? n : null
}

function round(v, places = 1) {
  const f = 10 ** places
  return Math.round(v * f) / f
}

function cleanPer100(raw) {
  const pos = (v) => (Number.isFinite(v) && v > 0 ? v : 0)
  return {
    kcal: Math.round(pos(raw.kcal)),
    protein: round(pos(raw.protein)),
    carbs: round(pos(raw.carbs)),
    fat: round(pos(raw.fat)),
    fiber: round(pos(raw.fiber)),
    sugar: round(pos(raw.sugar)),
    sodium: Math.round(pos(raw.sodium)),
  }
}

// ─── Staples search ────────────────────────────────────────────────
let stapleIndex = null

function getStapleIndex() {
  if (!stapleIndex) {
    stapleIndex = STAPLES.map((food, order) => ({
      food,
      order,
      name: normalizeText(food.name),
      nameTokens: tokens(food.name),
      aliasTokens: tokens(food.aliases || ''),
    }))
  }
  return stapleIndex
}

function scoreStaple(entry, qTokens, qNorm) {
  let score = 0
  for (let i = 0; i < qTokens.length; i++) {
    const q = qTokens[i]
    const isLast = i === qTokens.length - 1
    let best = 0
    for (let j = 0; j < entry.nameTokens.length; j++) {
      const t = entry.nameTokens[j]
      let s = 0
      if (t === q) s = 30
      else if (t.startsWith(q) && (isLast || q.length >= 3)) s = 14
      if (s && j === 0) s += 8 // matches on the first word of the name rank higher
      if (s > best) best = s
    }
    if (!best) {
      for (const t of entry.aliasTokens) {
        if (t === q) best = Math.max(best, 12)
        else if (t.startsWith(q) && (isLast || q.length >= 3)) best = Math.max(best, 7)
      }
    }
    if (!best) return 0 // every query word has to match something
    score += best
  }
  // Bonus when the name begins with the query: more when it ends on a word.
  const nameStem = entry.nameTokens.join(' ')
  const qStem = qTokens.join(' ')
  if (nameStem === qStem) score += 60
  else if (nameStem.startsWith(`${qStem} `)) score += 35
  else if (nameStem.startsWith(qStem) || entry.name.startsWith(qNorm)) score += 6
  // Prefer short, simple names when all else is equal.
  score -= Math.min(entry.nameTokens.length, 8) * 0.5
  return score
}

/**
 * Offline search over STAPLES. Case-insensitive; prefix and whole-word
 * matches rank first; tolerates plurals and word order.
 */
export function searchStaples(query, limit = 20) {
  const qNorm = normalizeText(query)
  const qTokens = tokens(query)
  if (!qTokens.length) return []
  const scored = []
  for (const entry of getStapleIndex()) {
    const score = scoreStaple(entry, qTokens, qNorm)
    if (score > 0) scored.push({ entry, score })
  }
  scored.sort((a, b) => b.score - a.score || a.entry.order - b.entry.order)
  const max = Number(limit) > 0 ? Number(limit) : 20
  return scored.slice(0, max).map((s) => s.entry.food)
}

// ─── Open Food Facts mapping ───────────────────────────────────────
function parseServingString(s) {
  // "2 tbsp (30 g)", "30g", "1 cup (240 ml)", "1 oz", "8 fl oz"
  const str = String(s || '').toLowerCase()
  const m = str.match(/([\d.,]+)\s*(g|gr|grams?|ml|cl|l|kg|fl\.?\s*oz|oz)\b/)
  if (!m) return null
  const n = toNumber(m[1])
  if (!n || n <= 0) return null
  const u = m[2].replace(/[.\s]/g, '')
  if (u === 'ml') return { size: n, unit: 'ml' }
  if (u === 'cl') return { size: n * 10, unit: 'ml' }
  if (u === 'l') return { size: n * 1000, unit: 'ml' }
  if (u === 'kg') return { size: n * 1000, unit: 'g' }
  if (u === 'floz') return { size: round(n * 29.5735), unit: 'ml' }
  if (u === 'oz') return { size: round(n * 28.3495), unit: 'g' }
  return { size: n, unit: 'g' }
}

function offServing(product) {
  const qty = toNumber(product.serving_quantity)
  const unitRaw = String(product.serving_quantity_unit || '').toLowerCase()
  const parsed = parseServingString(product.serving_size)
  if (qty && qty > 0) {
    const unit = unitRaw === 'ml' || (!unitRaw && parsed?.unit === 'ml') ? 'ml' : 'g'
    return { size: round(qty), unit }
  }
  return parsed
}

/**
 * Open Food Facts product -> Food, or null when it has no name or no energy.
 * Handles kcal or kJ energy, sodium or salt (grams -> mg sodium), and
 * products that only carry per-serving values.
 */
export function mapOffProduct(product) {
  if (!product || typeof product !== 'object') return null
  const name = tidyName(product.product_name || product.product_name_en || product.generic_name)
  if (!name) return null

  const nut = product.nutriments || {}
  const serving = offServing(product)
  const perServingFactor = serving?.size > 0 ? 100 / serving.size : null
  // Value per 100 g/ml: `_100g` when present, else scaled from `_serving`.
  const get = (key) => {
    const v = toNumber(nut[`${key}_100g`])
    if (v !== null) return v
    const s = toNumber(nut[`${key}_serving`])
    return s !== null && perServingFactor ? s * perServingFactor : null
  }

  let kcal = get('energy-kcal')
  if (kcal === null) {
    const kj = get('energy-kj')
    if (kj !== null) kcal = kj / KJ_PER_KCAL
  }
  if (kcal === null) {
    // Plain `energy_100g` is normalized to kJ by Open Food Facts.
    const energy = get('energy')
    if (energy !== null) kcal = energy / KJ_PER_KCAL
  }
  if (kcal === null || kcal < 0 || kcal > 950) return null

  // Sodium and salt are both in grams. salt = sodium * 2.5.
  let sodiumG = get('sodium')
  if (sodiumG === null) {
    const salt = get('salt')
    if (salt !== null) sodiumG = salt / 2.5
  }

  const brands = Array.isArray(product.brands) ? product.brands : String(product.brands || '').split(',')
  const brand = String(brands[0] || '').trim()
  const barcode = String(product.code || product._id || '').replace(/\D/g, '')

  return {
    id: barcode ? `off:${barcode}` : `off:${normalizeText(`${name} ${brand}`).replace(/ /g, '-')}`,
    name,
    brand,
    source: 'off',
    barcode,
    servingSize: serving?.size > 0 ? serving.size : 100,
    servingUnit: serving?.unit === 'ml' ? 'ml' : 'g',
    servingLabel: String(product.serving_size || '').trim(),
    per100: cleanPer100({
      kcal,
      protein: get('proteins'),
      carbs: get('carbohydrates'),
      fat: get('fat'),
      fiber: get('fiber'),
      sugar: get('sugars'),
      sodium: sodiumG === null ? 0 : sodiumG * 1000,
    }),
  }
}

// ─── USDA FoodData Central mapping ─────────────────────────────────
// Search results use flat entries { nutrientId, nutrientNumber, unitName,
// value }; food details use { nutrient: { id, number, unitName }, amount }.
function usdaEntry(entry) {
  if (!entry) return null
  const n = entry.nutrient || {}
  const id = toNumber(entry.nutrientId ?? n.id)
  const number = String(entry.nutrientNumber ?? n.number ?? '')
  const value = toNumber(entry.value ?? entry.amount)
  const unit = String(entry.unitName ?? n.unitName ?? '').toLowerCase()
  if (value === null) return null
  return { id, number, value, unit }
}

function usdaNutrient(entries, ids, numbers = []) {
  for (const id of ids) {
    const hit = entries.find((e) => e.id === id)
    if (hit) return hit
  }
  for (const number of numbers) {
    const hit = entries.find((e) => e.number === number)
    if (hit) return hit
  }
  return null
}

function usdaServing(food) {
  const size = toNumber(food.servingSize)
  const unitRaw = String(food.servingSizeUnit || '').toLowerCase()
  const household = tidyName(food.householdServingFullText).toLowerCase()
  if (size && size > 0) {
    const unit = unitRaw === 'ml' || unitRaw === 'mlt' ? 'ml' : 'g'
    const amount = `${round(size)} ${unit}`
    return { size: round(size), unit, label: household ? `${household} (${amount})` : amount }
  }
  // Generic foods: search results may carry foodMeasures, details foodPortions.
  const measure = (food.foodMeasures || []).find((m) => toNumber(m?.gramWeight) > 0)
  if (measure) {
    const g = round(toNumber(measure.gramWeight))
    const text = String(measure.disseminationText || '').trim()
    const named = text && !/not specified/i.test(text)
    return { size: g, unit: 'g', label: named ? `${text} (${g} g)` : `${g} g` }
  }
  const portion = (food.foodPortions || []).find((p) => toNumber(p?.gramWeight) > 0)
  if (portion) {
    const g = round(toNumber(portion.gramWeight))
    const unitName = portion.measureUnit?.name && portion.measureUnit.name !== 'undetermined' ? portion.measureUnit.name : ''
    const text = String(
      portion.portionDescription || [portion.amount, unitName || portion.modifier].filter(Boolean).join(' ')
    ).trim()
    const named = text && !/not specified/i.test(text)
    return { size: g, unit: 'g', label: named ? `${text} (${g} g)` : `${g} g` }
  }
  return { size: 100, unit: 'g', label: '' }
}

/**
 * USDA food (search result or food details) -> Food, or null when it has no
 * name or no energy. All USDA nutrient values are per 100 g (or 100 ml).
 */
export function mapUsdaFood(food) {
  if (!food || typeof food !== 'object') return null
  const name = tidyName(food.description)
  if (!name) return null

  const entries = (food.foodNutrients || []).map(usdaEntry).filter(Boolean)
  const serving = usdaServing(food)

  // Energy: 1008 / '208' is kcal. Foundation foods often only carry the
  // Atwater values (2047 general, 2048 specific) or kJ (1062 / '268').
  let kcal = null
  const energy = usdaNutrient(entries, [1008, 2047, 2048], ['208', '957', '958'])
  if (energy) kcal = energy.unit === 'kj' ? energy.value / KJ_PER_KCAL : energy.value
  if (kcal === null) {
    const kj = usdaNutrient(entries, [1062], ['268'])
    if (kj) kcal = kj.value / KJ_PER_KCAL
  }
  // Branded food details sometimes only have the label panel (per serving).
  const label = food.labelNutrients
  const labelPer100 = (key) => {
    const v = toNumber(label?.[key]?.value)
    return v !== null && serving.size > 0 && toNumber(food.servingSize) > 0 ? (v * 100) / serving.size : null
  }
  if (kcal === null) kcal = labelPer100('calories')
  if (kcal === null || kcal < 0 || kcal > 950) return null

  const grams = (ids, numbers, labelKey) => {
    const hit = usdaNutrient(entries, ids, numbers)
    if (hit) return hit.unit === 'mg' ? hit.value / 1000 : hit.value
    return labelKey ? labelPer100(labelKey) : null
  }
  const sodiumHit = usdaNutrient(entries, [1093], ['307'])
  let sodium = null
  if (sodiumHit) sodium = sodiumHit.unit === 'g' ? sodiumHit.value * 1000 : sodiumHit.value
  else sodium = labelPer100('sodium')

  const barcode = String(food.gtinUpc || '').replace(/\D/g, '')
  const brand = tidyName(food.brandName || food.brandOwner)

  return {
    id: `usda:${food.fdcId}`,
    name,
    brand,
    source: 'usda',
    barcode,
    servingSize: serving.size,
    servingUnit: serving.unit,
    servingLabel: serving.label,
    per100: cleanPer100({
      kcal,
      protein: grams([1003], ['203'], 'protein'),
      carbs: grams([1005, 1050], ['205', '205.2'], 'carbohydrates'),
      fat: grams([1004, 1085], ['204', '298'], 'fat'),
      fiber: grams([1079], ['291'], 'fiber'),
      sugar: grams([2000, 1063], ['269', '269.3'], 'sugars'),
      sodium,
    }),
  }
}

// ─── De-duplication ────────────────────────────────────────────────
function barcodeKey(code) {
  return String(code || '').replace(/\D/g, '').replace(/^0+/, '')
}

function nameKey(food) {
  return `${tokens(food.name).join(' ')}|${normalizeText(food.brand)}`
}

/**
 * Keep the first of any foods that share a barcode (ignoring leading zeros,
 * so UPC-A and EAN-13 forms match) or a normalized name + brand.
 */
export function dedupeFoods(foods) {
  const seenCodes = new Set()
  const seenNames = new Set()
  const out = []
  for (const food of foods || []) {
    if (!food) continue
    const bc = barcodeKey(food.barcode)
    const nk = nameKey(food)
    if ((bc && seenCodes.has(bc)) || seenNames.has(nk)) continue
    if (bc) seenCodes.add(bc)
    seenNames.add(nk)
    out.push(food)
  }
  return out
}

// ─── Network plumbing ──────────────────────────────────────────────
class FoodApiError extends Error {
  constructor(code, message, status = 0) {
    super(message)
    this.name = 'FoodApiError'
    this.code = code
    this.status = status
  }
}

function isAbort(err, signal) {
  return !!signal?.aborted || err?.name === 'AbortError'
}

/** GET JSON with a timeout, honouring the caller's AbortSignal. */
async function getJson(url, signal) {
  if (typeof fetch !== 'function') throw new FoodApiError('network', 'fetch is not available')
  const ctrl = new AbortController()
  let timedOut = false
  const onAbort = () => ctrl.abort()
  if (signal) {
    if (signal.aborted) ctrl.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  const timer = setTimeout(() => {
    timedOut = true
    ctrl.abort()
  }, TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
    if (!res.ok) {
      if (res.status === 429) throw new FoodApiError('rate_limited', 'Rate limit reached. Try again later.', 429)
      throw new FoodApiError('http', `Request failed (${res.status})`, res.status)
    }
    try {
      return await res.json()
    } catch (err) {
      if (isAbort(err, signal) || timedOut) throw err
      throw new FoodApiError('bad_response', 'Unexpected response')
    }
  } catch (err) {
    if (err instanceof FoodApiError) throw err
    if (signal?.aborted) {
      const abort = new Error('Aborted')
      abort.name = 'AbortError'
      throw abort
    }
    if (timedOut) throw new FoodApiError('timeout', 'Request timed out')
    throw new FoodApiError('network', err?.message || 'Network error')
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onAbort)
  }
}

function describeError(source, err) {
  return {
    source,
    code: err?.code || 'network',
    message: err?.message || 'Network error',
    status: err?.status || 0,
  }
}

function buildUrl(base, params) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) qs.set(k, String(v))
  return `${base}?${qs.toString()}`
}

// ─── Online sources ────────────────────────────────────────────────
async function searchOff(query, signal) {
  // Plain words only: the search service takes Lucene syntax, where
  // characters like ":" or "(" would change the meaning of the query.
  const q = String(query).replace(/[^\p{L}\p{N}%]+/gu, ' ').trim()
  if (!q) return []
  let products
  try {
    // Search-a-licious: the full-text search service for Open Food Facts.
    const data = await getJson(
      buildUrl(OFF_SEARCH_URL, { q, langs: 'en', page_size: PER_SOURCE, fields: OFF_FIELDS }),
      signal
    )
    if (!Array.isArray(data?.hits)) throw new FoodApiError('bad_response', 'Unexpected response')
    products = data.hits
  } catch (err) {
    if (isAbort(err, signal)) throw err
    // Fall back to the legacy full-text endpoint on the main site.
    const data = await getJson(
      buildUrl(OFF_LEGACY_SEARCH_URL, {
        search_terms: q, search_simple: 1, action: 'process', json: 1,
        page_size: PER_SOURCE, fields: OFF_FIELDS,
      }),
      signal
    )
    if (!Array.isArray(data?.products)) throw new FoodApiError('bad_response', 'Unexpected response')
    products = data.products
  }
  return products.map(mapOffProduct).filter(Boolean)
}

async function searchUsda(query, signal, usdaApiKey, { brandedOnly = false } = {}) {
  const data = await getJson(
    buildUrl(USDA_SEARCH_URL, {
      api_key: String(usdaApiKey || '').trim() || 'DEMO_KEY',
      query: String(query).trim(),
      dataType: brandedOnly ? 'Branded' : 'Foundation,SR Legacy,Survey (FNDDS),Branded',
      pageSize: PER_SOURCE,
    }),
    signal
  )
  if (!Array.isArray(data?.foods)) throw new FoodApiError('bad_response', 'Unexpected response')
  return data.foods.map(mapUsdaFood).filter(Boolean)
}

/** USDA generic foods first, then branded results from both sources in turn. */
function mergeOnline(offFoods, usdaFoods) {
  const generic = usdaFoods.filter((f) => !f.brand && !f.barcode)
  const branded = usdaFoods.filter((f) => f.brand || f.barcode)
  const out = [...generic]
  for (let i = 0; i < Math.max(offFoods.length, branded.length); i++) {
    if (offFoods[i]) out.push(offFoods[i])
    if (branded[i]) out.push(branded[i])
  }
  return out
}

const cache = new Map()
const CACHE_LIMIT = 60

function cached(key, run) {
  if (cache.has(key)) return Promise.resolve(cache.get(key))
  return run().then((value) => {
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value)
    cache.set(key, value)
    return value
  })
}

/** Forget cached online results (used by tests; harmless to call anytime). */
export function clearFoodCache() {
  cache.clear()
}

// ─── Public search ─────────────────────────────────────────────────
/**
 * Staples first, then Open Food Facts and USDA results, de-duplicated and
 * capped. Never throws. See the top of this file for `errors`.
 */
export async function searchFoodsDetailed(query, { signal, usdaApiKey } = {}) {
  const q = String(query ?? '').trim()
  const staples = searchStaples(q, 8)
  const result = { foods: staples, errors: [], online: false, aborted: false }
  if (normalizeText(q).length < MIN_ONLINE_QUERY) return result
  if (signal?.aborted) return { ...result, aborted: true }

  const qKey = normalizeText(q)
  const key = String(usdaApiKey || '').trim()
  const [off, usda] = await Promise.allSettled([
    cached(`off|${qKey}`, () => searchOff(q, signal)),
    cached(`usda|${key}|${qKey}`, () => searchUsda(q, signal, key)),
  ])
  if (signal?.aborted) return { ...result, aborted: true }

  const errors = []
  if (off.status === 'rejected') errors.push(describeError('off', off.reason))
  if (usda.status === 'rejected') errors.push(describeError('usda', usda.reason))
  const online = mergeOnline(
    off.status === 'fulfilled' ? off.value : [],
    usda.status === 'fulfilled' ? usda.value : []
  )
  return {
    foods: dedupeFoods([...staples, ...online]).slice(0, MAX_RESULTS),
    errors,
    online: errors.length < 2,
    aborted: false,
  }
}

/**
 * Thin wrapper over searchFoodsDetailed that returns just the foods. After it
 * resolves, searchFoods.lastError is the first online error or null.
 */
export async function searchFoods(query, options = {}) {
  let result
  try {
    result = await searchFoodsDetailed(query, options)
  } catch (err) {
    // Belt and braces: nothing above should throw, but search must not either.
    result = { foods: searchStaples(query, 8), errors: [describeError('off', err)], aborted: false }
  }
  if (!result.aborted) searchFoods.lastError = result.errors[0] || null
  return result.foods
}
searchFoods.lastError = null

// ─── Barcodes ──────────────────────────────────────────────────────
/**
 * Forms of a barcode worth trying, most likely first. A 12-digit UPC-A and
 * its 13-digit EAN-13 form differ only by a leading zero, and scanners and
 * databases do not agree on which one to use.
 */
export function barcodeVariants(code) {
  const digits = String(code ?? '').replace(/\D/g, '')
  if (digits.length < 6) return []
  const out = [digits]
  const add = (v) => {
    if (v && !out.includes(v)) out.push(v)
  }
  if (digits.length === 12) add(`0${digits}`)
  if (digits.length === 13 && digits.startsWith('0')) add(digits.slice(1))
  if (digits.length === 14 && digits.startsWith('0')) {
    add(digits.slice(1))
    if (digits.startsWith('00')) add(digits.slice(2))
  }
  if (digits.length > 8 && digits.length < 13) add(digits.padStart(13, '0'))
  return out
}

/**
 * Look a barcode up on Open Food Facts (then USDA branded foods as a
 * fallback). Resolves a Food, or null when unknown or when the lookup failed;
 * lookupBarcode.lastError tells the two apart (see the top of this file).
 */
export async function lookupBarcode(code, { signal, usdaApiKey } = {}) {
  const variants = barcodeVariants(code)
  if (!variants.length || signal?.aborted) return null
  let firstError = null

  for (const variant of variants) {
    try {
      const data = await getJson(`${OFF_PRODUCT_URL}/${variant}.json?fields=${OFF_FIELDS}`, signal)
      if (data?.product && data.status !== 0) {
        const food = mapOffProduct({ ...data.product, code: data.product.code || data.code || variant })
        if (food) {
          lookupBarcode.lastError = null
          return food
        }
      }
    } catch (err) {
      if (isAbort(err, signal)) return null
      if (err?.status === 404) continue // unknown product: try the next form
      firstError = firstError || describeError('off', err)
      break // network trouble: other forms would fail the same way
    }
  }

  try {
    const wanted = barcodeKey(variants[0])
    const foods = await searchUsda(variants[0], signal, usdaApiKey, { brandedOnly: true })
    const match = foods.find((f) => barcodeKey(f.barcode) === wanted)
    if (match) {
      lookupBarcode.lastError = null
      return match
    }
  } catch (err) {
    if (isAbort(err, signal)) return null
    firstError = firstError || describeError('usda', err)
  }

  lookupBarcode.lastError = firstError
  return null
}
lookupBarcode.lastError = null

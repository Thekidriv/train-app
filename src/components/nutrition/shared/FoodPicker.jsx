// src/components/nutrition/shared/FoodPicker.jsx
// Bottom sheet for choosing a food and an amount.
// Props: { open, onClose, onPick({ food, grams }), title?, confirmLabel? }
//
// Browse (search, Recent, Favorites, My foods, Scan, Create food)
//   -> portion step (amount, nutrients, favorite, price) -> onPick + close.

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Search, ScanLine, Plus, X, Loader2, Star, Trash2, ChevronRight, WifiOff } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import * as foodApi from '../../../lib/nutrition/foodApi'
import { scaleNutrients, servingGrams, foodKey } from '../../../lib/nutrition/macros'
import BarcodeScanner from '../scan/BarcodeScanner'
import { sameBarcode } from '../scan/barcode'
import FoodSheet from './FoodSheet'
import FoodPortionStep from './FoodPortionStep'
import FoodCreateForm from './FoodCreateForm'
import { fmtKcal, fmtAmount } from './MacroBits'

const DEBOUNCE_MS = 300
const TABS = [
  { id: 'recent', label: 'Recent' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'mine', label: 'My foods' },
]

function isAbort(err) {
  return err?.name === 'AbortError' || err?.code === 20
}

const NO_FOODS = []

function dedupe(foods) {
  const seen = new Set()
  const out = []
  for (const f of foods) {
    if (!f) continue
    const k = foodKey(f)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(f)
  }
  return out
}

function matchesQuery(food, q) {
  const hay = `${food.name || ''} ${food.brand || ''}`.toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((t) => hay.includes(t))
}

function safeStaples(q) {
  try {
    const r = foodApi.searchStaples(q, 12)
    return Array.isArray(r) ? r : []
  } catch {
    return []
  }
}

export default function FoodPicker({ open, onClose, onPick, title = 'Add food', confirmLabel = 'Add' }) {
  const usdaApiKey = useNutritionStore((s) => s.prefs.usdaApiKey)
  const recentFoods = useNutritionStore((s) => s.recentFoods)
  const customFoods = useNutritionStore((s) => s.customFoods)
  const favorites = useNutritionStore((s) => s.favorites)
  const storedFavorites = useNutritionStore((s) => s.favoriteFoods) || NO_FOODS
  const deleteCustomFood = useNutritionStore((s) => s.deleteCustomFood)

  const [view, setView] = useState('browse') // 'browse' | 'portion' | 'create'
  const [tab, setTab] = useState('recent')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [onlineFailed, setOnlineFailed] = useState(false)
  const [selected, setSelected] = useState(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  // null | { status: 'loading' | 'notfound' | 'error', code }
  const [scan, setScan] = useState(null)
  const [createSeed, setCreateSeed] = useState({ name: '', barcode: '' })

  const scanAbort = useRef(null)
  const customRef = useRef(customFoods)
  customRef.current = customFoods

  // Fresh start every time the sheet opens.
  useEffect(() => {
    if (!open) {
      scanAbort.current?.abort()
      return
    }
    setView('browse')
    setQuery('')
    setResults([])
    setLoading(false)
    setOnlineFailed(false)
    setSelected(null)
    setScannerOpen(false)
    setScan(null)
    setCreateSeed({ name: '', barcode: '' })
  }, [open])

  useEffect(() => () => scanAbort.current?.abort(), [])

  // Search: local matches right away, online after a short pause. Each new
  // keystroke cancels the previous request.
  const q = query.trim()
  useEffect(() => {
    if (!open) return undefined
    if (q.length < 2) {
      setResults([])
      setLoading(false)
      setOnlineFailed(false)
      return undefined
    }
    const mine = customRef.current.filter((f) => matchesQuery(f, q))
    const local = dedupe([...mine, ...safeStaples(q)])
    setResults(local)
    setLoading(true)
    setOnlineFailed(false)

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const found = await foodApi.searchFoods(q, { signal: controller.signal, usdaApiKey })
        if (controller.signal.aborted) return
        setResults(dedupe([...mine, ...(Array.isArray(found) ? found : []), ...local]))
        // searchFoods never throws; it reports online trouble on lastError.
        setOnlineFailed(!!foodApi.searchFoods.lastError)
        setLoading(false)
      } catch (err) {
        if (controller.signal.aborted || isAbort(err)) return
        setOnlineFailed(true)
        setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [q, open, usdaApiKey])

  const favoriteFoods = useMemo(() => {
    const set = new Set(favorites)
    return dedupe([...storedFavorites, ...customFoods, ...recentFoods]).filter((f) => set.has(foodKey(f)))
  }, [favorites, storedFavorites, customFoods, recentFoods])

  const choose = (food) => {
    setSelected(food)
    setView('portion')
  }

  const openCreate = (seed = {}) => {
    setCreateSeed({ name: seed.name || '', barcode: seed.barcode || '' })
    setView('create')
  }

  const runLookup = async (code) => {
    scanAbort.current?.abort()
    // Foods already on this phone first (works offline). The scanner reports
    // UPC-A as 13 digits while a label typed by hand has 12, so compare loosely.
    const known = [...customRef.current, ...storedFavorites, ...recentFoods]
    const local = known.find((f) => sameBarcode(f.barcode, code))
    if (local) {
      setScan(null)
      choose(local)
      return
    }
    const controller = new AbortController()
    scanAbort.current = controller
    setScan({ status: 'loading', code })
    try {
      const food = await foodApi.lookupBarcode(code, { signal: controller.signal, usdaApiKey })
      if (controller.signal.aborted) return
      if (food) {
        setScan(null)
        choose(food)
      } else {
        // null with lastError set means the lookup failed, not "no such product".
        setScan({ status: foodApi.lookupBarcode.lastError ? 'error' : 'notfound', code })
      }
    } catch (err) {
      if (controller.signal.aborted || isAbort(err)) return
      setScan({ status: 'error', code })
    }
  }

  const onDetected = (code) => {
    setScannerOpen(false)
    const clean = String(code || '').trim()
    if (!clean) return
    setView('browse')
    runLookup(clean)
  }

  const cancelScan = () => {
    scanAbort.current?.abort()
    setScan(null)
  }

  const confirm = (picked) => {
    onPick?.(picked)
    onClose?.()
  }

  if (!open) return null

  const sheetTitle = view === 'portion' ? 'How much?' : view === 'create' ? 'Create food' : title
  const onBack = view === 'browse' ? undefined : () => setView('browse')

  let list = null
  if (view === 'browse' && !scan) {
    if (q.length >= 2) {
      list = (
        <FoodList
          foods={results}
          onChoose={choose}
          favorites={favorites}
          empty={
            loading ? null : (
              <EmptyState
                title={`No match for "${q}"`}
                body="Try a shorter name, scan the barcode, or add it yourself."
                actionLabel="Create this food"
                onAction={() => openCreate({ name: q })}
              />
            )
          }
        />
      )
    } else if (tab === 'recent') {
      list = (
        <FoodList
          foods={recentFoods}
          onChoose={choose}
          favorites={favorites}
          empty={
            <EmptyState
              title="Nothing logged yet"
              body="Search above or scan a barcode. Foods you log show up here for one-tap adding."
            />
          }
        />
      )
    } else if (tab === 'favorites') {
      list = (
        <FoodList
          foods={favoriteFoods}
          onChoose={choose}
          favorites={favorites}
          empty={
            <EmptyState
              title="No favorites yet"
              body="Tap the star on a food's amount screen to keep it here."
            />
          }
        />
      )
    } else {
      list = (
        <FoodList
          foods={customFoods}
          onChoose={choose}
          favorites={favorites}
          onDelete={(food) => {
            if (window.confirm(`Delete "${food.name}" from My foods? Past diary entries are kept.`)) {
              deleteCustomFood(food.id)
            }
          }}
          empty={
            <EmptyState
              title="No foods of your own yet"
              body="Add anything the search does not have, straight from the label."
              actionLabel="Create food"
              onAction={() => openCreate()}
            />
          }
        />
      )
    }
  }

  return (
    <>
      <FoodSheet open={open} onClose={scannerOpen ? undefined : onClose} title={sheetTitle} onBack={onBack}>
        {view === 'browse' ? (
          <div className="flex flex-col h-[72vh] max-h-full">
            <div className="p-3 space-y-2 flex-shrink-0">
              <div className="flex items-center h-12 bg-bg-2 border border-bg-3 rounded-xl pl-3 focus-within:border-accent">
                <Search size={18} className="text-txt-muted flex-shrink-0" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    if (scan) cancelScan()
                  }}
                  placeholder="Search foods"
                  aria-label="Search foods"
                  autoComplete="off"
                  autoCorrect="off"
                  enterKeyHint="search"
                  className="flex-1 min-w-0 bg-transparent text-white text-base outline-none px-2 placeholder:text-txt-muted [&::-webkit-search-cancel-button]:hidden"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="w-11 h-11 flex items-center justify-center text-txt-muted hover:text-white"
                  >
                    <X size={18} />
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    cancelScan()
                    setScannerOpen(true)
                  }}
                  className="h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <ScanLine size={16} /> Scan barcode
                </button>
                <button
                  type="button"
                  onClick={() => openCreate({ name: q.length >= 2 ? q : '' })}
                  className="h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <Plus size={16} /> Create food
                </button>
              </div>

              {/* One fixed-height row: tabs, or search status. No jumping. */}
              <div className="h-11 flex items-center">
                {scan ? (
                  <span className="text-xs text-txt-muted">Barcode {scan.code}</span>
                ) : q.length >= 2 ? (
                  <div className="flex items-center gap-2 text-xs text-txt-muted" aria-live="polite">
                    {loading ? (
                      <>
                        <Loader2 size={14} className="animate-spin" /> Searching online…
                      </>
                    ) : onlineFailed ? (
                      <>
                        <WifiOff size={14} /> Online search unavailable. Showing foods saved on this phone.
                      </>
                    ) : (
                      <span>
                        {results.length} {results.length === 1 ? 'result' : 'results'}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex gap-2 w-full" role="tablist">
                    {TABS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.id}
                        onClick={() => setTab(t.id)}
                        className={`flex-1 h-11 rounded-xl text-sm font-semibold border ${
                          tab === t.id
                            ? 'bg-accent/15 border-accent text-accent-light'
                            : 'bg-transparent border-bg-3 text-txt-secondary'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain border-t border-bg-3">
              {scan ? (
                <ScanStatus
                  scan={scan}
                  onCreate={() => {
                    const code = scan.code
                    setScan(null)
                    openCreate({ barcode: code })
                  }}
                  onRetry={() => runLookup(scan.code)}
                  onRescan={() => {
                    cancelScan()
                    setScannerOpen(true)
                  }}
                  onCancel={cancelScan}
                />
              ) : (
                list
              )}
            </div>
          </div>
        ) : null}

        {view === 'portion' && selected ? (
          <FoodPortionStep key={foodKey(selected)} food={selected} confirmLabel={confirmLabel} onConfirm={confirm} />
        ) : null}

        {view === 'create' ? (
          <FoodCreateForm
            key={`${createSeed.barcode}|${createSeed.name}`}
            initialName={createSeed.name}
            barcode={createSeed.barcode}
            onSaved={choose}
          />
        ) : null}
      </FoodSheet>

      <BarcodeScanner open={open && scannerOpen} onClose={() => setScannerOpen(false)} onDetected={onDetected} />
    </>
  )
}

function FoodList({ foods, onChoose, favorites, onDelete, empty }) {
  if (!foods.length) return empty
  return (
    <ul className="divide-y divide-bg-3">
      {foods.map((food) => {
        const key = foodKey(food)
        const serving = servingGrams(food)
        const unit = food.servingUnit === 'ml' ? 'ml' : 'g'
        const kcal = scaleNutrients(food.per100, serving).kcal
        const sub = [food.brand, food.servingLabel || `${fmtAmount(serving)} ${unit}`].filter(Boolean).join(' · ')
        return (
          <li key={key} className="flex items-stretch">
            <button
              type="button"
              onClick={() => onChoose(food)}
              className="flex-1 min-w-0 min-h-[56px] px-4 py-2 flex items-center gap-3 text-left active:bg-bg-2"
            >
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="text-sm text-white font-medium truncate">{food.name}</span>
                  {favorites.includes(key) ? (
                    <Star size={12} className="text-warn flex-shrink-0" fill="currentColor" aria-label="Favorite" />
                  ) : null}
                </span>
                <span className="block text-xs text-txt-muted truncate">{sub}</span>
              </span>
              <span className="text-sm text-white tabular-nums flex-shrink-0">
                {fmtKcal(kcal)} <span className="text-xs text-txt-muted">kcal</span>
              </span>
              {onDelete ? null : <ChevronRight size={16} className="text-txt-muted flex-shrink-0" />}
            </button>
            {onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(food)}
                aria-label={`Delete ${food.name}`}
                className="w-12 flex items-center justify-center text-txt-muted hover:text-danger"
              >
                <Trash2 size={16} />
              </button>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

function EmptyState({ title, body, actionLabel, onAction }) {
  return (
    <div className="px-6 py-10 text-center">
      <div className="text-sm font-semibold text-white">{title}</div>
      <p className="text-xs text-txt-secondary mt-1">{body}</p>
      {actionLabel ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 h-11 px-4 rounded-xl bg-accent text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          <Plus size={16} /> {actionLabel}
        </button>
      ) : null}
    </div>
  )
}

function ScanStatus({ scan, onCreate, onRetry, onRescan, onCancel }) {
  if (scan.status === 'loading') {
    return (
      <div className="px-6 py-10 text-center" aria-live="polite">
        <Loader2 size={22} className="animate-spin text-accent mx-auto" />
        <div className="text-sm text-white mt-3">Looking up barcode…</div>
        <button type="button" onClick={onCancel} className="mt-3 h-11 px-4 text-sm text-txt-secondary">
          Cancel
        </button>
      </div>
    )
  }
  const notFound = scan.status === 'notfound'
  return (
    <div className="px-6 py-8 text-center" aria-live="polite">
      <div className="text-sm font-semibold text-white">
        {notFound ? 'Not found' : 'Could not look that up'}
      </div>
      <p className="text-xs text-txt-secondary mt-1">
        {notFound
          ? 'That barcode is not in the database. Create it once from the label and it will scan next time.'
          : 'The lookup failed, most likely no connection. Try again, or create the food from the label.'}
      </p>
      <div className="mt-4 space-y-2">
        <button
          type="button"
          onClick={onCreate}
          className="w-full h-12 rounded-xl bg-accent text-white text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Plus size={16} /> Create it
        </button>
        <div className="grid grid-cols-2 gap-2">
          {notFound ? (
            <button type="button" onClick={onRescan} className="h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold">
              Scan again
            </button>
          ) : (
            <button type="button" onClick={onRetry} className="h-11 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold">
              Try again
            </button>
          )}
          <button type="button" onClick={onCancel} className="h-11 rounded-xl bg-bg-2 border border-bg-3 text-txt-secondary text-sm font-semibold">
            Back to search
          </button>
        </div>
      </div>
    </div>
  )
}

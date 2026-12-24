// src/components/nutrition/recipes/RecipesView.jsx
// Recipes tab: a searchable recipe library with tag filters, plus saved
// meals. Opens a recipe's detail or the editor in place.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, Plus, X, ChefHat, SearchX, ChevronRight, FileWarning, Sparkles } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { recipeTotals } from '../../../lib/nutrition/macros'
import { STARTER_RECIPES } from '../../../lib/nutrition/starterRecipes'
import StoredImage from '../shared/StoredImage'
import RecipeDetail from './RecipeDetail'
import RecipeEditor, { stashedEditorKey, clearEditorStash, editorStashDirty } from './RecipeEditor'
import SavedMeals from './SavedMeals'
import { Chip, MACRO, fmtMoney, inputCls } from './recipeUi'

// Remembered while the app is open, so coming back to this tab feels stable.
const memo = { segment: 'recipes', detailId: null }

function RecipeCard({ recipe, prices, onOpen }) {
  const t = recipeTotals(recipe, prices)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left bg-bg-1 border border-bg-3 rounded-2xl p-3 flex items-center gap-3 active:bg-bg-2 transition-colors"
    >
      {recipe.imageId ? (
        <StoredImage imageId={recipe.imageId} alt={recipe.name} className="w-20 h-20 rounded-xl object-cover bg-bg-2 flex-shrink-0" />
      ) : null}
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="text-[15px] font-bold text-white leading-snug">{recipe.name}</div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums">
          <span className="font-semibold text-white">{Math.round(t.perServing.kcal)} kcal</span>
          <span className="font-semibold" style={{ color: MACRO.protein }}>
            {Math.round(t.perServing.protein)} g protein
          </span>
          {t.cost > 0 && <span className="text-txt-secondary">{fmtMoney(t.costPerServing)}</span>}
          <span className="text-txt-muted">per serving</span>
        </div>
        {recipe.tags?.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {recipe.tags.slice(0, 4).map((tag) => (
              <span key={tag} className="px-2 py-0.5 rounded-full bg-bg-2 text-[11px] font-medium text-txt-secondary">
                {tag}
              </span>
            ))}
            {recipe.tags.length > 4 && <span className="text-[11px] text-txt-muted self-center">+{recipe.tags.length - 4}</span>}
          </div>
        )}
      </div>
      <ChevronRight size={18} className="text-txt-muted flex-shrink-0" />
    </button>
  )
}

export default function RecipesView() {
  const recipes = useNutritionStore((s) => s.recipes)
  const savedMeals = useNutritionStore((s) => s.savedMeals)
  const prices = useNutritionStore((s) => s.prices)
  const openRecipeId = useNutritionStore((s) => s.openRecipeId)
  const clearOpenRecipe = useNutritionStore((s) => s.clearOpenRecipe)
  const saveRecipe = useNutritionStore((s) => s.saveRecipe)

  // view: { mode: 'list' } | { mode: 'detail', id } | { mode: 'edit', id | null }
  const [view, setView] = useState(() => {
    const key = stashedEditorKey()
    if (key && !openRecipeId) return { mode: 'edit', id: key === 'new' ? null : key }
    if (memo.detailId) return { mode: 'detail', id: memo.detailId }
    return { mode: 'list' }
  })
  const [segment, setSegmentState] = useState(memo.segment)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const [toast, setToast] = useState('')
  const [, bump] = useState(0)
  const topRef = useRef(null)
  const toastTimer = useRef(null)

  const setSegment = (s) => {
    memo.segment = s
    setSegmentState(s)
  }

  const go = useCallback((next) => {
    memo.detailId = next.mode === 'detail' ? next.id : next.mode === 'edit' ? memo.detailId : null
    setView(next)
  }, [])

  const notify = useCallback((msg) => {
    setToast(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2400)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  // Another tab (Plan, Inbox) asked to open a recipe.
  useEffect(() => {
    if (!openRecipeId) return
    const exists = useNutritionStore.getState().recipes.some((r) => r.id === openRecipeId)
    if (exists) {
      memo.segment = 'recipes'
      setSegmentState('recipes')
      go({ mode: 'detail', id: openRecipeId })
    } else {
      notify('That recipe no longer exists')
    }
    clearOpenRecipe()
  }, [openRecipeId, clearOpenRecipe, go, notify])

  // Start each screen at the top.
  useEffect(() => {
    topRef.current?.scrollIntoView?.({ block: 'start' })
  }, [view.mode, view.id])

  const current = view.mode !== 'list' && view.id ? recipes.find((r) => r.id === view.id) : null

  // The recipe on screen was deleted elsewhere (e.g. a restore): fall back.
  useEffect(() => {
    if ((view.mode === 'detail' || (view.mode === 'edit' && view.id)) && !current) {
      if (view.mode === 'edit') clearEditorStash()
      go({ mode: 'list' })
    }
  }, [view, current, go])

  const tagCounts = useMemo(() => {
    const counts = new Map()
    for (const r of recipes) for (const t of r.tags || []) counts.set(t, (counts.get(t) || 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  }, [recipes])

  // A tag filter whose last recipe was removed should not hide everything.
  useEffect(() => {
    if (tag && !tagCounts.includes(tag)) setTag('')
  }, [tag, tagCounts])

  const q = query.trim().toLowerCase()
  const shown = useMemo(
    () =>
      recipes.filter((r) => {
        if (tag && !(r.tags || []).includes(tag)) return false
        if (!q) return true
        return (
          r.name.toLowerCase().includes(q) ||
          (r.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          (r.ingredients || []).some((i) => String(i.food?.name || '').toLowerCase().includes(q))
        )
      }),
    [recipes, q, tag]
  )

  const toastEl = toast ? (
    <div className="fixed left-0 right-0 bottom-24 z-[60] flex justify-center px-4 pointer-events-none" role="status" aria-live="polite">
      <div className="bg-bg-4 border border-bg-5 text-white text-sm font-semibold px-4 py-2.5 rounded-full shadow-lg max-w-full truncate">
        {toast}
      </div>
    </div>
  ) : null

  if (view.mode === 'edit' && (!view.id || current)) {
    return (
      <>
        <div ref={topRef} />
        <RecipeEditor
          key={view.id || 'new'}
          recipe={current}
          onClose={() => go(view.id ? { mode: 'detail', id: view.id } : { mode: 'list' })}
          onSaved={(saved) => {
            notify('Recipe saved')
            go({ mode: 'detail', id: saved.id })
          }}
        />
        {toastEl}
      </>
    )
  }

  if (view.mode === 'detail' && current) {
    return (
      <>
        <div ref={topRef} />
        <RecipeDetail
          key={current.id}
          recipe={current}
          onBack={() => go({ mode: 'list' })}
          onEdit={() => go({ mode: 'edit', id: current.id })}
          onOpen={(id) => go({ mode: 'detail', id })}
          notify={notify}
        />
        {toastEl}
      </>
    )
  }

  // A draft left behind by opening another recipe from Plan or Inbox.
  if (stashedEditorKey() && !editorStashDirty()) clearEditorStash()
  const draftKey = stashedEditorKey()
  const draftRecipe = draftKey && draftKey !== 'new' ? recipes.find((r) => r.id === draftKey) : null
  const draftValid = draftKey === 'new' || !!draftRecipe

  const addStarters = () => {
    // Reverse so the first starter ends up at the top of the list.
    for (const r of [...STARTER_RECIPES].reverse()) saveRecipe({ ...r, seeded: true })
    notify(`Added ${STARTER_RECIPES.length} starter recipes`)
  }

  return (
    <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
      <div ref={topRef} />

      <div className="grid grid-cols-2 bg-bg-2 rounded-xl p-1" role="tablist" aria-label="Library">
        {[
          { id: 'recipes', label: 'Recipes', count: recipes.length },
          { id: 'meals', label: 'Saved meals', count: savedMeals.length },
        ].map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={segment === s.id}
            onClick={() => setSegment(s.id)}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
              segment === s.id ? 'bg-bg-4 text-white' : 'text-txt-secondary'
            }`}
          >
            {s.label}
            <span className="ml-1.5 text-xs text-txt-muted tabular-nums">{s.count}</span>
          </button>
        ))}
      </div>

      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={segment === 'recipes' ? 'Search recipes, tags, ingredients' : 'Search saved meals'}
          aria-label={segment === 'recipes' ? 'Search recipes' : 'Search saved meals'}
          className={`${inputCls} pl-10 pr-11 [&::-webkit-search-cancel-button]:hidden`}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-0 top-0 w-11 h-11 flex items-center justify-center text-txt-muted"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {segment === 'meals' ? (
        <SavedMeals query={query} notify={notify} />
      ) : (
        <>
          {draftKey && draftValid && (
            <div className="bg-warn/10 border border-warn/40 rounded-2xl p-3 flex items-center gap-3">
              <FileWarning size={20} className="text-warn flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-white">Unfinished recipe edit</div>
                <div className="text-xs text-txt-secondary truncate">{draftRecipe ? draftRecipe.name : 'New recipe'}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm('Discard the unfinished edit?')) return
                  clearEditorStash()
                  bump((n) => n + 1)
                }}
                className="min-h-[44px] px-2 text-sm font-semibold text-txt-secondary"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => go({ mode: 'edit', id: draftKey === 'new' ? null : draftKey })}
                className="min-h-[44px] px-3 rounded-xl bg-warn text-black text-sm font-semibold"
              >
                Continue
              </button>
            </div>
          )}

          {tagCounts.length > 0 && (
            <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" aria-label="Filter by tag">
              <Chip active={!tag} onClick={() => setTag('')}>All</Chip>
              {tagCounts.map((t) => (
                <Chip key={t} active={tag === t} onClick={() => setTag(tag === t ? '' : t)}>
                  {t}
                </Chip>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (draftKey && draftKey !== 'new') {
                if (!window.confirm('You have an unfinished edit of another recipe. Discard it and start a new recipe?')) return
                clearEditorStash()
              }
              go({ mode: 'edit', id: null })
            }}
            className="w-full min-h-[48px] rounded-xl border border-dashed border-accent/60 text-accent text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Plus size={18} /> New recipe
          </button>

          {recipes.length === 0 ? (
            <div className="bg-bg-1 border border-bg-3 rounded-2xl p-6 text-center space-y-3">
              <ChefHat size={30} className="mx-auto text-txt-muted" />
              <p className="text-sm font-semibold text-white">No recipes yet</p>
              <p className="text-sm text-txt-secondary leading-relaxed">
                Build a recipe from its ingredients and the app works out calories, protein and cost per serving. Or
                start with a few high-protein dinners.
              </p>
              {STARTER_RECIPES.length > 0 && (
                <button
                  type="button"
                  onClick={addStarters}
                  className="min-h-[44px] px-4 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Sparkles size={16} className="text-accent" /> Add {STARTER_RECIPES.length} starter recipes
                </button>
              )}
            </div>
          ) : shown.length === 0 ? (
            <div className="bg-bg-1 border border-bg-3 rounded-2xl p-6 text-center space-y-3">
              <SearchX size={28} className="mx-auto text-txt-muted" />
              <p className="text-sm text-txt-secondary">
                Nothing matches{q ? ` “${query.trim()}”` : ''}
                {tag ? ` in ${tag}` : ''}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setTag('')
                }}
                className="min-h-[44px] px-4 rounded-xl bg-bg-2 border border-bg-3 text-white text-sm font-semibold"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {shown.map((r) => (
                <RecipeCard key={r.id} recipe={r} prices={prices} onOpen={() => go({ mode: 'detail', id: r.id })} />
              ))}
            </div>
          )}
        </>
      )}

      {toastEl}
    </div>
  )
}

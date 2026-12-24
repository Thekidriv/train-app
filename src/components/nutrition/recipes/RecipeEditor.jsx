// src/components/nutrition/recipes/RecipeEditor.jsx
// Create or edit a recipe. The draft is kept in a module-level stash so that
// switching to another Food tab and back does not lose unsaved edits; leaving
// the editor on purpose asks before discarding them.

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Plus, Trash2, Camera, X, Loader2, Check } from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import { recipeTotals, foodKey, costFor } from '../../../lib/nutrition/macros'
import { saveImage } from '../../../lib/nutrition/imageStore'
import FoodPicker from '../shared/FoodPicker'
import StoredImage from '../shared/StoredImage'
import {
  MacroTiles, PrimaryButton, inputCls, labelCls, parseNum, fmtMoney, fmtCount, newId,
} from './recipeUi'

export const TAG_SUGGESTIONS = [
  'chicken', 'fish', 'beef', 'vegetarian', 'sauce', 'batch', 'date night', 'quick', 'breakfast', 'snack',
]

// ─── Draft stash (survives unmounting when the user switches tabs) ──
let stash = null // { key, draft, initial }

/** 'new', a recipe id, or null when nothing is being edited. */
export function stashedEditorKey() {
  return stash ? stash.key : null
}

/** True when the stashed draft differs from what was loaded. */
export function editorStashDirty() {
  return !!stash && JSON.stringify(stash.draft) !== stash.initial
}

export function clearEditorStash() {
  stash = null
}

function numText(v) {
  const n = Number(v)
  return n > 0 ? String(Math.round(n * 100) / 100) : ''
}

function draftFrom(recipe) {
  return {
    name: recipe?.name || '',
    servings: numText(recipe?.servings) || '2',
    tags: [...(recipe?.tags || [])],
    ingredients: (recipe?.ingredients || []).map((i) => ({ id: i.id || newId('ing'), food: i.food, grams: numText(i.grams) })),
    steps: recipe?.steps || '',
    sourceUrl: recipe?.sourceUrl || '',
    notes: recipe?.notes || '',
    imageId: recipe?.imageId || '',
    priceEdits: {}, // { [foodKey]: { amount: '4.99', grams: '454' } }
  }
}

function cleanTag(t) {
  return String(t || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 30)
}

export default function RecipeEditor({ recipe, onClose, onSaved }) {
  const prices = useNutritionStore((s) => s.prices)
  const saveRecipe = useNutritionStore((s) => s.saveRecipe)
  const setPrice = useNutritionStore((s) => s.setPrice)
  const clearPrice = useNutritionStore((s) => s.clearPrice)
  const allRecipes = useNutritionStore((s) => s.recipes)

  const key = recipe?.id || 'new'
  const [draft, setDraftState] = useState(() => {
    if (stash && stash.key === key) return stash.draft
    const d = draftFrom(recipe)
    stash = { key, draft: d, initial: JSON.stringify(d) }
    return d
  })
  const [pickerOpen, setPickerOpen] = useState(false)
  const [tagText, setTagText] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [nameError, setNameError] = useState(false)
  const fileRef = useRef(null)

  const dirty = stash ? JSON.stringify(draft) !== stash.initial : false

  const update = (patch) =>
    setDraftState((d) => {
      const next = { ...d, ...(typeof patch === 'function' ? patch(d) : patch) }
      if (stash && stash.key === key) stash.draft = next
      return next
    })

  // Warn before a reload or closing the tab with unsaved edits.
  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Prices as they will be after saving (store prices plus unsaved edits).
  const livePrices = useMemo(() => {
    const out = { ...prices }
    for (const [k, e] of Object.entries(draft.priceEdits)) {
      const amount = parseNum(e.amount)
      const grams = parseNum(e.grams)
      if (amount > 0 && grams > 0) out[k] = { amount, grams }
      else delete out[k]
    }
    return out
  }, [prices, draft.priceEdits])

  const liveRecipe = useMemo(
    () => ({
      servings: parseNum(draft.servings) || 1,
      ingredients: draft.ingredients.map((i) => ({ ...i, grams: parseNum(i.grams) })),
    }),
    [draft.servings, draft.ingredients]
  )
  const totals = useMemo(() => recipeTotals(liveRecipe, livePrices), [liveRecipe, livePrices])

  // ─── Ingredients ──────────────────────────────────────────────────
  const addIngredient = ({ food, grams }) => {
    if (!food) return
    const f = food.id || food.barcode ? food : { ...food, id: newId('custom') }
    const g = Number(grams) > 0 ? Number(grams) : Number(f.servingSize) > 0 ? Number(f.servingSize) : 100
    update((d) => {
      const k = foodKey(f)
      const existing = d.ingredients.find((i) => foodKey(i.food) === k)
      if (existing) {
        return {
          ingredients: d.ingredients.map((i) =>
            i === existing ? { ...i, grams: numText(parseNum(i.grams) + g) } : i
          ),
        }
      }
      return { ingredients: [...d.ingredients, { id: newId('ing'), food: f, grams: numText(g) }] }
    })
    setPickerOpen(false)
  }

  const setGrams = (id, grams) =>
    update((d) => ({ ingredients: d.ingredients.map((i) => (i.id === id ? { ...i, grams } : i)) }))

  const removeIngredient = (id) => update((d) => ({ ingredients: d.ingredients.filter((i) => i.id !== id) }))

  const priceFieldsFor = (food) => {
    const k = foodKey(food)
    if (draft.priceEdits[k]) return draft.priceEdits[k]
    const p = prices[k]
    return { amount: p?.amount > 0 ? String(p.amount) : '', grams: p?.grams > 0 ? String(p.grams) : '' }
  }

  const setPriceField = (food, field, value) =>
    update((d) => {
      const k = foodKey(food)
      const current = d.priceEdits[k] || priceFieldsFor(food)
      return { priceEdits: { ...d.priceEdits, [k]: { ...current, [field]: value } } }
    })

  // ─── Tags ─────────────────────────────────────────────────────────
  const addTag = (raw) => {
    const parts = String(raw || '').split(',').map(cleanTag).filter(Boolean)
    if (!parts.length) return
    update((d) => ({ tags: [...d.tags, ...parts.filter((t) => !d.tags.includes(t))].filter((t, i, a) => a.indexOf(t) === i) }))
    setTagText('')
  }
  const removeTag = (t) => update((d) => ({ tags: d.tags.filter((x) => x !== t) }))

  const suggestions = useMemo(() => {
    const mine = new Set(draft.tags)
    const used = allRecipes.flatMap((r) => r.tags || [])
    const all = [...TAG_SUGGESTIONS, ...used].map(cleanTag).filter(Boolean)
    return all.filter((t, i) => all.indexOf(t) === i && !mine.has(t)).slice(0, 14)
  }, [draft.tags, allRecipes])

  // ─── Photo ────────────────────────────────────────────────────────
  const onPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoBusy(true)
    setPhotoError('')
    try {
      const imageId = await saveImage(file)
      if (imageId) update({ imageId })
      else setPhotoError('Could not save that photo. Try a different one.')
    } catch {
      setPhotoError('Could not save that photo. Try a different one.')
    } finally {
      setPhotoBusy(false)
    }
  }

  // ─── Save / leave ─────────────────────────────────────────────────
  const save = () => {
    if (!draft.name.trim()) {
      setNameError(true)
      window.scrollTo?.(0, 0)
      return
    }
    // Prices first, so the saved recipe costs out everywhere straight away.
    for (const i of draft.ingredients) {
      const k = foodKey(i.food)
      const e = draft.priceEdits[k]
      if (!e) continue
      const amount = parseNum(e.amount)
      const grams = parseNum(e.grams)
      if (amount > 0 && grams > 0) {
        const old = prices[k]
        if (!old || old.amount !== amount || old.grams !== grams) setPrice(i.food, { amount, grams })
      } else if (!String(e.amount).trim() && !String(e.grams).trim() && prices[k]) {
        clearPrice(i.food)
      }
    }
    const pendingTags = tagText.split(',').map(cleanTag).filter(Boolean)
    const saved = saveRecipe({
      id: recipe?.id,
      createdAt: recipe?.createdAt,
      seeded: recipe?.seeded,
      name: draft.name,
      servings: parseNum(draft.servings) || 1,
      tags: [...draft.tags, ...pendingTags].filter((t, i, a) => a.indexOf(t) === i),
      ingredients: draft.ingredients
        .map((i) => ({ id: i.id, food: i.food, grams: parseNum(i.grams) }))
        .filter((i) => i.grams > 0),
      steps: draft.steps.replace(/\r\n/g, '\n').trim(),
      sourceUrl: draft.sourceUrl.trim(),
      notes: draft.notes.trim(),
      imageId: draft.imageId,
    })
    clearEditorStash()
    onSaved?.(saved)
  }

  const leave = () => {
    if (dirty && !window.confirm('Discard your changes to this recipe?')) return
    clearEditorStash()
    onClose?.()
  }

  const zeroGram = draft.ingredients.some((i) => !(parseNum(i.grams) > 0))

  return (
    <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
      <div className="flex items-center gap-1 -ml-2">
        <button
          type="button"
          onClick={leave}
          aria-label="Back"
          className="w-11 h-11 flex items-center justify-center text-txt-secondary hover:text-white flex-shrink-0"
        >
          <ArrowLeft size={22} />
        </button>
        <h2 className="text-lg font-bold text-white flex-1 min-w-0 truncate">{recipe ? 'Edit recipe' : 'New recipe'}</h2>
        {dirty && <span className="text-xs text-warn flex-shrink-0">Unsaved</span>}
      </div>

      {/* Basics */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
        <div>
          <label className={labelCls} htmlFor="recipe-name">Name</label>
          <input
            id="recipe-name"
            value={draft.name}
            onChange={(e) => {
              setNameError(false)
              update({ name: e.target.value })
            }}
            placeholder="e.g. Lemon chicken and rice"
            className={`${inputCls} ${nameError ? 'border-danger' : ''}`}
          />
          {nameError && <p className="text-xs text-danger mt-1">Give the recipe a name.</p>}
        </div>
        <div>
          <label className={labelCls} htmlFor="recipe-servings">Servings this makes</label>
          <input
            id="recipe-servings"
            inputMode="decimal"
            value={draft.servings}
            onChange={(e) => update({ servings: e.target.value })}
            className={`${inputCls} !w-28 tabular-nums`}
          />
        </div>

        <div>
          <div className={labelCls}>Photo (optional)</div>
          <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} className="hidden" />
          {draft.imageId ? (
            <div className="relative">
              <StoredImage imageId={draft.imageId} alt="Recipe photo" className="w-full h-40 object-cover rounded-xl bg-bg-2" />
              <div className="flex gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex-1 min-h-[44px] rounded-xl bg-bg-2 border border-bg-3 text-sm font-semibold text-white"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => update({ imageId: '' })}
                  className="flex-1 min-h-[44px] rounded-xl bg-bg-2 border border-bg-3 text-sm font-semibold text-danger"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={photoBusy}
              className="w-full min-h-[52px] rounded-xl border border-dashed border-bg-5 text-sm font-semibold text-txt-secondary flex items-center justify-center gap-2"
            >
              {photoBusy ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
              {photoBusy ? 'Saving photo' : 'Add a photo'}
            </button>
          )}
          {photoError && <p className="text-xs text-danger mt-1">{photoError}</p>}
        </div>
      </section>

      {/* Tags */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-white">Tags</h3>
        {draft.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {draft.tags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => removeTag(t)}
                aria-label={`Remove tag ${t}`}
                className="min-h-[36px] pl-3 pr-2 rounded-full bg-accent/15 text-accent text-sm font-semibold flex items-center gap-1"
              >
                {t} <X size={14} />
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input
            value={tagText}
            onChange={(e) => {
              const v = e.target.value
              if (v.endsWith(',')) addTag(v)
              else setTagText(v)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addTag(tagText)
              }
            }}
            placeholder="Add a tag"
            aria-label="Add a tag"
            className={`${inputCls} flex-1`}
          />
          <button
            type="button"
            onClick={() => addTag(tagText)}
            disabled={!cleanTag(tagText)}
            className="min-h-[44px] px-4 rounded-xl bg-bg-2 border border-bg-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            Add
          </button>
        </div>
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => addTag(t)}
                className="min-h-[36px] px-3 rounded-full bg-bg-2 border border-bg-3 text-sm text-txt-secondary flex items-center gap-1"
              >
                <Plus size={13} /> {t}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Ingredients */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-bold text-white">Ingredients</h3>
          <span className="text-xs text-txt-muted">{draft.ingredients.length || 'None'} added</span>
        </div>

        {draft.ingredients.length === 0 ? (
          <p className="text-sm text-txt-muted">
            Add each ingredient with its weight in grams. Calories and macros are worked out for you.
          </p>
        ) : (
          <ul className="space-y-2">
            {draft.ingredients.map((i) => {
              const pf = priceFieldsFor(i.food)
              const g = parseNum(i.grams)
              const cost = costFor(livePrices[foodKey(i.food)], g)
              const kcal = Math.round(((Number(i.food?.per100?.kcal) || 0) * g) / 100)
              const unit = i.food?.servingUnit === 'ml' ? 'ml' : 'g'
              return (
                <li key={i.id} className="bg-bg-2 rounded-xl p-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-white leading-snug">{i.food?.name}</div>
                      <div className="text-xs text-txt-muted tabular-nums">
                        {i.food?.brand ? `${i.food.brand} · ` : ''}
                        {kcal} kcal{cost > 0 ? ` · ${fmtMoney(cost)}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <input
                        inputMode="decimal"
                        aria-label={`Amount of ${i.food?.name}`}
                        value={i.grams}
                        onChange={(e) => setGrams(i.id, e.target.value)}
                        className={`w-20 bg-bg-3 border rounded-lg px-2 min-h-[44px] text-base text-white text-right tabular-nums focus:outline-none focus:border-accent ${
                          g > 0 ? 'border-bg-4' : 'border-danger'
                        }`}
                      />
                      <span className="text-sm text-txt-secondary w-5">{unit}</span>
                      <button
                        type="button"
                        onClick={() => removeIngredient(i.id)}
                        aria-label={`Remove ${i.food?.name}`}
                        className="w-11 h-11 flex items-center justify-center text-txt-muted hover:text-danger"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-sm text-txt-secondary">
                    <span className="text-xs text-txt-muted w-9">Price</span>
                    <span>$</span>
                    <input
                      inputMode="decimal"
                      aria-label={`Price paid for ${i.food?.name}`}
                      value={pf.amount}
                      onChange={(e) => setPriceField(i.food, 'amount', e.target.value)}
                      placeholder="0.00"
                      className="w-20 bg-bg-3 border border-bg-4 rounded-lg px-2 min-h-[44px] text-base text-white text-right tabular-nums placeholder:text-txt-muted focus:outline-none focus:border-accent"
                    />
                    <span>buys</span>
                    <input
                      inputMode="decimal"
                      aria-label={`Amount that price buys of ${i.food?.name}`}
                      value={pf.grams}
                      onChange={(e) => setPriceField(i.food, 'grams', e.target.value)}
                      placeholder="454"
                      className="w-20 bg-bg-3 border border-bg-4 rounded-lg px-2 min-h-[44px] text-base text-white text-right tabular-nums placeholder:text-txt-muted focus:outline-none focus:border-accent"
                    />
                    <span>{unit}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="w-full min-h-[48px] rounded-xl border border-dashed border-accent/60 text-accent text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Plus size={18} /> Add ingredient
        </button>
        {zeroGram && <p className="text-xs text-warn">Ingredients with no amount are left out when you save.</p>}
        {draft.ingredients.length > 0 && (
          <p className="text-xs text-txt-muted">
            Prices are per pack: what you paid and how much it holds (1 lb is 454 g). They are remembered for every
            recipe and the shopping list.
          </p>
        )}
      </section>

      {/* Live totals */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-white">Per serving</h3>
          <span className="text-xs text-txt-muted tabular-nums">
            {fmtCount(liveRecipe.servings)} serving{liveRecipe.servings === 1 ? '' : 's'}
            {totals.cost > 0 ? ` · ${fmtMoney(totals.costPerServing)} each` : ''}
          </span>
        </div>
        <MacroTiles nutrients={totals.perServing} />
        <div className="text-xs text-txt-muted tabular-nums">
          Whole recipe: {Math.round(totals.total.kcal)} kcal · {Math.round(totals.total.protein)} g protein
          {totals.cost > 0 ? ` · ${fmtMoney(totals.cost)}` : ''}
        </div>
      </section>

      {/* Method */}
      <section className="bg-bg-1 border border-bg-3 rounded-2xl p-4 space-y-3">
        <div>
          <label className={labelCls} htmlFor="recipe-steps">Steps (one per line)</label>
          <textarea
            id="recipe-steps"
            value={draft.steps}
            onChange={(e) => update({ steps: e.target.value })}
            rows={7}
            placeholder={'Heat the oven to 220°C.\nSeason the chicken.\nRoast 25 minutes.'}
            className={`${inputCls} py-2.5 leading-relaxed resize-y`}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="recipe-source">Source link (optional)</label>
          <input
            id="recipe-source"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            value={draft.sourceUrl}
            onChange={(e) => update({ sourceUrl: e.target.value })}
            placeholder="https://"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="recipe-notes">Notes (optional)</label>
          <textarea
            id="recipe-notes"
            value={draft.notes}
            onChange={(e) => update({ notes: e.target.value })}
            rows={3}
            placeholder="Swaps, what to change next time"
            className={`${inputCls} py-2.5 leading-relaxed resize-y`}
          />
        </div>
      </section>

      <div className="sticky bottom-0 -mx-4 px-4 py-3 bg-bg/95 backdrop-blur border-t border-bg-3 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={leave}
          className="min-h-[48px] rounded-xl bg-bg-2 border border-bg-3 text-white font-semibold"
        >
          Cancel
        </button>
        <PrimaryButton onClick={save} className="col-span-2">
          <Check size={18} /> Save recipe
        </PrimaryButton>
      </div>

      <FoodPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={addIngredient}
        title="Add ingredient"
        confirmLabel="Add to recipe"
      />
    </div>
  )
}

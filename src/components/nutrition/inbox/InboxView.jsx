import React, { useMemo, useState } from 'react'
import {
  Plus, Search, X, ExternalLink, Pencil, Trash2, ChefHat, Bookmark, Instagram, Youtube, Music2, Link2, Info,
} from 'lucide-react'
import useNutritionStore from '../../../store/useNutritionStore'
import StoredImage from '../shared/StoredImage'
import { deleteImage } from '../../../lib/nutrition/imageStore'
import InboxItemSheet from './InboxItemSheet'
import { STATUSES, statusLabel, safeUrl, domainOf, detectSource, displayTitle, matchesSearch } from './inboxUtils'

const SOURCE_ICONS = { instagram: Instagram, youtube: Youtube, tiktok: Music2 }

const STATUS_STYLE = {
  saved: 'bg-bg-3 text-txt-secondary',
  want: 'bg-warn/15 text-warn',
  cooked: 'bg-success/15 text-success',
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex-shrink-0 min-h-[40px] px-3.5 rounded-full text-sm font-semibold whitespace-nowrap ${
        active ? 'bg-accent text-white' : 'bg-bg-2 text-txt-secondary border border-bg-3'
      }`}
    >
      {children}
    </button>
  )
}

function SourceBadge({ url }) {
  const href = safeUrl(url)
  if (!href) return null
  const source = detectSource(href)
  const Icon = source ? SOURCE_ICONS[source.id] : Link2
  return (
    <span className="inline-flex items-center gap-1 text-xs text-txt-secondary min-w-0">
      <Icon size={13} className="flex-shrink-0" aria-hidden="true" />
      <span className="truncate">{source ? source.label : domainOf(href)}</span>
    </span>
  )
}

function ItemCard({ item, hasRecipe, onStatus, onEdit, onDelete, onRecipe, onTag }) {
  const href = safeUrl(item.url)
  const title = displayTitle(item)
  const showNote = item.note && item.note.trim() !== title

  return (
    <li className="bg-bg-1 border border-bg-3 rounded-2xl p-3 space-y-3">
      <div className="flex gap-3">
        {item.imageId ? (
          <StoredImage imageId={item.imageId} alt={title} className="w-24 h-24 rounded-xl flex-shrink-0" />
        ) : (
          <div className="w-24 h-24 rounded-xl flex-shrink-0 bg-bg-2 flex items-center justify-center text-txt-muted">
            {href ? <Link2 size={22} aria-hidden="true" /> : <Bookmark size={22} aria-hidden="true" />}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-white leading-snug line-clamp-2 break-words">{title}</h3>
            <span className={`flex-shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLE[item.status] || STATUS_STYLE.saved}`}>
              {statusLabel(item.status)}
            </span>
          </div>
          <div className="mt-1">
            <SourceBadge url={item.url} />
          </div>
          {showNote && <p className="mt-1 text-xs text-txt-secondary line-clamp-2 break-words">{item.note}</p>}
          {item.tags?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {item.tags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onTag(t)}
                  className="text-[11px] font-semibold px-2 py-1 rounded-full bg-bg-2 text-txt-secondary active:bg-bg-3"
                >
                  #{t}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-1.5" role="group" aria-label="Status">
        {STATUSES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={item.status === s.id}
            onClick={() => onStatus(s.id)}
            className={`flex-1 min-h-[44px] rounded-lg text-xs font-semibold ${
              item.status === s.id ? 'bg-bg-4 text-white' : 'bg-bg-2 text-txt-muted'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[44px] rounded-xl bg-bg-3 text-sm font-semibold text-white flex items-center justify-center gap-1.5 active:bg-bg-4"
          >
            <ExternalLink size={15} />
            Open link
          </a>
        )}
        <button
          type="button"
          onClick={onRecipe}
          className={`flex-1 min-h-[44px] rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 ${
            hasRecipe ? 'bg-bg-3 text-accent active:bg-bg-4' : 'bg-accent text-white active:bg-accent-dark'
          }`}
        >
          <ChefHat size={15} />
          {hasRecipe ? 'Open recipe' : 'Make recipe'}
        </button>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${title}`}
          className="w-11 min-h-[44px] flex-shrink-0 rounded-xl bg-bg-2 text-txt-secondary flex items-center justify-center active:bg-bg-3"
        >
          <Pencil size={16} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${title}`}
          className="w-11 min-h-[44px] flex-shrink-0 rounded-xl bg-bg-2 text-danger flex items-center justify-center active:bg-bg-3"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </li>
  )
}

function ConfirmDelete({ item, keepsImage, onCancel, onConfirm }) {
  if (!item) return null
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center" onClick={onCancel} role="presentation">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Delete saved item"
        className="bg-bg-1 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl p-4 space-y-3 pb-safe"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-bold text-white">Delete this save?</h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="w-11 h-11 -mr-2 -mt-2 flex items-center justify-center rounded-full text-txt-secondary active:bg-bg-2"
          >
            <X size={20} />
          </button>
        </div>
        <p className="text-sm text-txt-secondary break-words">
          “{displayTitle(item)}” will be removed
          {item.imageId && !keepsImage ? ', along with its screenshot' : ''}. This cannot be undone.
          {item.recipeId && keepsImage ? ' The recipe you made from it stays.' : ''}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} className="flex-1 min-h-[48px] rounded-xl bg-bg-3 text-sm font-semibold text-white active:bg-bg-4">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="flex-1 min-h-[48px] rounded-xl bg-danger text-sm font-bold text-white">
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

export default function InboxView() {
  const inbox = useNutritionStore((s) => s.inbox)
  const recipes = useNutritionStore((s) => s.recipes)
  const addInboxItem = useNutritionStore((s) => s.addInboxItem)
  const updateInboxItem = useNutritionStore((s) => s.updateInboxItem)
  const deleteInboxItem = useNutritionStore((s) => s.deleteInboxItem)
  const saveRecipe = useNutritionStore((s) => s.saveRecipe)
  const openRecipe = useNutritionStore((s) => s.openRecipe)

  const [status, setStatus] = useState('all')
  const [tag, setTag] = useState('')
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const items = Array.isArray(inbox) ? inbox : []
  const recipeIds = useMemo(() => new Set((recipes || []).map((r) => r.id)), [recipes])

  const counts = useMemo(() => {
    const c = { all: items.length, saved: 0, want: 0, cooked: 0 }
    for (const i of items) c[i.status in c ? i.status : 'saved'] += 1
    return c
  }, [items])

  const allTags = useMemo(() => {
    const n = new Map()
    for (const i of items) for (const t of i.tags || []) n.set(t, (n.get(t) || 0) + 1)
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  }, [items])

  const activeTag = allTags.includes(tag) ? tag : ''

  const visible = useMemo(
    () =>
      items.filter(
        (i) =>
          (status === 'all' || (i.status || 'saved') === status) &&
          (!activeTag || (i.tags || []).includes(activeTag)) &&
          matchesSearch(i, query),
      ),
    [items, status, activeTag, query],
  )

  const editingItem = editingId ? items.find((i) => i.id === editingId) || null : null
  const deletingItem = deletingId ? items.find((i) => i.id === deletingId) || null : null

  // True when a recipe or another inbox item still points at this image.
  const imageUsedElsewhere = (imageId, exceptItemId) =>
    !!imageId &&
    ((recipes || []).some((r) => r.imageId === imageId) ||
      items.some((i) => i.id !== exceptItemId && i.imageId === imageId))

  const openAdd = () => {
    setEditingId(null)
    setSheetOpen(true)
  }
  const openEdit = (id) => {
    setEditingId(id)
    setSheetOpen(true)
  }
  const closeSheet = () => {
    setSheetOpen(false)
    setEditingId(null)
  }

  const handleSave = (values, { keepOpen }) => {
    if (editingItem) {
      updateInboxItem(editingItem.id, values)
    } else {
      // addInboxItem always starts an item as 'saved'.
      addInboxItem({ url: values.url, title: values.title, note: values.note, tags: values.tags, imageId: values.imageId })
    }
    if (!keepOpen) closeSheet()
  }

  const confirmDelete = () => {
    const item = deletingItem
    setDeletingId(null)
    if (!item) return
    const shared = imageUsedElsewhere(item.imageId, item.id)
    deleteInboxItem(item.id)
    if (item.imageId && !shared) deleteImage(item.imageId)
  }

  const handleRecipe = (item) => {
    if (item.recipeId && recipeIds.has(item.recipeId)) {
      openRecipe(item.recipeId)
      return
    }
    const recipe = saveRecipe({
      name: item.title?.trim() || displayTitle(item),
      servings: 1,
      ingredients: [],
      steps: '',
      tags: item.tags || [],
      sourceUrl: safeUrl(item.url),
      imageId: item.imageId || '',
      notes: item.note || '',
    })
    updateInboxItem(item.id, { recipeId: recipe.id })
    openRecipe(recipe.id)
  }

  const filtered = status !== 'all' || !!activeTag || !!query.trim()
  const clearFilters = () => {
    setStatus('all')
    setTag('')
    setQuery('')
  }

  return (
    <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-white">Saved dishes</h1>
          <p className="text-xs text-txt-secondary">Reels, links and screenshots to cook later.</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="flex-shrink-0 min-h-[44px] px-4 rounded-xl bg-accent text-sm font-bold text-white flex items-center gap-1.5 active:bg-accent-dark"
        >
          <Plus size={18} />
          Add
        </button>
      </div>

      {items.length > 0 && (
        <>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-txt-muted pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search saved dishes"
              placeholder="Search saved dishes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-bg-2 border border-bg-3 rounded-xl pl-9 pr-11 py-3 text-base text-white placeholder-txt-muted focus:outline-none focus:border-accent"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-0 top-0 h-full w-11 flex items-center justify-center text-txt-secondary"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" role="group" aria-label="Filter by status">
            <Chip active={status === 'all'} onClick={() => setStatus('all')}>All {counts.all}</Chip>
            {STATUSES.map((s) => (
              <Chip key={s.id} active={status === s.id} onClick={() => setStatus(s.id)}>
                {s.label} {counts[s.id]}
              </Chip>
            ))}
          </div>

          {allTags.length > 0 && (
            <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" role="group" aria-label="Filter by tag">
              {allTags.map((t) => (
                <Chip key={t} active={activeTag === t} onClick={() => setTag(activeTag === t ? '' : t)}>
                  #{t}
                </Chip>
              ))}
            </div>
          )}
        </>
      )}

      {items.length === 0 ? (
        <div className="bg-bg-1 border border-bg-3 rounded-2xl p-6 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-bg-2 flex items-center justify-center text-accent">
            <Bookmark size={22} />
          </div>
          <h2 className="text-base font-semibold text-white">Nothing saved yet</h2>
          <p className="text-sm text-txt-secondary">
            See a dish you like in a reel? Copy its link or take a screenshot, then tap Add. Turn the good ones into
            recipes when you are ready to cook.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[48px] px-5 rounded-xl bg-accent text-sm font-bold text-white inline-flex items-center gap-1.5 active:bg-accent-dark"
          >
            <Plus size={18} />
            Save your first dish
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-bg-1 border border-bg-3 rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-txt-secondary">Nothing matches these filters.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="min-h-[44px] px-4 rounded-xl bg-bg-3 text-sm font-semibold text-white active:bg-bg-4"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          {filtered && (
            <p className="text-xs text-txt-secondary">
              Showing {visible.length} of {items.length}
            </p>
          )}
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visible.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                hasRecipe={!!item.recipeId && recipeIds.has(item.recipeId)}
                onStatus={(s) => updateInboxItem(item.id, { status: s })}
                onEdit={() => openEdit(item.id)}
                onDelete={() => setDeletingId(item.id)}
                onRecipe={() => handleRecipe(item)}
                onTag={(t) => setTag(t)}
              />
            ))}
          </ul>
        </>
      )}

      <div className="flex items-start gap-2 text-xs text-txt-secondary">
        <Info size={14} className="flex-shrink-0 mt-0.5 text-txt-muted" aria-hidden="true" />
        <p>
          On Android, once Grind is installed to your home screen, you can share a reel straight to Grind from the
          share menu. On iPhone, copy the link or take a screenshot and add it here. Grind saves the link only; it
          cannot pull the video or recipe from the page.
        </p>
      </div>

      <InboxItemSheet
        open={sheetOpen}
        onClose={closeSheet}
        item={editingItem}
        knownTags={allTags}
        isImageShared={(imageId) => imageUsedElsewhere(imageId, editingItem?.id)}
        onSave={handleSave}
      />

      <ConfirmDelete
        item={deletingItem}
        keepsImage={!!deletingItem && imageUsedElsewhere(deletingItem.imageId, deletingItem.id)}
        onCancel={() => setDeletingId(null)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

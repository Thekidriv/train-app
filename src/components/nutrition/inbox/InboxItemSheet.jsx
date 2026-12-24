import React, { useEffect, useRef, useState } from 'react'
import { X, ClipboardPaste, ImagePlus, Trash2, Loader2, Check, AlertCircle } from 'lucide-react'
import StoredImage from '../shared/StoredImage'
import { saveImage, deleteImage } from '../../../lib/nutrition/imageStore'
import { extractFirstUrl } from '../../../lib/nutrition/shareTarget'
import { STATUSES, parseTags, safeUrl, detectSource, domainOf } from './inboxUtils'

const inputCls =
  'w-full bg-bg-2 border border-bg-3 rounded-xl px-3 py-3 text-base text-white placeholder-txt-muted focus:outline-none focus:border-accent'
const labelCls = 'block text-xs font-semibold text-txt-secondary mb-1.5'

const canReadClipboardText = () =>
  typeof navigator !== 'undefined' && !!navigator.clipboard && typeof navigator.clipboard.readText === 'function'
const canReadClipboardItems = () =>
  typeof navigator !== 'undefined' && !!navigator.clipboard && typeof navigator.clipboard.read === 'function'

/**
 * Bottom sheet to add a new inbox item or edit an existing one.
 * Props:
 *   open, onClose
 *   item            existing InboxItem when editing, otherwise null
 *   knownTags       tags already used, offered as one-tap chips
 *   isImageShared(imageId) => boolean   true when something else still uses the image
 *   onSave(values, { keepOpen })        values: { url, title, note, tags, imageId, status }
 */
export default function InboxItemSheet({ open, onClose, item = null, knownTags = [], isImageShared, onSave }) {
  const editing = !!item
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [status, setStatus] = useState('saved')
  const [imageId, setImageId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [savedCount, setSavedCount] = useState(0)
  const fileRef = useRef(null)
  const urlRef = useRef(null)
  // Images saved to IndexedDB during this sheet session that are not yet
  // attached to a saved item. Cleaned up when the sheet closes.
  const pendingImages = useRef(new Set())

  const reset = (from) => {
    setUrl(from?.url || '')
    setTitle(from?.title || '')
    setNote(from?.note || '')
    setTagsText((from?.tags || []).join(', '))
    setStatus(from?.status || 'saved')
    setImageId(from?.imageId || '')
    setError('')
    setBusy(false)
  }

  useEffect(() => {
    if (open) {
      reset(item)
      setSavedCount(0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id])

  const discardPending = () => {
    for (const id of pendingImages.current) deleteImage(id)
    pendingImages.current.clear()
  }

  // Unmounted while open (e.g. tab switch): do not leave orphan images behind.
  useEffect(() => discardPending, [])

  const close = () => {
    discardPending()
    onClose?.()
  }

  const attach = async (fileOrBlob) => {
    if (!fileOrBlob || busy) return
    setBusy(true)
    setError('')
    try {
      const id = await saveImage(fileOrBlob)
      // Replace a not-yet-saved image right away; a saved one is handled on save.
      if (imageId && pendingImages.current.has(imageId)) {
        pendingImages.current.delete(imageId)
        deleteImage(imageId)
      }
      pendingImages.current.add(id)
      setImageId(id)
    } catch (err) {
      setError(err?.message || 'Could not add that image.')
    } finally {
      setBusy(false)
    }
  }

  const removeImage = () => {
    if (imageId && pendingImages.current.has(imageId)) {
      pendingImages.current.delete(imageId)
      deleteImage(imageId)
    }
    setImageId('')
  }

  const applyPastedText = (text) => {
    const found = extractFirstUrl(text) || safeUrl(String(text || '').trim())
    if (!found) return false
    setUrl(found)
    return true
  }

  const pasteLink = async () => {
    setError('')
    try {
      const text = await navigator.clipboard.readText()
      if (!applyPastedText(text)) setError('No link found on the clipboard. Copy the link first, then tap Paste.')
    } catch {
      setError('Could not read the clipboard. Press and hold the link field and choose Paste.')
      urlRef.current?.focus()
    }
  }

  const pasteImageButton = async () => {
    setError('')
    try {
      const items = await navigator.clipboard.read()
      for (const ci of items) {
        const type = ci.types.find((t) => t.startsWith('image/'))
        if (type) {
          await attach(await ci.getType(type))
          return
        }
      }
      setError('No image on the clipboard. Copy a screenshot first.')
    } catch {
      setError('Could not read the clipboard. Use "Choose image" instead.')
    }
  }

  // Pasting anywhere in the sheet: an image becomes the screenshot.
  const onPaste = (e) => {
    const files = Array.from(e.clipboardData?.files || [])
    const img = files.find((f) => f.type.startsWith('image/'))
    if (img) {
      e.preventDefault()
      attach(img)
    }
  }

  const onUrlPaste = (e) => {
    if (Array.from(e.clipboardData?.files || []).some((f) => f.type.startsWith('image/'))) return
    const text = e.clipboardData?.getData('text') || ''
    // A caption with a link in it: keep just the link.
    const found = extractFirstUrl(text)
    if (found && found !== text.trim()) {
      e.preventDefault()
      setUrl(found)
    }
  }

  const cleanUrl = url.trim() ? safeUrl(url) : ''
  const urlInvalid = !!url.trim() && !cleanUrl
  const hasContent = !!(cleanUrl || title.trim() || note.trim() || imageId)
  const canSave = hasContent && !urlInvalid && !busy
  const source = detectSource(cleanUrl)

  const submit = (keepOpen) => {
    if (!canSave) return
    const values = {
      url: cleanUrl,
      title: title.trim(),
      note: note.trim(),
      tags: parseTags(tagsText),
      imageId: imageId || '',
      status,
    }
    // The image now belongs to a saved item.
    if (imageId) pendingImages.current.delete(imageId)
    // Editing and the picture changed: drop the old one unless a recipe uses it.
    if (editing && item.imageId && item.imageId !== values.imageId && !isImageShared?.(item.imageId)) {
      deleteImage(item.imageId)
    }
    onSave?.(values, { keepOpen })
    if (keepOpen) {
      discardPending()
      reset(null)
      setSavedCount((n) => n + 1)
      urlRef.current?.focus()
    } else {
      discardPending()
    }
  }

  if (!open) return null

  const currentTags = parseTags(tagsText)
  const suggestions = knownTags.filter((t) => !currentTags.includes(t)).slice(0, 12)

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center"
      onClick={close}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit saved item' : 'Save a dish'}
        className="bg-bg-1 w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col pb-safe"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onClick={(e) => e.stopPropagation()}
        onPaste={onPaste}
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-bg-3 flex-shrink-0">
          <h2 className="text-base font-bold text-white">{editing ? 'Edit saved item' : 'Save a dish'}</h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-txt-secondary active:bg-bg-2"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-4 space-y-4">
          {savedCount > 0 && !editing && (
            <div className="flex items-center gap-2 text-sm text-success" role="status">
              <Check size={16} />
              {savedCount === 1 ? 'Saved. Add another, or close.' : `${savedCount} saved. Add another, or close.`}
            </div>
          )}

          <div>
            <label className={labelCls} htmlFor="inbox-url">Link</label>
            <div className="flex gap-2">
              <input
                id="inbox-url"
                ref={urlRef}
                type="url"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="https://www.instagram.com/reel/…"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onPaste={onUrlPaste}
                className={`${inputCls} flex-1 min-w-0`}
              />
              {canReadClipboardText() && (
                <button
                  type="button"
                  onClick={pasteLink}
                  className="flex-shrink-0 min-h-[44px] px-3 rounded-xl bg-bg-3 text-sm font-semibold text-white flex items-center gap-1.5 active:bg-bg-4"
                >
                  <ClipboardPaste size={16} />
                  Paste
                </button>
              )}
            </div>
            {urlInvalid && <p className="mt-1.5 text-xs text-danger">That does not look like a web link.</p>}
            {!urlInvalid && cleanUrl && (
              <p className="mt-1.5 text-xs text-txt-secondary">
                {source ? `${source.label} link` : domainOf(cleanUrl)}
              </p>
            )}
          </div>

          <div>
            <label className={labelCls} htmlFor="inbox-title">Title</label>
            <input
              id="inbox-title"
              type="text"
              placeholder="What is the dish?"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <span className={labelCls}>Screenshot</span>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) attach(f)
              }}
            />
            {imageId ? (
              <div className="flex items-start gap-3">
                <StoredImage imageId={imageId} alt="Attached screenshot" className="w-28 h-28 rounded-xl flex-shrink-0" />
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy}
                    className="min-h-[44px] px-3 rounded-xl bg-bg-3 text-sm font-semibold text-white flex items-center gap-1.5 active:bg-bg-4 disabled:opacity-50"
                  >
                    <ImagePlus size={16} />
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={removeImage}
                    disabled={busy}
                    className="min-h-[44px] px-3 rounded-xl bg-bg-2 text-sm font-semibold text-danger flex items-center gap-1.5 active:bg-bg-3 disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  className="flex-1 min-h-[52px] rounded-xl border border-dashed border-bg-5 bg-bg-2 text-sm font-semibold text-txt-secondary flex items-center justify-center gap-2 active:bg-bg-3 disabled:opacity-50"
                >
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
                  {busy ? 'Adding…' : 'Choose image'}
                </button>
                {canReadClipboardItems() && (
                  <button
                    type="button"
                    onClick={pasteImageButton}
                    disabled={busy}
                    className="flex-shrink-0 min-h-[52px] px-3 rounded-xl bg-bg-3 text-sm font-semibold text-white flex items-center gap-1.5 active:bg-bg-4 disabled:opacity-50"
                  >
                    <ClipboardPaste size={16} />
                    Paste image
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <label className={labelCls} htmlFor="inbox-note">Note</label>
            <textarea
              id="inbox-note"
              rows={3}
              placeholder="Ingredients you spotted, why you liked it…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={`${inputCls} resize-none`}
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="inbox-tags">Tags</label>
            <input
              id="inbox-tags"
              type="text"
              autoCapitalize="none"
              placeholder="chicken, high protein, quick"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className={inputCls}
            />
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {suggestions.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTagsText([...currentTags, t].join(', '))}
                    className="min-h-[36px] px-3 rounded-full bg-bg-2 border border-bg-3 text-xs font-semibold text-txt-secondary active:bg-bg-3"
                  >
                    + {t}
                  </button>
                ))}
              </div>
            )}
          </div>

          {editing && (
            <div>
              <span className={labelCls}>Status</span>
              <div className="flex gap-2">
                {STATUSES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={status === s.id}
                    onClick={() => setStatus(s.id)}
                    className={`flex-1 min-h-[44px] rounded-xl text-sm font-semibold ${
                      status === s.id ? 'bg-accent text-white' : 'bg-bg-2 text-txt-secondary border border-bg-3'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 text-sm text-danger" role="alert">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex gap-2 px-4 py-3 border-t border-bg-3 flex-shrink-0">
          {!editing && (
            <button
              type="button"
              onClick={() => submit(true)}
              disabled={!canSave}
              className="flex-1 min-h-[48px] rounded-xl bg-bg-3 text-sm font-semibold text-white active:bg-bg-4 disabled:opacity-40"
            >
              Save and add another
            </button>
          )}
          <button
            type="button"
            onClick={() => submit(false)}
            disabled={!canSave}
            className="flex-1 min-h-[48px] rounded-xl bg-accent text-sm font-bold text-white active:bg-accent-dark disabled:opacity-40"
          >
            {editing ? 'Save changes' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

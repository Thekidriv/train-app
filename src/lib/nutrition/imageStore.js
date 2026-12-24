// src/lib/nutrition/imageStore.js
// Screenshots and photos for the inbox and recipes. Images are too big for
// localStorage, so they live in IndexedDB (their own database, via
// idb-keyval) and the rest of the app only passes around an imageId string.
//
//   saveImage(fileOrBlob) => Promise<imageId>   downsized JPEG
//   getImageURL(imageId)  => Promise<string | null>   object URL, cached
//   deleteImage(imageId)  => Promise<void>

import { createStore, get, set, del } from 'idb-keyval'
import { nanoid } from '../../store/nanoid'

export const MAX_EDGE = 1280
export const JPEG_QUALITY = 0.8
export const MAX_INPUT_BYTES = 30 * 1024 * 1024 // 30 MB before downsizing

// ─── Pure helpers (unit-tested) ────────────────────────────────────

/**
 * Size that fits inside `maxEdge` on the long edge, keeping aspect ratio.
 * Never upscales. Returns whole pixels, at least 1 x 1.
 */
export function fitWithin(width, height, maxEdge = MAX_EDGE) {
  const w = Number(width)
  const h = Number(height)
  if (!(w > 0) || !(h > 0)) return { width: 0, height: 0, scale: 0 }
  const long = Math.max(w, h)
  const scale = long > maxEdge ? maxEdge / long : 1
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scale,
  }
}

/**
 * Human-readable reason a file cannot be saved, or '' when it looks fine.
 * Only checks what is known before decoding (type and size).
 */
export function imageProblem(file, maxBytes = MAX_INPUT_BYTES) {
  if (!file || typeof file !== 'object' || typeof file.size !== 'number') {
    return 'No image was selected.'
  }
  if (file.size === 0) return 'That file is empty.'
  // Some pasted blobs have no type; let the decoder decide for those.
  if (file.type && !String(file.type).toLowerCase().startsWith('image/')) {
    return 'That file is not an image. Pick a photo or a screenshot.'
  }
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024))
    return `That image is too large (over ${mb} MB). Try a screenshot instead.`
  }
  return ''
}

// ─── Storage ───────────────────────────────────────────────────────

let _store = null
function store() {
  if (typeof indexedDB === 'undefined') {
    throw new Error('Image storage is not available in this browser.')
  }
  if (!_store) _store = createStore('grind-nutrition-images', 'images')
  return _store
}

const urlCache = new Map() // imageId -> Promise<string | null>

const UNREADABLE = 'That image could not be read. Try a JPEG or PNG, or take a screenshot.'

async function decode(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      // Applies the EXIF rotation so phone photos are not saved sideways.
      return await createImageBitmap(blob, { imageOrientation: 'from-image' })
    } catch {
      try {
        return await createImageBitmap(blob)
      } catch {
        // fall through to <img>
      }
    }
  }
  // Fallback: <img> decoding (current browsers apply EXIF rotation here too).
  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(UNREADABLE))
    }
    img.src = url
  })
}

function toJpeg(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not process that image.'))),
      'image/jpeg',
      JPEG_QUALITY,
    )
  })
}

/** Downsize to MAX_EDGE on the long edge and re-encode as JPEG. */
async function downsize(blob) {
  let source
  try {
    source = await decode(blob)
  } catch {
    throw new Error(UNREADABLE)
  }
  try {
    const srcW = source.naturalWidth || source.width
    const srcH = source.naturalHeight || source.height
    const { width, height } = fitWithin(srcW, srcH)
    if (!width || !height) throw new Error(UNREADABLE)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not process that image.')
    // JPEG has no transparency: paint white first so PNGs do not go black.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(source, 0, 0, width, height)
    const out = await toJpeg(canvas)
    return { blob: out, width, height }
  } finally {
    if (typeof source.close === 'function') source.close()
  }
}

/** Save an image File or Blob. Resolves to its imageId; throws an Error with a readable message. */
export async function saveImage(fileOrBlob) {
  const problem = imageProblem(fileOrBlob)
  if (problem) throw new Error(problem)
  const { blob, width, height } = await downsize(fileOrBlob)
  const id = `img_${nanoid()}`
  try {
    await set(id, { blob, width, height, createdAt: Date.now() }, store())
  } catch (err) {
    if (err instanceof Error && /not available/.test(err.message)) throw err
    throw new Error('Could not save the image. Storage may be full or blocked (private browsing).')
  }
  return id
}

/** Object URL for a stored image, or null when it does not exist. One URL per id, reused. */
export function getImageURL(imageId) {
  if (!imageId) return Promise.resolve(null)
  const cached = urlCache.get(imageId)
  if (cached) return cached
  const p = (async () => {
    try {
      const rec = await get(imageId, store())
      const blob = rec instanceof Blob ? rec : rec?.blob
      if (!(blob instanceof Blob)) return null
      return URL.createObjectURL(blob)
    } catch {
      return null
    }
  })()
  urlCache.set(imageId, p)
  // Do not remember misses: the image may be saved or restored later.
  p.then((url) => {
    if (!url && urlCache.get(imageId) === p) urlCache.delete(imageId)
  })
  return p
}

/** Remove an image and release its object URL. Safe to call for unknown ids. */
export async function deleteImage(imageId) {
  if (!imageId) return
  const cached = urlCache.get(imageId)
  urlCache.delete(imageId)
  if (cached) {
    cached.then((url) => {
      if (url) URL.revokeObjectURL(url)
    })
  }
  try {
    await del(imageId, store())
  } catch {
    // nothing to remove, or storage unavailable
  }
}

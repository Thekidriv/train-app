// src/lib/nutrition/shareTarget.js
// Reads what another app shared into Grind through the installed PWA's share
// target (see public/manifest.webmanifest) and helpers for reading links.
//
// The manifest uses method GET with distinctive parameter names
// (share_title, share_text, share_url). Those names are the marker: a GET
// share target replaces the action URL's own query string, so a separate
// "?share=1" flag would not survive.

export const SHARE_PARAMS = { title: 'share_title', text: 'share_text', url: 'share_url' }

const URL_RE = /https?:\/\/[^\s<>"']+/i

/** First http(s) URL inside free text, without trailing punctuation. '' when none. */
export function extractFirstUrl(text) {
  const m = String(text || '').match(URL_RE)
  if (!m) return ''
  let url = m[0].replace(/[.,;:!?'"]+$/, '')
  // Drop a closing bracket only when it is unbalanced: "(see https://x.y/z)".
  while (/[)\]]$/.test(url)) {
    const close = url[url.length - 1]
    const open = close === ')' ? '(' : '['
    if (url.split(open).length > url.split(close).length - 1) break
    url = url.slice(0, -1)
  }
  return url
}

function isHttpUrl(value) {
  return /^https?:\/\/\S+$/i.test(String(value || '').trim())
}

/**
 * Pure parsing: query string (or URLSearchParams) -> { url, title, note },
 * or null when the URL carries no share. Instagram and most Android apps put
 * the link inside `text`, so it is pulled out of there when `url` is empty.
 */
export function parseSharedParams(search) {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''))
  const has = Object.values(SHARE_PARAMS).some((k) => params.has(k))
  if (!has) return null

  const title = (params.get(SHARE_PARAMS.title) || '').trim()
  const text = (params.get(SHARE_PARAMS.text) || '').trim()
  const rawUrl = (params.get(SHARE_PARAMS.url) || '').trim()

  let url = isHttpUrl(rawUrl) ? rawUrl : extractFirstUrl(rawUrl)
  let note = text
  if (!url) {
    url = extractFirstUrl(text)
    // The link now lives in `url`; keep only the words around it as the note.
    if (url) note = text.replace(url, ' ').replace(/\s+/g, ' ').trim()
  } else if (text === url) {
    note = ''
  }
  // A title that is just the link adds nothing.
  const cleanTitle = title === url ? '' : title

  if (!url && !cleanTitle && !note) return null
  return { url, title: cleanTitle, note }
}

/** Query string with the share parameters removed (keeps everything else). '' or '?a=b'. */
export function stripSharedParams(search) {
  const params = new URLSearchParams(String(search || ''))
  for (const k of Object.values(SHARE_PARAMS)) params.delete(k)
  const rest = params.toString()
  return rest ? `?${rest}` : ''
}

/**
 * Read a share from the current address, then remove it from the address bar
 * so a refresh does not add the same item again.
 * Returns { url, title, note } or null.
 */
export function consumeSharedPayload() {
  if (typeof window === 'undefined' || !window.location) return null
  const { search, pathname, hash } = window.location
  const params = new URLSearchParams(search)
  if (!Object.values(SHARE_PARAMS).some((k) => params.has(k))) return null
  const payload = parseSharedParams(params)
  try {
    window.history.replaceState(window.history.state, '', pathname + stripSharedParams(search) + hash)
  } catch {
    // Not allowed in this context; the item is still returned once.
  }
  return payload
}

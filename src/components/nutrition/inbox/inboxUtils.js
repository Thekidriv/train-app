// Pure helpers for the inbox (no React, no storage).

export const STATUSES = [
  { id: 'saved', label: 'Saved' },
  { id: 'want', label: 'Want to make' },
  { id: 'cooked', label: 'Cooked' },
]

export function statusLabel(id) {
  return (STATUSES.find((s) => s.id === id) || STATUSES[0]).label
}

/** Only http(s) links are ever opened. Adds https:// to bare domains. '' when unusable. */
export function safeUrl(value) {
  let v = String(value || '').trim()
  if (!v) return ''
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v) && /^[^\s/]+\.[^\s/]+/.test(v)) v = `https://${v}`
  try {
    const u = new URL(v)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''
  } catch {
    return ''
  }
}

/** Hostname without www., or '' */
export function domainOf(value) {
  const href = safeUrl(value)
  if (!href) return ''
  try {
    return new URL(href).hostname.replace(/^www\./i, '').toLowerCase()
  } catch {
    return ''
  }
}

const SOURCES = [
  { id: 'instagram', label: 'Instagram', hosts: ['instagram.com', 'instagr.am'] },
  { id: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'] },
  { id: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'] },
]

/** { id, label } for Instagram, TikTok and YouTube links, otherwise null. */
export function detectSource(value) {
  const host = domainOf(value)
  if (!host) return null
  const hit = SOURCES.find((s) => s.hosts.some((h) => host === h || host.endsWith(`.${h}`)))
  return hit ? { id: hit.id, label: hit.label } : null
}

/** "Pasta, high protein #quick" -> ['pasta', 'high protein', 'quick'] (lowercase, unique). */
export function parseTags(text) {
  const seen = new Set()
  const out = []
  for (const raw of String(text || '').split(/[,#\n]+/)) {
    const t = raw.trim().replace(/\s+/g, ' ').toLowerCase()
    if (t && !seen.has(t)) {
      seen.add(t)
      out.push(t)
    }
  }
  return out
}

/** What to show as the heading of an item. */
export function displayTitle(item) {
  const title = String(item?.title || '').trim()
  if (title) return title
  const note = String(item?.note || '').trim()
  if (note) return note.length > 60 ? `${note.slice(0, 60).trimEnd()}…` : note
  const source = detectSource(item?.url)
  if (source) return `${source.label} save`
  return domainOf(item?.url) || 'Untitled save'
}

/** Case-insensitive match against title, note, tags and link. */
export function matchesSearch(item, query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return true
  const hay = [item.title, item.note, item.url, ...(item.tags || [])].join(' ').toLowerCase()
  return q.split(/\s+/).every((word) => hay.includes(word))
}

// Service worker: makes the installed app open instantly and work with no
// signal. The app shell and exercise photos are served from cache; the
// training log itself is handled by the app (lib/outbox, lib/useSheetData).

const VERSION = 'grind-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => cache.addAll(['./', './manifest.json', './icon.svg']))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

// The app sends the photos its workouts use, so they're on the phone before
// the gym's dead zone rather than fetched on first view.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'precache') return
  event.waitUntil(
    caches.open(VERSION).then(async cache => {
      for (const url of event.data.urls) {
        if (await cache.match(url)) continue
        try {
          const res = await fetch(url)
          if (res.ok) await cache.put(url, res)
        } catch {
          return   // offline — try again next launch
        }
      }
    })
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return   // the sheet API is never cached here

  // Built assets are content-hashed and photos never change: cache first.
  const immutable = url.pathname.includes('/assets/') || url.pathname.includes('/exercises/')
  if (immutable) {
    event.respondWith(
      caches.match(request).then(hit => hit || fetch(request).then(res => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(VERSION).then(cache => cache.put(request, copy))
        }
        return res
      }))
    )
    return
  }

  // The page itself: fresh when online, cached when not.
  event.respondWith(
    fetch(request)
      .then(res => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(VERSION).then(cache => cache.put(request, copy))
        }
        return res
      })
      .catch(() => caches.match(request).then(hit => hit || caches.match('./')))
  )
})

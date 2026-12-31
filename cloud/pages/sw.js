'use strict'
// Terra Palette App-Shell Service Worker.
// Instant local startup on repeat visits with atomic build updates and weak-network resilience.
// Strictly bypasses /tp/* (account APIs & HD art proxy), query strings, non-GET and cross-origin requests.
const BUILD = '__TP_BUILD__'
const SHELL = 'tp-shell-' + BUILD
const ASSETS = 'tp-assets-v1'
const MEDIA = 'tp-media-v1'
const CORE_ASSETS = /*__TP_CORE__*/[]
const LAZY_ASSETS = /*__TP_LAZY__*/[]
const ALL_ASSETS = CORE_ASSETS.concat(LAZY_ASSETS)
const MAX_ASSETS = 24
const MAX_MEDIA = 400

async function trimCache(name, max, keepSet) {
  const cache = await caches.open(name)
  const keys = await cache.keys()
  if (keys.length <= max) return
  let excess = keys.length - max
  for (const req of keys) {
    if (excess <= 0) break
    const p = new URL(req.url).pathname
    if (keepSet && keepSet.has(p)) continue
    await cache.delete(req)
    excess--
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const [shell, assets] = await Promise.all([caches.open(SHELL), caches.open(ASSETS)])
    // Core hashed chunks reuse the browser's HTTP cache (0 extra transfer on first visit).
    await Promise.all([
      shell.add(new Request('/', { cache: 'reload' })),
      ...CORE_ASSETS.map(async path => {
        if (!(await assets.match(path))) await assets.add(path)
      })
    ])
    // Lazy feature chunks precache best-effort so packet drops on weak mobile links never abort SW install.
    await Promise.allSettled(LAZY_ASSETS.map(async path => {
      if (!(await assets.match(path))) await assets.add(path)
    }))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.map(name => (
      name.startsWith('tp-shell-') && name !== SHELL ? caches.delete(name) : null
    )))
    await trimCache(ASSETS, MAX_ASSETS, new Set(ALL_ASSETS))
    await trimCache(MEDIA, MAX_MEDIA)
    await self.clients.claim()
  })())
})

async function cacheFirst(req, cacheName, maxEntries) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res && res.ok && res.type === 'basic') {
    await cache.put(req, res.clone())
    if (maxEntries) trimCache(cacheName, maxEntries).catch(() => {})
  }
  return res
}

async function staleWhileRevalidate(req, cacheName, event) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(req)
  const refresh = fetch(req).then(async res => {
    if (res && res.ok && res.type === 'basic') await cache.put(req, res.clone())
    return res
  }).catch(() => null)
  if (hit) {
    event.waitUntil(refresh)
    return hit
  }
  const fresh = await refresh
  return fresh || Response.error()
}

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/tp/') || url.search) return

  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith((async () => {
      const shell = await caches.open(SHELL)
      const hit = await shell.match('/')
      if (hit) return hit
      try {
        const res = await fetch(req)
        if (res && res.ok && res.type === 'basic') await shell.put('/', res.clone())
        return res
      } catch {
        return hit || Response.error()
      }
    })())
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req, ASSETS, MAX_ASSETS))
    return
  }

  if (url.pathname.startsWith('/art/') || url.pathname.startsWith('/faces/')) {
    event.respondWith(cacheFirst(req, MEDIA, MAX_MEDIA))
    return
  }

  if (url.pathname.startsWith('/i18n/')) {
    event.respondWith(staleWhileRevalidate(req, MEDIA, event))
  }
})

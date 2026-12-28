// Pages serves a self-contained HTML file. Only cache the app shell, never user media or links.
const prefix = 'analog-desk-shell-'
const cacheName = prefix + '313ebcd28cc987b4'
const home = new URL('./', self.location.href).href
const assets = [
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
].map((path) => new URL(path, home).href)
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const store = await caches.open(cacheName)
      await store.addAll([home, ...assets].map((url) => new Request(url, { cache: 'reload' })))
      await self.skipWaiting()
    })()
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== cacheName)
      await Promise.all(old.map((key) => caches.delete(key)))
      await self.clients.claim()
    })()
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.origin + url.pathname
  const page = request.mode === 'navigate' && (path === home || path === home + 'index.html')
  if (!page && !assets.includes(path)) return
  event.respondWith(
    fetch(request).catch(async () => {
      const cached = await (await caches.open(cacheName)).match(page ? home : path)
      return cached || Response.error()
    })
  )
})

// Permite instalar la app y abrirla aunque no haya señal (muestra lo último
// que cargó). Siempre intenta primero la red, así nunca queda una versión vieja.
// No guarda nada de Supabase: los turnos siempre se piden en vivo.
const CACHE = 'horarios-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return
  e.respondWith(
    fetch(e.request)
      .then((resp) => {
        if (resp.ok) {
          const copia = resp.clone()
          caches.open(CACHE).then((c) => c.put(e.request, copia))
        }
        return resp
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/'))),
  )
})

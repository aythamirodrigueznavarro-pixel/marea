// Primero la red (para recibir cambios); sin conexión, la copia guardada.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const c = r.clone(); caches.open('marea').then(async k => { await k.delete(e.request, { ignoreSearch: true }); await k.put(e.request, c); }); }
    return r;
  }).catch(() => caches.match(e.request).then(x => x || caches.match(e.request, { ignoreSearch: true }))));
});

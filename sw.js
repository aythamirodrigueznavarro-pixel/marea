// Primero la red (para recibir cambios); sin conexión, la copia guardada.
// Al instalarse guarda la app entera, para que abra sin conexión desde la primera visita.
self.addEventListener('install', e => e.waitUntil(caches.open('marea').then(async k => {
  const pedir = u => new Request(u, { cache: 'no-cache' });
  const r = await fetch(pedir('./')); if (!r.ok) return;
  const html = await r.clone().text(); await k.put('./', r);
  await k.addAll([...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).concat('manifest.webmanifest', 'icon-180.png').map(pedir));
}).catch(() => {}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const c = r.clone(); caches.open('marea').then(async k => { await k.delete(e.request, { ignoreSearch: true }); await k.put(e.request, c); }); }
    return r;
  }).catch(() => caches.match(e.request).then(x => x || caches.match(e.request, { ignoreSearch: true }))));
});

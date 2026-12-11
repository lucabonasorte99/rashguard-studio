// Prima la rete, così gli aggiornamenti arrivano subito; senza internet usa la copia salvata.
const CACHE = 'rashguard-v27';
const SCRIPTS = ['model', 'view3d', 'sizes', 'brush', 'app', 'logo', 'copy', 'recolor', 'projects', 'verify', 'extra', 'export', 'install', 'layout'].map(n => n + '.js?v=27');
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...SCRIPTS];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
// elimina solo le vecchie copie di questa app
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('rashguard-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: e.request.mode === 'navigate' ? 'reload' : 'no-cache' }).then(r => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
      return r;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match(e.request, { ignoreSearch: true })))
  );
});

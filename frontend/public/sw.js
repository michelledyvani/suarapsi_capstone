// Service worker RT Digital.
// Strategi: app-shell cache-first untuk aset statis; network-first untuk API;
// JANGAN pernah cache /api (data harus selalu segar & ber-otorisasi).
const CACHE = 'rt-digital-v1';
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Jangan tangani API, SSE, atau lintas-origin.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api')) return;

  // Navigasi (SPA): coba jaringan, fallback ke index.html saat offline.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('/index.html')));
    return;
  }

  // Aset statis: cache-first, isi cache saat pertama kali diakses.
  event.respondWith(
    caches.match(req).then((hit) =>
      hit ||
      fetch(req).then((res) => {
        const copy = res.clone();
        if (res.ok) caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => hit),
    ),
  );
});

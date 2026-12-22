// Keeps the app opening with no connection, and serves games people chose to keep offline.
const SHELL = 'shell-v1', GAMES = 'games';
const FILES = ['/', '/css/site.css', '/js/app.js', '/js/lib.js', '/js/pages.js', '/js/play.js', '/js/studio.js', '/js/admin.js', '/js/kit.js', '/js/room.js', '/js/gameframe.js', '/fonts/gabarito.woff2', '/img/icon-192.png', '/img/mark.svg', '/manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== GAMES).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/(api|play-files|ws)/.test(u.pathname)) return;
  if (u.pathname.startsWith('/offline/')) {
    // Fresh copy when there is a connection, the saved one when there is not.
    e.respondWith(fetch(e.request).then(async (r) => {
      const c = await caches.open(GAMES);
      if (r.ok && await c.match(u.pathname)) await c.put(u.pathname, r.clone());
      return r;
    }).catch(async () => (await (await caches.open(GAMES)).match(u.pathname)) || Response.error()));
    return;
  }
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(async () => (await caches.match('/')) || Response.error())); return; }
  if (FILES.includes(u.pathname) || u.pathname.startsWith('/covers/')) {
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
  }
});

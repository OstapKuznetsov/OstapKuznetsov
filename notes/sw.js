// Zeszyt — offline cache: the app opens without internet.
// Serve from cache immediately, quietly fetch the fresh version for next time.
const CACHE = 'zeszyt-v17';
const FILES = ['./', './index.html', './css/app.css', './manifest.webmanifest',
  './js/icons.js', './js/db.js', './js/paper.js', './js/render.js', './js/beautify.js', './js/ui.js', './js/pdf.js',
  './js/sticker-art.js', './js/stickers.js', './js/widgets.js', './js/library.js', './js/editor.js', './js/main.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];
// cache: 'reload' skips the browser's HTTP cache so an update really downloads the new files
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});

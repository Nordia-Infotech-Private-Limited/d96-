/* Nordia D96 kiosk service worker.
   - Makes the kiosk installable as a full-screen app (Chrome on Android tablets).
   - Keeps a copy of the kiosk so it still opens if the expo Wi-Fi drops.
   Pages and scripts: network first (so updates show up), cached copy if offline.
   Fonts and images: cache first. Never touches POSTs, other sites or /api/. */
const CACHE = 'd96-kiosk-v1';
const SHELL = [
  './', './index.html', './manifest.webmanifest',
  './apple-touch-icon.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  './fonts/barlow-400.woff2', './fonts/barlow-500.woff2', './fonts/barlow-600.woff2', './fonts/barlow-700.woff2',
  './fonts/bsc-600.woff2', './fonts/bsc-700.woff2', './fonts/bsc-800.woff2',
  '../questions.js', '../config.js', '../foundry-floor.webp'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const store = (req, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
const cached = req => caches.match(req, { ignoreSearch: true });

// Network first, but fall back to the cached copy after 4 s on a slow connection.
function networkFirst(req) {
  return new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const timer = setTimeout(() => cached(req).then(finish), 4000);
    fetch(req).then(res => { clearTimeout(timer); finish(store(req, res)); })
      .catch(() => { clearTimeout(timer);
        cached(req).then(m => m || (req.mode === 'navigate' ? caches.match('./index.html') : null))
          .then(m => finish(m || Response.error())); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (/\.(woff2|png|webp)$/.test(url.pathname)) {
    e.respondWith(cached(req).then(m => m || fetch(req).then(res => store(req, res))));
    return;
  }
  e.respondWith(networkFirst(req));
});

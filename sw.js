// Offline play. VERSION is written by tools/release.js: run it before every upload,
// so that every device picks up the new files together.
const VERSION = '8787748a4f';
const CACHE = 'penguins-' + VERSION;
const FILES = [
  './',
  'css/art.css',
  'css/orchard-art.css',
  'css/style.css',
  'css/orchard.css',
  'js/engine.js',
  'js/orchard-engine.js',
  'js/art.js',
  'js/orchard-art.js',
  'js/audio.js',
  'js/orchard-app.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => /^([a-z]+-)?penguins-[0-9a-f]{10}$/.test(k) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true }).then((hit) => hit || fetch(req))
    )
  );
});

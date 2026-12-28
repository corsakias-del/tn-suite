/* =========================================================
   Service Worker — Offline-First App Shell Cache
   ========================================================= */

const CACHE_NAME = 'imerologio-ergou-v13';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './css/print.css',
  './js/storage.js',
  './js/default-catalog.js',
  './js/seed-projects.js',
  './js/xlsx-catalog.js',
  './js/pdf-portfolio.js',
  './js/state.js',
  './js/sync-bridge.js',
  './js/charts.js',
  './js/print.js',
  './js/modals.js',
  './js/guard-archive.js',
  './js/render-diary.js',
  './js/render-materials.js',
  './js/render-order.js',
  './js/render-sockets.js',
  './js/render-notes.js',
  './js/render-plans.js',
  './js/render-yde.js',
  './js/render-analysis.js',
  './js/render-microscope.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

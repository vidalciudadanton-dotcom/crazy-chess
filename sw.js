/**
 * sw.js
 * Crazy Chess Progressive Web App Service Worker
 * Strategy: Cache-First with background stale-while-revalidate update (100% offline-capable).
 */

const CACHE_NAME = 'crazy-chess-v2';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './main.js',
  './chessEngine.js',
  './pieces.js',
  './boardView.js',
  './botManager.js',
  './aiWorker.js',
  './soundEngine.js',
  './manifest.json',
  './icon.svg',
  './vendor/stockfish/stockfish-19-lite-single.js',
  './vendor/stockfish/stockfish-19-lite-single.wasm',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          PRECACHE_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => {
              // Ignore optional asset failures so installation still succeeds
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);

      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => null);

      // Cache-First: return cached immediately while updating in background
      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      const fresh = await networkFetch;
      if (fresh) return fresh;

      // Offline fallback for navigation requests
      if (request.mode === 'navigate') {
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }

      return new Response('Sin conexión', { status: 503, statusText: 'Offline' });
    })
  );
});

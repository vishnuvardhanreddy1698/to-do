/**
 * Service worker: makes the app installable and usable offline.
 *
 * Strategy is network-first for same-origin GETs, with the cache as fallback, so
 * a redeploy is picked up on the next load and an offline visitor still gets the
 * last working copy. Bump CACHE when the core asset list changes.
 */

const CACHE = 'to-do-v13';
const CORE = [
  './',
  './index.html',
  './css/styles.css?v=11',
  './js/app.js?v=11',
  './js/store.js',
  './js/dates.js',
  './js/firebase.js',
  './vendor/firebase.bundle.js',
  './js/auth.js',
  './js/config.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .catch((err) => console.warn('Pre-cache failed, app still works online.', err))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never touch the Firebase CDN

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((hit) => {
          if (hit) return hit;
          if (request.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        }),
      ),
  );
});

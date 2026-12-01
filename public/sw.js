const CACHE_NAME = 'sidama-rediet-shell-v1';
const APP_SHELL = ['/', '/manifest.json', '/icons/hotel-icon-192.png', '/icons/hotel-icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(cacheNames.filter((cacheName) => cacheName !== CACHE_NAME).map((cacheName) => caches.delete(cacheName))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin || request.mode !== 'navigate') return;

  event.respondWith(
    fetch(request).catch(async () => {
      const cachedPage = await caches.match(request);
      return cachedPage || caches.match('/');
    }),
  );
});

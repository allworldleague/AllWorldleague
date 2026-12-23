// All World League — Cache-Safe PWA Service Worker
// Always loads fresh HTML/JS/CSS from network so updates never cause a blank screen,
// while automatically purging older stale service worker caches.
const CACHE_NAME = 'awl-portal-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API endpoints, ZIP/HTML downloads, or Vite dev module streams
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/downloads/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.endsWith('.apk') ||
    url.pathname.endsWith('.zip')
  ) {
    return;
  }

  // Always prefer network so rebuilt bundles never mismatch cached index.html
  event.respondWith(
    fetch(request).catch(() => caches.match(request))
  );
});

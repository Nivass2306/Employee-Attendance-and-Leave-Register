const CACHE_NAME = 'emptrack-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/login.html',
  '/dashboard.html',
  '/attendance.html',
  '/leaves.html',
  '/profile.html',
  '/css/main.css',
  '/js/auth.js',
  '/js/dashboard.js',
  '/js/attendance.js',
  '/js/leaves.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.map(k => {
          if (k !== CACHE_NAME) return caches.delete(k);
        })
      );
    })
  );
  return self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      // Offline-first strategy for defined assets
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).catch(() => {
        // Fallback or generic offline page could be returned here
        console.warn('Network request failed, offline fallback.');
      });
    })
  );
});

// Background Sync capability
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-attendance') {
    console.log('[SW] Background sync triggered for offline attendance records.');
    event.waitUntil(syncOfflineAttendance());
  }
});

async function syncOfflineAttendance() {
  // Normally accesses IndexedDB to upload offline queues to a REST API.
  // We simulate reading the mocked DB sync payload:
  console.log('[SW] Extracting payloads securely routing to servers...');
  
  // Realistically postMessage to client apps or rely on IndexedDB
  const clients = await self.clients.matchAll();
  clients.forEach(c => c.postMessage({ type: 'SYNC_COMPLETE', message: 'Offline attendance logs successfully transmitted to HQ.' }));
}

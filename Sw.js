// ============================================================================
// BPARS AREA PALANGKARAYA - SERVICE WORKER (v60)
// Offline PWA Shell & Safe Network Routing
// ============================================================================

const CACHE_NAME = 'bpars-palangkaraya-shell-v60';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './logo-bpars.svg',
  './icon-192.png',
  './icon-512.png'
];

// 1. INSTALL: Simpan kerangka aplikasi secara aman
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Gunakan Promise.allSettled agar jika file ikon opsional belum ada,
      // proses instalasi Service Worker tetap berhasil.
      await Promise.allSettled(
        CORE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// 2. ACTIVATE: Hapus cache versi lama & ambil alih kontrol halaman segera
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((oldName) => caches.delete(oldName))
      );
    }).then(() => self.clients.claim())
  );
});

// 3. FETCH: Atur rute jaringan vs cache lokal
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Abaikan request non-GET (seperti POST kirim laporan / login PIN)
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Jangan pernah men-cache endpoint Google Apps Script atau Google Drive API
  // agar data live & IndexedDB offline queue tetap akurat
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.includes('drive.google.com') ||
    url.hostname.includes('googleapis.com')
  ) {
    return;
  }

  // Untuk navigasi halaman (index.html): Network-First dengan fallback ke Cache
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', resClone));
          }
          return networkRes;
        })
        .catch(() => {
          return caches.match('./index.html').then((cachedPage) => {
            return cachedPage || caches.match('./');
          });
        })
    );
    return;
  }

  // Untuk aset statis lokal (manifest.json, svg, png): Cache-First + update latar belakang
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cachedRes) => {
        const networkFetch = fetch(req)
          .then((networkRes) => {
            if (networkRes && networkRes.status === 200) {
              const resClone = networkRes.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
            }
            return networkRes;
          })
          .catch(() => null);

        return cachedRes || networkFetch;
      })
    );
  }
});

// Mendukung pesan skipWaiting dari halaman utama jika diperlukan
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/**
 * Service worker de Prueba Funcional.
 *
 * - Precachea el shell completo (HTML, CSS, módulos y iconos) para funcionar
 *   sin conexión desde la primera instalación.
 * - Navegación: red primero, con respaldo en caché (fallback a index.html).
 * - Recursos propios: caché primero con revalidación en segundo plano.
 *
 * Al publicar cambios importantes, sube CACHE_VERSION para renovar el shell
 * de forma atómica.
 */

const CACHE_VERSION = 'pf-v1.0.0';
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/app.css',
  './assets/icons/favicon.svg',
  './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './src/core/config.js',
  './src/core/errors.js',
  './src/core/format.js',
  './src/core/ids.js',
  './src/core/validators.js',
  './src/modules/catalogs/catalogs-service.js',
  './src/modules/catalogs/defaults.js',
  './src/modules/findings/findings-filters.js',
  './src/modules/findings/findings-metrics.js',
  './src/modules/findings/findings-service.js',
  './src/modules/findings/photos-service.js',
  './src/modules/findings/statuses.js',
  './src/modules/reportes/backup-format.js',
  './src/modules/reportes/backup-service.js',
  './src/modules/reportes/csv.js',
  './src/persistence/db.js',
  './src/persistence/idb-helpers.js',
  './src/persistence/repositories/catalogs-repository.js',
  './src/persistence/repositories/findings-repository.js',
  './src/persistence/repositories/meta-repository.js',
  './src/persistence/repositories/photos-repository.js',
  './src/ui/app.js',
  './src/ui/components.js',
  './src/ui/dom.js',
  './src/ui/form-fields.js',
  './src/ui/photo-processing.js',
  './src/ui/views/backup-view.js',
  './src/ui/views/catalogs-view.js',
  './src/ui/views/dashboard-view.js',
  './src/ui/views/finding-detail-view.js',
  './src/ui/views/finding-form-view.js',
  './src/ui/views/findings-view.js',
  './src/ui/views/help-view.js',
];

const scopeUrl = (path) => new URL(path, self.registration.scope).toString();

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE.map(scopeUrl)))
      .catch((error) => {
        console.error('[sw] No se pudo precachear el shell', error);
      }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name.startsWith('pf-') && name !== CACHE_VERSION).map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function navigationResponse(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(CACHE_VERSION);
      await cache.put(scopeUrl('./index.html'), response.clone());
      return response;
    }
  } catch {
    /* sin conexión: se usa la copia local */
  }
  const cached = await caches.match(scopeUrl('./index.html'), { ignoreSearch: true });
  return cached || caches.match(scopeUrl('./'), { ignoreSearch: true }) || Response.error();
}

async function assetResponse(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request, { ignoreSearch: false });
  if (cached) {
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') cache.put(request, response.clone());
      })
      .catch(() => {
        /* seguimos con la copia en caché */
      });
    return cached;
  }
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return cached || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.headers.has('range')) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationResponse(request));
    return;
  }

  event.respondWith(assetResponse(request));
});

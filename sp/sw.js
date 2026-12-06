const CACHE_NAME = 'asa-sp-shell-v1.1.10';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './ocr.css?v=1.1.0',
  './ocr.js?v=1.1.0',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './images/photo-capture-example.png',
  './images/status-crop-example.png',
  './images/color-id-crop-example.png',
  '../shared/style.css',
  '../shared/version.js?v=1.1.10',
  '../shared/colors.js',
  '../shared/colors_ext1.js',
  '../shared/colors_ext2.js',
  '../shared/colors_ui.js',
  '../shared/color_matrix.js',
  '../shared/traits.js',
  '../shared/traits_ui.js',
  '../shared/creature_names.js',
  '../shared/creature_breeding.js',
  '../shared/creature_stats_master.js',
  '../shared/breeding_plan.js',
  '../shared/maturity.js',
  '../shared/parser.js',
  '../shared/regions-master.js',
  '../shared/table.js',
  '../shared/app.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL.map(path => new URL(path, self.registration.scope))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('asa-sp-shell-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(new URL('./index.html', self.registration.scope)))
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(cached => cached || fetch(request))
  );
});

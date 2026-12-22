/* Service Worker: guarda todos los archivos en el teléfono para que la
 * calculadora funcione sin conexión. Si cambias algún archivo de la app,
 * sube el número de VERSION para que el teléfono descargue la versión nueva. */
const VERSION = 'calc-v3';
const FILES = [
  './', './index.html', './manifest.json',
  './css/style.css',
  './js/calc.js', './js/magic.js', './js/engine.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).catch(() => caches.match('./index.html')))
  );
});

// Keeps the app usable with no signal. Change VERSION whenever any app file changes.
const VERSION = 'workout-7';
const FILES = ['./', 'styles.css', 'theme.js', 'app.js', 'logic.js', 'store.js', 'github.js', 'gestures.js', 'config.js', 'exercises.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('workout-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(VERSION).then((c) => c.match(page ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});

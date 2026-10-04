// Public app shell only. Account data and pending changes live in account-scoped IndexedDB.
const CACHE = '__SHELL_VERSION__';
const PRECACHE = __PRECACHE__;
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map(path => new Request(path, {cache: 'reload'})))));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('negosyo-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api')
  )
    return;
  if (request.mode === 'navigate') {
    // Never cache navigation URLs containing verification/reset tokens.
    event.respondWith(
      fetch(request)
        .then(async (response) =>
          response.ok ? response : (await caches.match('/index.html')) || response,
        )
        .catch(() => caches.match('/index.html')),
    );
  } else if (PRECACHE.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then((cached) => cached || fetch(request)));
  }
});

const cachePrefix = 'bottled-seas-';
const cacheName = cachePrefix + '__VERSION__';
const paths = '__FILES__'.split(',');
const assets = new Set(paths.map(path => new URL(path, self.registration.scope).href));
const shell = new URL('index.html', self.registration.scope);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' }))),
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const root = new URL(self.registration.scope);
  const navigation = request.mode === 'navigate' && url.origin === root.origin
    && (url.pathname === root.pathname || url.pathname === shell.pathname);
  if (!navigation && !assets.has(url.href)) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    await cache.match(navigation ? shell.href : request) ?? fetch(request),
  ));
});

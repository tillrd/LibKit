// Keeps the app itself for offline use. Backups never pass through here.
var NAME = 'app-__VERSION__', FILES = __FILES__;
self.addEventListener('install', function (e) { e.waitUntil(caches.open(NAME).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n !== NAME; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/_vercel/') === 0) return;
  var page = e.request.mode === 'navigate';
  e.respondWith(caches.open(NAME).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (hit) {
      // Pages are refreshed from the network first so that updates arrive, files come from the cache.
      if (hit && !page) return hit;
      return fetch(e.request).then(function (r) { if (r.ok && r.type === 'basic') c.put(e.request, r.clone()); return r; }, function (x) { return hit || (page && c.match('/')) || Promise.reject(x); });
    });
  }));
});

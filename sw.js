/* Minimal service worker: installable PWA + app-shell cache. No user data is cached. */
const CACHE = 'body-shell-v1';
const SHELL = ['/body-tracker-web/', '/body-tracker-web/index.html', '/body-tracker-web/manifest.webmanifest', '/body-tracker-web/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never cache API/auth/storage traffic: data must always come from the network.
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/body-tracker-web/index.html').then((r) => r || Response.error()))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && (url.pathname.startsWith('/body-tracker-web/assets/') || url.pathname.startsWith('/body-tracker-web/icons/'))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});

/* Push notifications: Saturday reminder. */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = { title: 'جسمي', body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'جسمي';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || '',
      icon: '/body-tracker-web/icons/icon-192.png',
      badge: '/body-tracker-web/icons/icon-192.png',
      data: { url: payload.url || '/body-tracker-web/' },
      dir: payload.dir || 'rtl',
      lang: payload.lang || 'ar',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/body-tracker-web/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

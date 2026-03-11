// Service Worker for Familio PWA
const CACHE_NAME = 'familio-v1';

// Kun ekte statiske filer som IKKE endrer seg med auth-tilstand.
// NB: '/' er IKKE her – den er auth-avhengig og kan ikke precaches trygt.
const PRECACHE = ['/manifest.json', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Fjern alle caches fra tidligere versjoner
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // API-kall og Supabase: alltid rett til nett, aldri cache
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('supabase')
  ) {
    return;
  }

  // Next.js statiske chunks (/_next/static/): cache-first + lagre i cache.
  // Disse filene har hash i filnavnet og endrer seg aldri – trygt å cache permanent.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        if (response.ok) cache.put(event.request, response.clone());
        return response;
      })
    );
    return;
  }

  // Navigasjonsforespørsler (sideskift): alltid nett.
  // Vi cacher IKKE navigasjoner fordi de inneholder auth-avhengig innhold.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() =>
        new Response(
          `<!DOCTYPE html><html lang="no"><head><meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <title>Familio</title>
          <style>body{font-family:system-ui,sans-serif;background:#0d1117;color:#e6edf3;
          display:grid;place-items:center;min-height:100vh;margin:0}
          .box{text-align:center;padding:32px}h1{color:#52b375}
          a{color:#52b375;text-decoration:none;border:1px solid #52b375;
          padding:8px 20px;border-radius:8px;display:inline-block;margin-top:12px}
          </style></head>
          <body><div class="box"><h1>Familio</h1>
          <p>Du er offline. Sjekk internettforbindelsen og prøv igjen.</p>
          <a href="/">Prøv igjen</a></div></body></html>`,
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        )
      )
    );
    return;
  }

  // Bare cache GET-forespørsler — Cache API støtter ikke PUT for POST etc.
  if (event.request.method !== 'GET') return;

  // Andre statiske ressurser (bilder, fonter, svg osv.): cache-first + lagre
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(event.request);
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response.ok) cache.put(event.request, response.clone());
      return response;
    })
  );
});

// Push-varsler
self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title ?? 'Familio', {
      body: data.body ?? '',
      icon: '/icon.svg',
      badge: '/icon.svg',
      vibrate: [200, 100, 200],
      data: { url: data.url ?? '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'navigate' in client) {
          return client.navigate(url).then((c) => c && c.focus());
        }
      }
      return clients.openWindow(url);
    })
  );
});

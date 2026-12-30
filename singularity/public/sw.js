/* Offline: built files have their content in their name, so what is kept never goes stale; the page itself is asked for first. */
const KEEP = 'singularity-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('singularity-') && k !== KEEP).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || request.headers.has('range')) return;
  const keep = (r) => { if (r.ok && r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open(KEEP).then((c) => c.put(request, copy))); } return r; };
  if (url.pathname.includes('/assets/')) e.respondWith(caches.match(request).then((had) => had ?? fetch(request).then(keep)));
  else e.respondWith(fetch(request).then(keep).catch(() => caches.match(request, { ignoreSearch: true })));
});

/*
 * Offline: built files have their content in their name, so what is kept never goes stale; the page
 * itself is asked for first. When the page has changed, the files of the build before it are let go.
 */
const KEEP = 'singularity-1';
const built = (url) => new URL(url).pathname.includes('/assets/');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('singularity-') && k !== KEEP).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
/** The page names what it fetched before this was here to see it. */
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data)) return;
  e.waitUntil(caches.open(KEEP).then((c) => Promise.all(e.data.map(async (url) => { if (new URL(url).origin === location.origin && !(await c.match(url, { ignoreVary: true }))) await c.add(url).catch(() => {}); }))));
});
async function page(request) {
  const c = await caches.open(KEEP), key = request.url.split(/[?#]/)[0];
  try {
    const r = await fetch(request);
    if (r.ok && r.status === 200) {
      const had = await c.match(key, { ignoreVary: true }), text = await r.clone().text();
      if (had && (await had.text()) !== text) for (const k of await c.keys()) if (built(k.url)) await c.delete(k);
      await c.put(key, r.clone());
    }
    return r;
  } catch (error) { const had = await c.match(key, { ignoreVary: true }); if (had) return had; throw error; }
}
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin || request.headers.has('range')) return;
  if (request.mode === 'navigate') { e.respondWith(page(request)); return; }
  const keep = (r) => { if (r.ok && r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open(KEEP).then((c) => c.put(request, copy))); } return r; };
  if (built(request.url)) e.respondWith(caches.match(request, { ignoreVary: true }).then((had) => had ?? fetch(request).then(keep)));
  else e.respondWith(fetch(request).then(keep).catch(() => caches.match(request, { ignoreSearch: true, ignoreVary: true })));
});

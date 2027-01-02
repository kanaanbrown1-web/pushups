// Keeps the 20 MB tracker on the phone so mornings don't wait on the internet.
const KEEP = 'pushups-tracker-1', PAGE = 'pushups-page';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((all) => Promise.all(all.filter((k) => k.startsWith('pushups-') && k !== KEEP && k !== PAGE).map((k) => caches.delete(k))))
  .then(() => clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/version.json')) return;
  const vendor = url.pathname.includes('/vendor/');
  e.respondWith((async () => {
    const cache = await caches.open(vendor ? KEEP : PAGE), hit = await cache.match(e.request);
    if (vendor && hit) return hit;                 // the tracker never changes under the same name
    try {
      const res = await fetch(vendor ? e.request : new Request(url, { cache: 'no-cache' })); // the page itself: newest first, saved copy if offline
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) { if (hit) return hit; throw err; }
  })());
});

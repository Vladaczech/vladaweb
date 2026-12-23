/* Vánoční hra – offline režim (service worker, scope ./vanoce).
   • Stránka aplikace: nejdřív síť (max. 3,5 s, bez HTTP mezipaměti – Pages ji drží 10 min), jinak uložená kopie → online se změny projeví hned, offline se aplikace otevře.
   • Ikony, manifest a fonty: uložená kopie, jinak síť.
   Při změně seznamu souborů zvyš VERSION. */
const VERSION = 'vanoce-v1';
const SHELL = ['./vanoce.html', './vanoce-icons/vanoce-180.png', './vanoce-icons/vanoce-192.png', './vanoce-icons/vanoce.webmanifest'];
const CDN = [
  'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;1,9..144,400&family=Inter:wght@400;500;600;700&display=swap',
];
const STATIC_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(SHELL);
    await Promise.all(CDN.map(u => c.add(new Request(u, { mode: 'cors', credentials: 'omit' })).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('vanoce-') && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function networkFirst(req) {
  const c = await caches.open(VERSION);
  try {
    const res = await Promise.race([fetch(req, { cache: 'no-cache' }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500))]);
    if (res && res.ok) c.put('./vanoce.html', res.clone());
    return res;
  } catch {
    return (await c.match('./vanoce.html')) || Response.error();
  }
}
async function cacheFirst(req) {
  const c = await caches.open(VERSION);
  const hit = await c.match(req, { ignoreSearch: req.url.startsWith(self.location.origin) });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  const same = u.origin === self.location.origin;
  if (same && u.pathname.endsWith('/vanoce.html')) { e.respondWith(networkFirst(req)); return; }
  if (same && u.pathname.includes('/vanoce-icons/')) { e.respondWith(cacheFirst(req)); return; }
  if (STATIC_HOSTS.has(u.hostname)) e.respondWith(cacheFirst(req));
});

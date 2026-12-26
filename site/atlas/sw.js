// Keeps Atlas and its public data on the phone, so repeat visits open instantly and still work on a weak signal.
// The page itself is checked online first (so updates arrive); everything else is served from the phone
// and refreshed in the background for next time. Maps, fonts and other sites are never stored here.
const V = 'atlas-v1';
const SKIP = /\/(golden|review)\.json$/;           // admin-only checks: always live
const PAGE_WAIT = 3500;                             // on a weak signal, open the saved page after this long

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
  await self.clients.claim();
})()));

// Data files carry a daily date (?2026-12-26) so browsers fetch them fresh each day; keep one copy per file.
const keyOf = url => { const u = new URL(url); if (u.pathname.endsWith('.json')) u.search = ''; return u.href; };

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || SKIP.test(url.pathname)) return;
  if (req.mode === 'navigate') { e.respondWith(page(req)); return; }
  e.respondWith(saved(e, req));
});

async function page(req) {
  const c = await caches.open(V), key = new URL(req.url); key.hash = ''; key.search = '';
  const net = fetch(req).then(res => { if (res.ok) c.put(key.href, res.clone()); return res; });
  const timer = new Promise(r => setTimeout(r, PAGE_WAIT, null));
  try {
    const first = await Promise.race([net, timer]);
    if (first) return first;
    return (await c.match(key.href)) || await net;
  } catch (err) {
    return (await c.match(key.href)) || Response.error();
  }
}

async function saved(e, req) {
  const c = await caches.open(V), key = keyOf(req.url), hit = await c.match(key);
  const net = fetch(req).then(res => { if (res.ok && res.type === 'basic') c.put(key, res.clone()); return res; }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || Response.error();
}

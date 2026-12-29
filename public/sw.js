// Opens the app from the copy on this device, so a weak or stuck signal can never hold up a page.
// The whole app is saved as one version and swapped as one, so old pages never run new scripts.
// After changing any file in public/, run `npm run stamp`: it updates the two names below. Without that, phones keep the old version. A test checks it.
const VERSION = 'app-f036052463e9', STREETS = 'streets-031c0b110876', DATA = 'data-1';
const SHELL = ['/', '/bus.html', '/mrt.html', '/style.css', '/shell.js', '/stations.js', '/stops.js', '/page.js', '/stats.js', '/bus.js', '/mrt.js', '/mrt.svg', '/manifest.webmanifest', '/icons/plan.js', '/icons/words.js', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];
// Downloaded when first needed, then kept until one of them changes.
const BIG = ['/streets-main.json', '/streets-small.json', '/icons/places.json', '/icons/streets.json', '/icons/exits.json'];
const WAIT = 8000;

const late = () => new Promise((_, no) => setTimeout(no, WAIT, new Error('late')));
const ask = req => Promise.race([fetch(req), late()]);

// Vercel's bot check can't run on these downloads, so a firewall rule lets the app's files through, and its pages only with ?save=1 (see README).
// Pages opened normally are still checked, because that is what lets searches through.
const isPage = p => p === '/' || p.endsWith('.html');

// Saves every file, but only if together they are exactly this version. Anything else, such as an error page or a half-finished release, is refused and the old version stays.
async function save() {
  const got = await Promise.all(SHELL.map(p => fetch(isPage(p) ? p + '?save=1' : p, { cache: 'reload', signal: AbortSignal.timeout(60000) }))), bodies = await Promise.all(got.map(r => r.clone().arrayBuffer()));
  if (got.some(r => !r.ok || r.redirected)) throw new Error('not saved');
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await new Blob(bodies).arrayBuffer()));
  if ('app-' + [...sum.slice(0, 6)].map(b => b.toString(16).padStart(2, '0')).join('') !== VERSION) throw new Error('mixed versions');
  const c = await caches.open(VERSION);
  await Promise.all(SHELL.map((p, i) => c.put(p, new Response(bodies[i], { headers: got[i].headers }))));
}
let saving = null;
const saveAgain = () => (saving ??= save().catch(() => {}).finally(() => { saving = null; }));

self.addEventListener('install', e => e.waitUntil(save()));
// A page asks for the swap once its own scripts have run (public/shell.js).
self.addEventListener('message', e => { if (e.data === 'swap') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![VERSION, STREETS, DATA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const saved = async (cache, key) => (await caches.open(cache)).match(key);
const offline = () => new Response('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Da Map</title><body style="font:18px/1.5 system-ui,sans-serif;margin:3rem 1.5rem"><h1>No connection</h1><p>Da Map couldn’t open this page. Check your connection.</p><p><a href="">Try again</a></p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

async function shell(e, path) {
  const hit = await saved(VERSION, path);
  if (hit) return hit;
  // The device cleared its saved copy. Use the internet now and save it again.
  e.waitUntil(saveAgain());
  return ask(e.request).catch(() => (e.request.mode === 'navigate' ? offline() : Response.error()));
}
// ?check=1 is the one page load that must reach the site, so that Vercel's bot check can run (public/shell.js). Its page is passed on untouched.
async function check(e, url) {
  const clean = new URL(url); clean.searchParams.delete('check');
  try { const res = await ask(e.request); if (res.headers.get('x-vercel-mitigated')) return res; } catch {}
  return Response.redirect(clean.href, 302);
}
async function streets(e, path) {
  const hit = await saved(STREETS, path);
  if (hit) return hit;
  const res = await fetch(e.request);
  if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(STREETS).then(c => c.put(path, copy))); }
  return res;
}
// The lists of bus stops and bus routes open from the saved copy and are refreshed for next time. Bus times are never saved.
const LISTS = { '/api/stops': d => Array.isArray(d.stops), '/api/bus-routes': d => Boolean(d.routes) };
async function list(e, path) {
  const hit = await saved(DATA, path);
  const fresh = fetch(e.request).then(async res => {
    if (res.ok && LISTS[path](await res.clone().json())) await (await caches.open(DATA)).put(path, res.clone());
    return res;
  });
  if (!hit) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return hit;
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), path = url.pathname === '/index.html' ? '/' : url.pathname;
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate' && url.searchParams.has('check')) return e.respondWith(check(e, url));
  if (SHELL.includes(path)) return e.respondWith(shell(e, path));
  if (BIG.includes(path)) return e.respondWith(streets(e, path));
  if (Object.hasOwn(LISTS, path)) e.respondWith(list(e, path));
});

// The stop alert. The push has no words in it: the app left them here when it booked. A phone needs a banner for every push.
self.addEventListener('push', e => e.waitUntil((async () => {
  const words = await (await saved(DATA, '/__remind'))?.json().catch(() => null);
  await self.registration.showNotification(words?.title ?? 'Da Map', { body: words?.body ?? 'Check your stop.', tag: 'stop', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' });
})()));

// Tapping an alert brings the app forward, or opens it.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(open => (open[0] ? open[0].focus() : self.clients.openWindow('/'))));
});

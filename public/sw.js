// Keeps the app and street map usable offline. Routes and weather are never cached, so old times are never shown as new.
// Change VERSION when icons, street files or the MRT map change; pages, scripts and styles update by themselves.
const VERSION = 'v9';
const PAGES = ['/bus.html', '/mrt.html'];
const SHELL = ['/', ...PAGES, '/style.css', '/trip.js', '/peak.js', '/stations.js', '/stops.js', '/page.js', '/stats.js', '/bus.js', '/mrt.js', '/mrt.svg', '/live.js', '/walk.js', '/sun.js', '/sky.js', '/map.js', '/app.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png', '/streets-main.json', '/streets-small.json'];
const FIXED = /^\/(icons\/|streets-|mrt\.svg)/;

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/_vercel/') || (url.pathname.startsWith('/api/') && url.pathname !== '/api/stops')) return;
  // The list of bus stops is kept too, so stops can be found offline. Their times never are.
  const key = e.request.mode !== 'navigate' || FIXED.test(url.pathname) ? e.request : PAGES.includes(url.pathname) ? url.pathname : '/';
  const fresh = async () => {
    const res = await fetch(e.request);
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(VERSION).then(c => c.put(key, copy))); }
    return res;
  };
  e.respondWith(FIXED.test(url.pathname)
    ? caches.match(key).then(hit => hit || fresh())
    : fresh().catch(async () => (await caches.match(key)) || Response.error()));
});

// Tapping an alert brings the app forward, or opens it.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(open => (open[0] ? open[0].focus() : self.clients.openWindow('/'))));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stamped, shellOf, plan } from '../scripts/stamp.mjs';
const read = f => readFileSync(new URL('../public/' + f, import.meta.url)), sw = String(read('sw.js')), HOST = 'https://x.app';

// Runs public/sw.js against a pretend phone: `net` answers its requests, `stores` is what it has saved.
function phone(net, code = sw) {
  const stores = new Map(), on = {}, key = r => (typeof r === 'string' ? r : new URL(r.url).pathname);
  const caches = {
    open: async n => { if (!stores.has(n)) stores.set(n, new Map()); const m = stores.get(n); return { match: async k => m.get(key(k))?.clone(), put: async (k, r) => void m.set(key(k), r) }; },
    keys: async () => [...stores.keys()], delete: async n => stores.delete(n),
  };
  const shown = [], self = { addEventListener: (t, f) => { on[t] = f; }, skipWaiting() {}, clients: { claim() {} }, registration: { showNotification: async (title, o) => void shown.push([title, o.body]) } };
  const quick = (f, ms, ...a) => setTimeout(f, Math.min(ms, 20), ...a);
  const Res = class extends Response { static redirect(u, s) { return new Response(null, { status: s, headers: { Location: u } }); } };
  new Function('self', 'caches', 'fetch', 'location', 'setTimeout', 'Response', code)(self, caches, async (r, o) => net(typeof r === 'string' ? r.replace('?save=1', '') : key(r), o, r), { origin: HOST }, quick, Res);
  const run = async (type, extra = {}) => { const jobs = []; let reply; on[type]({ waitUntil: p => jobs.push(p), respondWith: p => { reply = p; }, ...extra }); const res = await reply; await Promise.all(jobs); return res; };
  const get = (path, mode = 'navigate') => run('fetch', { request: { url: HOST + path, method: 'GET', mode } });
  return { stores, run, get, shown };
}
const file = p => new Response(read(p === '/' ? 'index.html' : p.slice(1)));
const never = () => new Promise(() => {}), blocked = () => new Response('checkpoint', { status: 429, headers: { 'x-vercel-mitigated': 'challenge' } });
async function installed(net) { let now = file; const p = phone((path, o) => now(path, o)); await p.run('install'); now = net; return p; }

test('the version names match the files (if this fails, run: npm run stamp)', () => assert.equal(sw, stamped(sw)));
test('the joined Plan script matches the separate files (if this fails, run: npm run stamp)', () => assert.equal(String(read('icons/plan.js')), plan()));
test('every local file the pages load is saved with the app', () => {
  for (const f of ['index.html', 'bus.html', 'mrt.html']) for (const [, p] of String(read(f)).matchAll(/<(?:script[^>]*src|link rel="stylesheet" href)="(\/(?!_vercel)[^"]+)"/g)) assert.ok(shellOf(sw).includes(p), `${f} loads ${p}`);
});
test('no page waits for the font server, and the shared loader comes first', () => {
  for (const f of ['index.html', 'bus.html', 'mrt.html']) { const h = String(read(f)); assert.ok(!/rel="stylesheet" href="https/.test(h), f); assert.match(h.match(/<script[^>]*>/)[0], /\/shell\.js/, f); }
});
for (const [name, net] of [['hangs', never], ['fails', () => { throw new TypeError('offline'); }], ['answers with an error page', blocked]])
  test(`Bus, MRT and Plan open from the phone when the network ${name}`, async () => {
    const p = await installed(net);
    assert.match(await (await p.get('/bus.html?stop=53239')).text(), /Da Bus stops/); assert.match(await (await p.get('/mrt.html')).text(), /Da MRT map/);
    assert.match(await (await p.get('/')).text(), /Da Map/); assert.equal((await p.get('/mrt.svg', 'cors')).status, 200);
  });
test('an error page or a half-finished release is never saved as the app', async () => {
  for (const net of [blocked, p => (p === '/bus.js' ? new Response('old code') : file(p))]) { const p = phone(net); await assert.rejects(p.run('install')); assert.equal(p.stores.size, 0); }
});
test('an update gets through the firewall rule in the README, and pages are only let through with ?save=1', async () => {
  const rule = String(readFileSync(new URL('../README.md', import.meta.url))).match(/<!-- update files -->\n```\n([\s\S]*?)\n```/)[1].split('\n');
  assert.ok(!rule.some(x => x === '/' || x.endsWith('.html') || x.startsWith('/api')));
  const open = r => { const [path, q] = r.split('?'); return path.startsWith('/icons/') || path === '/manifest.webmanifest' || rule.includes(path) || (q === 'save=1' && ['/', '/bus.html', '/mrt.html'].includes(path)); };
  assert.ok(open('/sw.js')); const p = phone((path, o, r) => (open(r) ? file(path) : blocked())); await p.run('install');
  assert.match(await (await p.get('/')).text(), /Da Map/); assert.match(await (await p.get('/bus.html')).text(), /Da Bus stops/);
});
test('the bot check page is passed on, and anything else goes back to the saved page', async () => {
  const asked = await (await installed(blocked)).get('/bus.html?stop=53239&check=1'); assert.equal(asked.status, 429); assert.equal(await asked.text(), 'checkpoint');
  for (const net of [file, never]) assert.equal((await (await installed(net)).get('/bus.html?stop=53239&check=1')).headers.get('Location'), HOST + '/bus.html?stop=53239');
});
test('bus times and other live answers are left to the internet', async () => { const p = await installed(never); for (const a of ['/api/stop', '/api/nea', '/_vercel/insights/script.js']) assert.equal(await p.get(a, 'cors'), undefined); });
test('the stop list opens from the saved copy, and a bad answer never replaces it', async () => {
  let net = () => Response.json({ stops: [['1']] }); const p = await installed(() => net());
  await p.get('/api/stops', 'cors'); net = blocked; await p.get('/api/stops', 'cors').catch(() => {});
  assert.deepEqual(await (await p.get('/api/stops', 'cors').catch(() => null))?.json(), { stops: [['1']] });
});
test('the bus routes open from the saved copy, and a bad answer never replaces it', async () => {
  let net = () => Response.json({ routes: { 961: [['1']] } }); const p = await installed(() => net());
  await p.get('/api/bus-routes', 'cors'); net = () => Response.json({ error: 'lta_down' }, { status: 502 }); await p.get('/api/bus-routes', 'cors');
  assert.deepEqual(await (await p.get('/api/bus-routes', 'cors')).json(), { routes: { 961: [['1']] } });
});
test('street data is not downloaded with the app, only when a map needs it', async () => {
  const seen = []; const p = phone(x => { seen.push(x); return file(x); }); await p.run('install'); assert.ok(!seen.some(x => x.includes('streets')));
  await p.get('/streets-main.json', 'cors'); await p.get('/streets-main.json', 'cors'); assert.equal(seen.filter(x => x.includes('streets')).length, 1);
});
test('the place and street lists are downloaded once, then open from the saved copy', async () => {
  const seen = []; const p = phone(x => { seen.push(x); return file(x); }); await p.run('install'); assert.ok(!seen.some(x => /places|streets/.test(x)));
  for (const f of ['/icons/places.json', '/icons/streets.json']) { await p.get(f, 'cors'); assert.ok((await (await p.get(f, 'cors')).text()).length > 1e5); assert.equal(seen.filter(x => x === f).length, 1); }
});
test('a cleared phone with no signal says so and offers to try again', async () => { const r = await phone((path, o) => { if (o?.signal) throw new Error('late'); return never(); }).get('/mrt.html'); assert.equal(r.status, 503); assert.match(await r.text(), /Try again/); });
test('a stop alert shows the words the app left, and always shows something', async () => {
  const p = phone(never);
  await p.run('push');
  p.stores.get('data-1').set('/__remind', Response.json({ title: 'Almost at Bugis', body: 'Check your stop.' }));
  await p.run('push');
  assert.deepEqual(p.shown, [['Da Map', 'Check your stop.'], ['Almost at Bugis', 'Check your stop.']]);
});

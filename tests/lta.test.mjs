import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../api/live.js';
import { GET as busRoutes } from '../api/bus-routes.js';
import { busyWindows, findStop, forget, stationCode } from '../lib/lta.js';
import { STATIONS } from '../lib/stations.js';

const MIN = 60_000, iso = t => new Date(t).toISOString();
let calls, over;
const stop = (code, name, lat, lng) => ({ BusStopCode: code, Description: name, Latitude: lat, Longitude: lng });
const arrive = (m, extra = {}) => ({ DestinationCode: '10009', EstimatedArrival: m === null ? '' : iso(Date.now() + m * MIN), Monitored: 1, Load: 'SEA', ...extra });
const slotNow = () => Math.floor(Date.now() / (30 * MIN)) * 30 * MIN;
function answer(path) {
  if (path.startsWith('BusStops')) return { value: path.endsWith('=0') ? [stop('75009', 'Tampines Int', 1.3540, 103.9430), stop('76141', 'Opp Tampines Stn/Int', 1.3545, 103.9432)] : [] };
  if (path.startsWith('v3/BusArrival')) return { Services: [{ ServiceNo: '53', NextBus: arrive(4), NextBus2: arrive(12, { Load: 'LSD', Monitored: 0 }), NextBus3: arrive(null, { Load: '' }) }] };
  if (path.startsWith('PCDRealTime')) return { value: [{ Station: 'EW12', StartTime: iso(Date.now() - 5 * MIN), EndTime: iso(Date.now() + 5 * MIN), CrowdLevel: 'm' }] };
  return { value: [{ Date: iso(slotNow()), Stations: [{ Station: 'EW12', Interval: [0, 1, 2, 3].map(i => ({ Start: iso(slotNow() + i * 30 * MIN), CrowdLevel: ['l', 'h', 'h', 'NA'][i] })) }] }] };
}
globalThis.fetch = async (url, o) => {
  assert.ok(String(url).startsWith('https://datamall2.mytransport.sg/ltaodataservice/'));
  assert.equal(o.headers.AccountKey, 'test-lta');
  const path = String(url).split('ltaodataservice/')[1]; calls.push(path);
  const r = over?.(path); if (r instanceof Error) throw r;
  return r ?? Response.json(answer(path));
};
const call = (rides, headers = {}) => POST(new Request('http://x/api/live', { method: 'POST', body: JSON.stringify({ rides }), headers }));
const busRide = { kind: 'bus', line: '53', name: 'Opp Tampines Stn/Int', lat: 1.3543, lng: 103.9431, headsign: 'Bishan Int' };
const trainRide = (m = 5) => ({ kind: 'train', line: 'EW', name: 'Bugis', at: Date.now() + m * MIN });
beforeEach(() => { calls = []; over = null; forget(); process.env.LTA_ACCOUNT_KEY = 'test-lta'; delete process.env.APP_PASSCODE; console.error = () => {}; });

test('finds the stop by name and returns its next buses', async () => {
  const { rides: [b] } = await (await call([busRide])).json();
  assert.equal(b.stop, '76141');
  assert.deepEqual(b.next.map(n => [n.load, n.tracked]), [['SEA', true], ['LSD', false]]);
  assert.deepEqual(b.next.map(n => n.deck), [null, null]);
  assert.ok(calls.includes('v3/BusArrival?BusStopCode=76141&ServiceNo=53'));
});
test('the stop list is fetched once and reused, but not after a failure', async () => {
  over = p => (p === 'BusStops?$skip=0' ? new Response('', { status: 500 }) : undefined);
  assert.equal((await call([busRide])).status, 502);
  over = null;
  assert.equal((await call([busRide])).status, 200);
  const n = calls.filter(c => c.startsWith('BusStops')).length;
  await call([busRide]);
  assert.equal(calls.filter(c => c.startsWith('BusStops')).length, n);
});
test('a brief LTA error is retried, and every page of stops is read in turn', async () => {
  let fails = 1, open = 0, most = 0;
  const pages = [Array.from({ length: 500 }, (_, i) => stop('1' + i, 'Far ' + i, 1.2, 103.7)), [stop('76141', 'Opp Tampines Stn/Int', 1.3545, 103.9432)]];
  over = p => {
    if (!p.startsWith('BusStops')) return undefined;
    if (fails-- > 0) return new Response('slow down', { status: 500 });
    most = Math.max(most, ++open); queueMicrotask(() => { open--; });
    return Response.json({ value: pages[Number(p.split('=')[1]) / 500] });
  };
  const [b] = (await (await call([busRide])).json()).rides;
  assert.equal(b.stop, '76141'); assert.equal(most, 1);
});
test('a matching name beats a nearer stop, and a far stop is never guessed', () => {
  const s = [{ code: 'a', name: 'Blk 1', at: [1.35, 103.94] }, { code: 'b', name: 'Opp Blk 1', at: [1.3503, 103.94] }];
  assert.equal(findStop(s, 'Opp Blk 1', [1.35, 103.94]).code, 'b');
  assert.equal(findStop(s, 'Other', [1.35, 103.94]).code, 'a');
  assert.equal(findStop(s, 'Other', [1.3520, 103.94]), null);
});
test('a stop with both directions uses the one going your way', async () => {
  const two = [{ ServiceNo: '53', NextBus: arrive(2, { DestinationCode: '75009' }) }, { ServiceNo: '53', NextBus: arrive(9, { DestinationCode: '76141' }) }];
  over = p => (p.startsWith('v3/') ? Response.json({ Services: two }) : undefined);
  let [b] = (await (await call([{ ...busRide, headsign: 'Tampines Int' }])).json()).rides;
  assert.equal(b.next.length, 1); assert.equal(b.mixed, false);
  [b] = (await (await call([{ ...busRide, headsign: 'Elsewhere' }])).json()).rides;
  assert.equal(b.next.length, 2); assert.equal(b.mixed, true);
});
test('station codes follow the line', () => {
  for (const [n, l, c] of [['Bugis', 'EW', 'EW12'], ['Bugis', 'DT', 'DT14'], ['Bugis MRT Station (DT14)', 'DT', 'DT14'], ['Changi Airport', 'EW', 'CG2'], ['Expo', 'EW', 'CG1'], ['Expo', 'DT', 'DT35'], ['Marina Bay', 'CC', 'CE2'], ['Marina Bay', 'NS', 'NS27'], ['one-north', 'CC', 'CC23'], ['HarbourFront', 'NE', 'NE1'], ['Woodlands', 'TE', 'TE2'], ['Cove', 'Punggol LRT', 'PE1'], ['Bugis', 'XX', null], ['Nowhere', 'EW', null]]) assert.equal(stationCode(n, l), c, n + ' ' + l);
  assert.equal(Object.keys(STATIONS).length, 213);
});
test('trains leaving soon use the live level, later ones the forecast', async () => {
  const [soon] = (await (await call([trainRide(5)])).json()).rides;
  assert.deepEqual([soon.code, soon.level, soon.live], ['EW12', 'm', true]);
  const later = { ...trainRide(), at: slotNow() + 65 * MIN };
  const [l] = (await (await call([later])).json()).rides;
  assert.deepEqual([l.level, l.live], ['h', false]);
  assert.deepEqual(l.busy, [[slotNow() + 30 * MIN, slotNow() + 90 * MIN]]);
});
test('NA and old readings are missing data, never "low"', async () => {
  over = p => (p.startsWith('PCDRealTime') ? Response.json({ value: [{ Station: 'EW12', StartTime: iso(Date.now() - 90 * MIN), EndTime: iso(Date.now() - 80 * MIN), CrowdLevel: 'l' }] }) : p.startsWith('PCDForecast') ? Response.json({ value: [{ Date: iso(slotNow()), Station: 'EW12', Start: iso(slotNow()), CrowdLevel: 'NA' }] }) : undefined);
  const [r] = (await (await call([{ ...trainRide(), at: Date.now() + 1000 }])).json()).rides;
  assert.equal(r.level, null); assert.equal(r.busy, null);
});
test('a day with nothing crowded shows its moderate times instead', async () => {
  over = p => (p.startsWith('PCDForecast') ? Response.json({ value: [{ Stations: [{ Station: 'EW12', Interval: ['l', 'm', 'm', 'l'].map((v, i) => ({ Start: iso(slotNow() + i * 30 * MIN), CrowdLevel: v })) }] }] }) : undefined);
  const [r] = (await (await call([trainRide()])).json()).rides;
  assert.equal(r.busyLevel, 'm'); assert.deepEqual(r.busy, [[slotNow() + 30 * MIN, slotNow() + 90 * MIN]]);
});
test('busy half-hours join into windows', () => {
  const h = 30 * MIN;
  assert.deepEqual(busyWindows([{ from: 3 * h, level: 'h' }, { from: 0, level: 'h' }, { from: h, level: 'h' }, { from: 2 * h, level: 'm' }]), [[0, 2 * h], [3 * h, 4 * h]]);
});
test('the key also works under the name LTADataMall', async () => {
  delete process.env.LTA_ACCOUNT_KEY; process.env.LTADataMall = 'test-lta';
  try { assert.equal((await call([trainRide()])).status, 200); } finally { delete process.env.LTADataMall; }
});
test('one failed lookup leaves the others working', async () => {
  over = p => (p.startsWith('PCD') ? new Response('', { status: 500 }) : undefined);
  const r = await call([busRide, trainRide()]);
  const { rides } = await r.json();
  assert.equal(r.status, 200); assert.ok(rides[0]); assert.equal(rides[1], null);
});
test('key, passcode and input problems are reported plainly', async () => {
  over = () => new Response('secret', { status: 401 });
  assert.deepEqual(await (await call([trainRide()])).json(), { error: 'lta_key_refused' });
  over = () => new Error('test-lta');
  assert.deepEqual(await (await call([trainRide()])).json(), { error: 'lta_down' });
  calls = [];
  for (const bad of [[], 'x', [{ ...busRide, line: '53&x=1' }], [{ ...busRide, lat: 51 }], [{ kind: 'train', line: 'EW', name: 'Bugis' }], Array(9).fill(busRide)]) assert.equal((await call(bad)).status, 400);
  assert.equal((await call([busRide], { 'sec-fetch-site': 'cross-site' })).status, 403);
  process.env.APP_PASSCODE = 'p'; assert.equal((await call([busRide])).status, 401);
  delete process.env.APP_PASSCODE; delete process.env.LTA_ACCOUNT_KEY;
  assert.deepEqual(await (await call([busRide])).json(), { error: 'no_lta_key' });
  assert.equal(calls.length, 0);
});

// ---- Every service's stops, for ride mode
const leg = (ServiceNo, Direction, StopSequence, BusStopCode) => ({ ServiceNo, Direction, StopSequence, BusStopCode });
const PAGES = 6, routeRows = Array.from({ length: PAGES - 1 }, (_, p) => Array.from({ length: 500 }, (_, i) => leg('9' + p, 1, i + 1, String(10000 + i))));
routeRows.push([leg('961', 2, 2, '22222'), leg('961', 1, 2, '75009'), leg('961', 2, 1, '11111'), leg('961', 1, 1, '76141')]);
const page = p => Response.json({ value: routeRows[Number(p.split('=')[1]) / 500] ?? [] });
test('the bus routes are read whole, four pages at a time, ordered by direction and stop, and kept', async () => {
  let open = 0, most = 0;
  over = p => { most = Math.max(most, ++open); queueMicrotask(() => { open--; }); return page(p); };
  const res = await busRoutes(); const { routes } = await res.json();
  assert.match(res.headers.get('cache-control'), /public, max-age=86400/);
  assert.deepEqual(routes['961'], [['76141', '75009'], ['11111', '22222']]);
  assert.equal(routes['94'][0].length, 500); assert.equal(Object.keys(routes).length, 6);
  assert.equal(most, 4); assert.equal(calls.length, 8);
  await busRoutes(); assert.equal(calls.length, 8);
});
test('one failed or odd page fails the whole list, and nothing of it is kept', async () => {
  for (const bad of [new Response('', { status: 404 }), Response.json({}), Response.json({ value: [] })]) {
    over = p => (p.endsWith('=1000') ? bad.clone() : page(p));
    const res = await busRoutes();
    assert.equal(res.status, 502); assert.equal(res.headers.get('cache-control'), 'no-store'); assert.deepEqual(await res.json(), { error: 'lta_down' });
  }
  over = page; assert.equal(Object.keys((await (await busRoutes()).json()).routes).length, 6);
  forget(); over = () => new Response('', { status: 401 });
  assert.deepEqual(await (await busRoutes()).json(), { error: 'lta_key_refused' });
  delete process.env.LTA_ACCOUNT_KEY; delete process.env.LTADataMall; assert.equal((await busRoutes()).status, 503);
});

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../public/trip.js'; import '../public/stations.js'; import '../public/stops.js';
import { POST } from '../api/stop.js';
import { GET } from '../api/stops.js';
import { forget } from '../lib/lta.js';

const LIST = [['53239', 'Bishan Stn', 'Bishan Pl', 1.3506, 103.8485], ['53231', 'Bishan Int', 'Bishan Pl', 1.3500, 103.8500], ['01012', 'Hotel Grand Pacific', 'Victoria St', 1.2968, 103.8525], ['01112', 'Opp Bugis Stn Exit C', 'Victoria St', 1.3004, 103.8558], ['10009', 'Bt Merah Int', 'Bt Merah Ctrl', 1.2820, 103.8172]];
const codes = (q, n) => Trip.findStops(LIST, q, n).map(s => s.code);

test('finds stops by number, name, road and everyday words', () => {
  assert.deepEqual(codes('53239'), ['53239']);
  assert.deepEqual(codes('532'), ['53239', '53231']);
  assert.deepEqual(codes('bishan'), ['53239', '53231']);
  assert.deepEqual(codes('bishan mrt'), ['53239']);
  assert.deepEqual(codes('Bishan interchange'), ['53231']);
  assert.deepEqual(codes('victoria street'), ['01012', '01112']);
  assert.deepEqual(codes('opposite bugis'), ['01112']);
  assert.deepEqual(codes('zzz'), []); assert.deepEqual(codes('  '), []);
  assert.equal(codes('bishan', 1).length, 1);
});
test('a stop number is read on its own or in brackets, and a postal code is not one', () => {
  assert.equal(Trip.stopCode('53239'), '53239'); assert.equal(Trip.stopCode('Bishan Stn (53239)'), '53239');
  for (const t of ['238801', '5323', 'Blk 53239', 'Bugis MRT']) assert.equal(Trip.stopCode(t), null);
  assert.equal(Trip.stopLabel(Trip.stopBy(LIST, '53239')), 'Bishan Stn (53239)'); assert.equal(Trip.stopBy(LIST, '99999'), null);
});
test('six digits are a postal code, with or without Singapore in front', () => {
  for (const t of ['238801', ' S238801 ', 'Singapore 238801', 's(238801)']) assert.equal(Trip.postalCode(t), '238801');
  for (const t of ['53239', '2388011', 'Blk 238801', '', 'Bugis']) assert.equal(Trip.postalCode(t), null);
});
test('nearest stops come first, with a distance, and far ones are left out', () => {
  const near = Trip.nearStops(LIST, [1.3506, 103.8485]);
  assert.deepEqual(near.map(s => s.code), ['53239', '53231']);
  assert.equal(near[0].m, 0); assert.ok(near[1].m > 160 && near[1].m < 200);
});
test('buses that have gone are dropped and minutes are rounded down', () => {
  const now = 1e12, at = s => ({ at: now + s * 1000 });
  assert.deepEqual(Trip.comingBuses([at(-60), at(-10), at(59), at(200)], now).map(b => b.min), [0, 0, 3]);
});
test('the MRT map has every station once, with a dot and its name', () => {
  const svg = readFileSync(new URL('../public/mrt.svg', import.meta.url), 'utf8'), after = Trip.stations(Date.parse('2027-01-01'));
  const groups = [...svg.matchAll(/<g data-s="([^"]+)" class="([^"]+)">(.*?)<\/g>/g)];
  assert.deepEqual(groups.map(g => g[1]).sort(), after.map(s => s.name).sort());
  for (const [, name, , inner] of groups) {
    assert.equal(inner.match(/<circle/g).length, 1);
    assert.equal([...inner.matchAll(/>([^<]+)<\/text>/g)].map(t => t[1]).join('').normalize('NFKC').replace(/[^a-z]/gi, '').toLowerCase(), name.replace(/[^a-z]/gi, '').toLowerCase());
  }
  const today = Trip.stations(Date.parse('2026-12-22')).map(s => s.name);
  assert.deepEqual(groups.filter(g => g[2].includes('soon')).map(g => g[1]).sort(), after.map(s => s.name).filter(n => !today.includes(n)).sort());
});

// ---- The server side
const iso = m => new Date(Date.now() + m * 60_000).toISOString();
let calls, over;
globalThis.fetch = async url => {
  const path = String(url).split('ltaodataservice/')[1]; calls.push(path);
  if (over) return over(path);
  if (path.startsWith('BusStops')) return Response.json({ value: path.endsWith('=0') ? [...LIST.map(([BusStopCode, Description, RoadName, Latitude, Longitude]) => ({ BusStopCode, Description, RoadName, Latitude, Longitude })), { BusStopCode: 'E0200', Description: 'Not a stop', Latitude: 1.3, Longitude: 103.8 }] : [] });
  const bus = (m, x) => ({ EstimatedArrival: iso(m), Load: 'SEA', Monitored: 1, DestinationCode: '10009', ...x });
  return Response.json({ Services: [{ ServiceNo: '410W', NextBus: bus(3) }, { ServiceNo: '56', NextBus: bus(9, { Monitored: 0, Load: 'LSD' }), NextBus2: { EstimatedArrival: '' } }, { ServiceNo: '5', NextBus: bus(1) }] });
};
const ask = (body, headers = {}) => POST(new Request('http://x/api/stop', { method: 'POST', body: JSON.stringify(body), headers }));
beforeEach(() => { calls = []; over = null; forget(); process.env.LTA_ACCOUNT_KEY = 'k'; delete process.env.APP_PASSCODE; console.error = () => {}; });

test('returns every service at a stop in number order, with one LTA request shared for a few seconds', async () => {
  const [stop] = (await (await ask({ codes: ['53239'] })).json()).stops;
  assert.deepEqual(stop.services.map(s => s.no), ['5', '56', '410W']);
  assert.equal(stop.services[1].to, '10009'); assert.equal(stop.services[1].next.length, 1);
  assert.deepEqual([stop.services[1].next[0].tracked, stop.services[1].next[0].load], [false, 'LSD']);
  await ask({ codes: ['53239'] }); assert.deepEqual(calls, ['v3/BusArrival?BusStopCode=53239']);
});
test('refuses anything that is not a short list of stop numbers', async () => {
  for (const codes of [undefined, [], ['1234'], ['53239&x=1'], [53239], Array(9).fill('53239')]) assert.equal((await ask({ codes })).status, 400);
  assert.equal(calls.length, 0);
});
test('keeps the passcode and other-site checks, and reports a missing key or LTA being down', async () => {
  assert.equal((await ask({ codes: ['53239'] }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  process.env.APP_PASSCODE = 'x'; assert.equal((await ask({ codes: ['53239'] })).status, 401); delete process.env.APP_PASSCODE;
  over = () => new Response('', { status: 403 }); assert.equal((await (await ask({ codes: ['53239'] })).json()).error, 'lta_key_refused');
  delete process.env.LTA_ACCOUNT_KEY; delete process.env.LTADataMall; assert.equal((await ask({ codes: ['53239'] })).status, 503);
});
test('one stop failing does not hide the others', async () => {
  over = p => (p.endsWith('01012') ? new Response('', { status: 404 }) : Response.json({ Services: [] }));
  const { stops } = await (await ask({ codes: ['01012', '53239'] })).json();
  assert.equal(stops[0], null); assert.equal(stops[1].code, '53239');
});
test('the list of stops can be kept for a day, but a failure is never kept', async () => {
  const ok = await GET(); assert.match(ok.headers.get('cache-control'), /public, max-age=86400/);
  assert.deepEqual((await ok.json()).stops, LIST);
  forget(); over = () => new Response('', { status: 401 }); const bad = await GET();
  assert.equal(bad.status, 502); assert.equal(bad.headers.get('cache-control'), 'no-store');
});

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../api/route.js';
import { forget } from '../lib/onemap.js';
import '../public/trip.js';
import '../public/stations.js';

const t0 = Date.parse('2026-12-27T10:00:00+08:00');
const at = (name, lat, lon) => ({ name, lat, lon });
const leg = (mode, route, from, to, a, b, extra = {}) => ({ mode, route, from, to, startTime: t0 + a * 1000, endTime: t0 + b * 1000, legGeometry: { points: '_p~iF~ps|U_ulLnnqC' }, ...extra });
const itinerary = { duration: 900, legs: [
  leg('WALK', '', at('Origin', 1.31, 103.85), at('FARRER PARK MRT STATION', 1.3126, 103.854), 0, 200),
  leg('SUBWAY', 'NE', at('FARRER PARK MRT STATION', 1.3126, 103.854), at('HARBOURFRONT MRT STATION', 1.265, 103.82), 200, 700, { intermediateStops: [{}, {}] }),
  leg('BUS', '31', at('OPP BLK 2 CTE', 1.3, 103.8), at('BEDOK STN', 1.32, 103.93), 700, 900),
] };
const json = (body, status = 200) => Response.json(body, { status });
let calls, google, loginStatus, tokens, routeStatus, plan, onFoot;
globalThis.fetch = async (url, o) => {
  calls.push({ url, ...o });
  if (url.includes('googleapis')) { if (google instanceof Error) throw google; return google.clone(); }
  if (url.includes('getToken')) return loginStatus === 200 ? json({ access_token: 'tok' + ++tokens, expiry_timestamp: String(Date.now() / 1000 + 259200) }) : json({}, loginStatus);
  if (url.includes('elastic/search')) return json({ results: [{ LATITUDE: '1.3', LONGITUDE: '103.85', POSTAL: '238801' }] });
  if (url.includes('routeType=walk') && onFoot) return json(onFoot);
  return routeStatus.length ? json({}, routeStatus.shift()) : json({ plan });
};
const call = body => POST(new Request('http://x/api/route', { method: 'POST', body: JSON.stringify(body) }));
const trip = { from: { text: 'Somerset MRT, Singapore' }, to: { lat: 1.35, lng: 103.94 } };
const count = part => calls.filter(c => c.url.includes(part)).length;
beforeEach(() => {
  calls = []; onFoot = null; google = json({}, 429); loginStatus = 200; tokens = 0; routeStatus = []; plan = { itineraries: [itinerary] }; forget();
  Object.assign(process.env, { GOOGLE_MAPS_API_KEY: 'k', ONEMAP_EMAIL: 'a@b.sg', ONEMAP_PASSWORD: 'pw' }); delete process.env.APP_PASSCODE; console.error = () => {};
});

test('OneMap is asked first, and answers in a shape the page reads', async () => {
  const d = await (await call(trip)).json();
  assert.equal(d.source, 'onemap');
  assert.equal(count('googleapis'), 0);
  const [r] = globalThis.Trip.normaliseRoutes(d, t0);
  assert.deepEqual(r.legs.map(l => [l.mode, l.vehicle, l.line, l.from, l.to, l.stops]), [
    ['WALK', undefined, undefined, undefined, undefined, undefined],
    ['TRANSIT', 'TRAIN', 'NE', 'Farrer Park', 'Harbourfront', 3],
    ['TRANSIT', 'BUS', '31', 'Opp Blk 2 CTE', 'Bedok Stn', 1],
  ]);
  assert.equal(r.legs[1].lineName, 'North East Line');
  assert.equal(r.legs[1].departMs, t0 + 200_000);
  assert.ok(r.legs[1].points.length);
  assert.equal(new URL(calls.find(c => c.url.includes('search')).url).searchParams.get('searchVal'), 'Somerset MRT');
});
test('picks the place with the name asked for, not just the first found', async () => {
  const hit = (SEARCHVAL, LATITUDE) => ({ SEARCHVAL, LATITUDE, LONGITUDE: '103.9' }), mock = globalThis.fetch;
  globalThis.fetch = async (url, o) => url.includes('elastic/search') ? json({ results: [hit('TAMPINES EAST MRT STATION (DT33)', '1.356'), hit('TAMPINES MRT STATION (EW2)', '1.353')] }) : mock(url, o);
  await call({ from: { text: 'Tampines MRT, Singapore' }, to: trip.to });
  globalThis.fetch = mock;
  assert.equal(new URL(calls.find(c => c.url.includes('routingsvc')).url).searchParams.get('start'), '1.353,103.9');
});
test('lists the turns of a walk, from the walking route', async () => {
  const mock = globalThis.fetch, walking = { route_geometry: '_p~iF~ps|U_ulLnnqC', route_summary: { total_distance: 100 }, route_instructions: [
    ['Left', '', 5, '38.5,-120.2', 3, '5m', 'E', 'N', 'walking', 'Head East'], ['Right', 'X', 5, '40.7,-120.95', 3, '5m', 'N', 'E', 'walking', 'Turn Right Onto X'],
    ['Left', '', 0, '40.7,-120.95', 0, '0m', 'N', 'E', 'walking', 'You Have Arrived At Your Destination']] };
  let far = 100;
  globalThis.fetch = async (url, o) => url.includes('routeType=walk') ? json({ ...walking, route_summary: { total_distance: far } }) : mock(url, o);
  plan = { itineraries: [{ duration: 900, legs: [{ ...itinerary.legs[0], distance: 100 }, itinerary.legs[1]] }] };
  const read = async () => globalThis.Trip.normaliseRoutes(await (await call(trip)).json(), t0)[0].legs[0].turns;
  assert.deepEqual(await read(), [{ text: 'Head East', at: 0 }, { text: 'Turn Right Onto X', at: 1 }]);
  far = 900; plan.itineraries[0].legs[0] = { ...itinerary.legs[0], distance: 100 };
  assert.deepEqual(await read(), []);
  globalThis.fetch = mock;
});
test('asks Google only when OneMap has no route', async () => {
  google = json({ routes: [{ duration: '1s' }] });
  for (const empty of [() => (plan = undefined), () => (routeStatus = [500]), () => (loginStatus = 401)]) {
    plan = { itineraries: [itinerary] }; loginStatus = 200; forget(); empty();
    assert.deepEqual(await (await call(trip)).json(), { routes: [{ duration: '1s' }] });
  }
});
test('works without one of the two logins', async () => {
  delete process.env.GOOGLE_MAPS_API_KEY;
  assert.equal((await (await call(trip)).json()).source, 'onemap');
  delete process.env.ONEMAP_PASSWORD; process.env.GOOGLE_MAPS_API_KEY = 'k'; google = json({}, 429); calls = [];
  assert.deepEqual(await (await call(trip)).json(), { error: 'quota' });
  assert.equal(count('onemap'), 0);
});
test('fills in which way the train goes, when OneMap does not say', () => {
  const end = (line, from, to) => globalThis.Trip.lineEnd({ vehicle: 'TRAIN', line, from, to });
  assert.deepEqual([end('NE', 'Farrer Park', 'Harbourfront'), end('EW', 'Tampines', 'Bugis'), end('EW', 'Bugis', 'Tampines'), end('TE', 'Woodlands', 'Great World')], ['HarbourFront', 'Tuas Link', 'Pasir Ris', 'Sungei Bedok']);
  const ring = (from, to, stops) => globalThis.Trip.lineEnd({ vehicle: 'TRAIN', line: 'CC', from, to, stops });
  assert.deepEqual([ring('Paya Lebar', 'Dakota', 1), ring('Dakota', 'Paya Lebar', 1)], ['Promenade', 'MacPherson']);
  assert.deepEqual([ring('Bras Basah', 'Dhoby Ghaut', 1), ring('Stadium', 'Promenade', 3)], ['Dhoby Ghaut', 'Promenade']);
  const way = (from, to, stops) => globalThis.Trip.ringWay({ vehicle: 'TRAIN', line: 'CC', from, to, stops });
  assert.deepEqual([way('Paya Lebar', 'Dakota', 1), way('Paya Lebar', 'MacPherson', 1), way('HarbourFront', 'Keppel', 1), way('Bras Basah', 'Dhoby Ghaut', 1)], ['Clockwise', 'Anticlockwise', 'Anticlockwise', '']);
  assert.equal(end('CC', 'Bishan', 'Bishan'), '');
});
test('keeps its token, renews one that is refused, and does not repeat a wrong password', async () => {
  await call(trip); await call(trip);
  assert.equal(count('getToken'), 1);
  routeStatus = [401];
  assert.equal((await (await call(trip)).json()).source, 'onemap');
  forget(); calls = []; loginStatus = 401;
  for (let i = 0; i < 3; i++) assert.deepEqual(await (await call({ from: trip.to, to: trip.to })).json(), { error: 'quota' });
  assert.equal(count('getToken'), 1);
});
test('tells the page what Google said when neither has a route', async () => {
  plan = undefined;
  const r = await call(trip);
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { error: 'quota' });
});
test('finds a postal code too', async () => {
  assert.deepEqual(await (await call({ postal: '238801' })).json(), { at: [1.3, 103.85] });
  assert.equal((await call({ postal: '238809' })).status, 502);
});

test('walking the whole way is offered for a short trip of 30 minutes or less', async () => {
  const near = { from: { lat: 1.31, lng: 103.85 }, to: { lat: 1.318, lng: 103.855 } };
  onFoot = { route_geometry: '_p~iF~ps|U_ulLnnqC', route_summary: { total_distance: 1200, total_time: 960 } };
  const routes = globalThis.Trip.normaliseRoutes(await (await call(near)).json(), t0);
  assert.deepEqual(routes.map(r => r.key === 'WALK'), [false, true]);
  assert.equal(routes[1].walkS, 960);
  onFoot.route_summary.total_time = 1900;
  assert.equal((await (await call(near)).json()).routes.length, 1);
  calls = []; onFoot.route_summary.total_time = 960;
  assert.equal((await (await call(trip)).json()).routes.length, 1); // too far apart to ask
});

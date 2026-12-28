import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js';

const { decodePolyline, unwrap, normaliseRoutes, rank, assessRain } = globalThis.Trip;
const HOUR = 3_600_000;
const iso = ms => new Date(ms).toISOString();
const stop = (name, lat = 1, lng = 103) => ({ name, location: { latLng: { latitude: lat, longitude: lng } } });
const transit = (depart, arrive, opts = {}) => ({
  travelMode: 'TRANSIT', staticDuration: `${(arrive - depart) / 1000}s`,
  transitDetails: {
    headsign: opts.headsign ?? 'North', stopCount: opts.stops ?? 2,
    stopDetails: { departureStop: stop(opts.from ?? 'Pine', 1.2, 103.2), arrivalStop: stop(opts.to ?? 'Cedar', 1.3, 103.3), departureTime: iso(depart), arrivalTime: iso(arrive) },
    transitLine: { name: opts.lineName ?? 'Green Line', nameShort: opts.line ?? 'G', color: opts.color ?? '#12abef', vehicle: { type: opts.vehicle ?? 'SUBWAY' } }
  }, polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' }
});
const walk = (seconds, encodedPolyline = '') => ({ travelMode: 'WALK', staticDuration: `${seconds}s`, polyline: { encodedPolyline } });
const rawRoute = (steps, duration = 1000) => ({ duration: `${duration}s`, legs: [{ steps }] });
const route = (key, durationS, changes = 0, busLegs = 0, walkS = 0, leaveMs = 0, arriveMs = durationS * 1000) => ({ key, durationS, changes, busLegs, walkS, leaveMs, arriveMs });
const forecast = (ms, fields = {}) => ({ date_time: iso(ms), ...fields });

test('decodePolyline decodes precision-5 coordinates and returns [] for empty or bad input', () => {
  assert.deepEqual(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  assert.deepEqual(decodePolyline(''), []);
  assert.deepEqual(decodePolyline('x'), []);
});

test('unwrap accepts object and JSON payloads, results at either supported path, and index fallback', () => {
  const a = { index: 4, response: { successful: true, data: { value: 'a' } } };
  const b = { index: 8, response: { data: { value: 'b' } } };
  assert.deepEqual(unwrap({ data: { results: [a, b] } }, 8), { value: 'b' });
  assert.deepEqual(unwrap(JSON.stringify({ results: [a] }), 0), { value: 'a' });
  assert.deepEqual(unwrap({ results: [a, b] }, 1), { value: 'b' });
});

test('unwrap throws for parse errors, absent results/items/data, and unsuccessful items', () => {
  for (const payload of ['{', {}, { data: {} }, { results: [] }]) assert.throws(() => unwrap(payload, 0), Error);
  assert.throws(() => unwrap({ results: [{ response: { successful: false, error: 'tool failed' } }] }, 0), /tool failed/);
  assert.throws(() => unwrap({ results: [{ response: { successful: true } }] }, 0), Error);
});

test('normaliseRoutes handles both containers and empty routes', () => {
  assert.deepEqual(normaliseRoutes({}, 123), []);
  assert.deepEqual(normaliseRoutes({ response_data: { routes: [] } }, 123), []);
});

test('normaliseRoutes merges walking across raw legs and derives route and transit fields', () => {
  const d = 10 * HOUR + 10_000, a = d + 300_000, now = d - 50_000;
  const input = { response_data: { routes: [{ duration: '400s', legs: [{ steps: [walk(30, '_p~iF~ps|U')] }, { steps: [walk(20), transit(d, a, { vehicle: 'RAIL', color: 'red' }), walk(15)] }] }] } };
  const [r] = normaliseRoutes(input, now);
  assert.equal(r.durationS, 400);
  assert.deepEqual(r.legs.map(x => x.mode), ['WALK', 'TRANSIT', 'WALK']);
  assert.equal(r.legs[0].seconds, 50);
  assert.deepEqual(r.legs[0].points, [[38.5, -120.2]]);
  assert.deepEqual(r.legs[1], { mode: 'TRANSIT', vehicle: 'TRAIN', line: 'G', lineName: 'Green Line', color: null, headsign: 'North', from: 'Pine', to: 'Cedar', fromPoint: [1.2, 103.2], toPoint: [1.3, 103.3], departMs: d, arriveMs: a, stops: 2, seconds: 300, points: [[38.5, -120.2], [40.7, -120.95]] });
  assert.equal(r.changes, 0); assert.equal(r.busLegs, 0); assert.equal(r.walkS, 65);
  assert.equal(r.leaveMs, d - 50_000); assert.equal(r.arriveMs, a + 15_000); assert.equal(r.key, 'G|Pine|Cedar');
  assert.deepEqual(r.laterMs, []);
});

test('normaliseRoutes classifies other vehicles, counts changes and buses, and handles walk-only routes', () => {
  const d = 2 * HOUR;
  const [r, w] = normaliseRoutes({ routes: [rawRoute([transit(d, d + 60_000, { vehicle: 'BUS', line: 'B' }), transit(d + 70_000, d + 130_000, { vehicle: 'FERRY', line: 'F' })], 130), rawRoute([walk(12), walk(8)], 20)] }, d);
  assert.deepEqual(r.legs.map(x => x.vehicle), ['BUS', 'OTHER']);
  assert.equal(r.changes, 1); assert.equal(r.busLegs, 1); assert.equal(r.key, 'B|Pine|Cedar>F|Pine|Cedar');
  assert.equal(w.key, 'WALK'); assert.equal(w.leaveMs, d); assert.equal(w.arriveMs, d + 20_000); assert.equal(w.walkS, 20);
  assert.equal(w.legs.length, 1); assert.equal(w.legs[0].seconds, 20);
});

test('normaliseRoutes skips unusable routes and does not fail the batch for a malformed route', () => {
  const d = HOUR;
  const out = normaliseRoutes({ routes: [{ duration: 'bad', legs: [{ steps: [walk(1)] }] }, { duration: '2s', legs: [] }, rawRoute([transit(d, d - 1)], 1), rawRoute([walk(1)], 1)] }, d);
  assert.equal(out.length, 1); assert.equal(out[0].key, 'WALK');
});

test('rank groups keys by earliest arrival and sorts by each specified criterion without mutating input', () => {
  const a = route('a', 500, 1, 0, 40, 100, 700);
  const duplicate = route('a', 400, 1, 0, 30, 50, 600);
  const b = route('b', 450, 0, 2, 30, 20, 500);
  const c = route('c', 450, 0, 1, 40, 30, 550);
  const d = route('d', 450, 0, 1, 30, 40, 560);
  const input = [a, duplicate, b, c, d];
  const result = rank(input);
  assert.equal(result.top.key, 'd'); assert.equal(result.top.walkS, 30);
  assert.deepEqual(result.top.laterMs, []);
  assert.deepEqual(result.others.map(r => r.key), ['c', 'b', 'a']); assert.equal(result.others[2].durationS, 400);
  assert.equal(result.fastest, null);
  assert.deepEqual(input, [a, duplicate, b, c, d]);
  const grouped = rank([route('x', 10, 0, 0, 0, 30, 100), route('x', 20, 0, 0, 0, 10, 90), route('x', 30, 0, 0, 0, 20, 110)]);
  assert.equal(grouped.top.durationS, 20);
  assert.deepEqual(grouped.top.laterMs, [20, 30]);
});

test('rank keeps walking the whole way out of the sort, unless it is the only route', () => {
  const onFoot = route('WALK', 900), bus = route('b', 600);
  assert.deepEqual(rank([onFoot, bus]).top.key, 'b'); assert.equal(rank([onFoot, bus]).walk.key, 'WALK'); assert.deepEqual(rank([onFoot, bus]).others, []);
  assert.equal(rank([onFoot]).top.key, 'WALK'); assert.equal(rank([onFoot]).walk, undefined);
});

test('rank uses a strict 600-second fastest threshold and returns nulls for no routes', () => {
  assert.deepEqual(rank([]), { top: null, fastest: null, others: [] });
  const make = delta => rank([route('top', 1000, 0, 0, 0, 0, 1000), route('fast', 1000 - delta, 1, 0, 0, 0, 500) ]);
  assert.equal(make(600).fastest, null);
  assert.equal(make(601).fastest.key, 'fast');
});

test('assessRain clamps to now, covers crossing hour buckets, and excludes the ending hour', () => {
  const now = 5 * HOUR + 10, start = now - 100, end = 7 * HOUR;
  const result = assessRain({ startMs: start, endMs: end, nowMs: now, places: [{ name: 'Pine', current: { has_precipitation: false, weather_text: 'Clear' }, forecasts: [forecast(6 * HOUR + 1, { HasPrecipitation: false, precipitation_probability: 0, icon_phrase: 'Sunny' })] }] });
  assert.deepEqual(result.hours.map(h => h.startMs), [5 * HOUR, 6 * HOUR]);
  assert.deepEqual(result.hours.map(h => h.level), ['dry', 'dry']); assert.equal(result.level, 'dry');
  assert.equal(result.hours[0].text, 'Clear'); assert.equal(result.hours[1].text, 'Sunny');
});

test('assessRain makes at least one bucket and detects rain only in the final covered hour', () => {
  const now = 8 * HOUR;
  const result = assessRain({ startMs: now, endMs: 10 * HOUR, nowMs: now, places: [{ name: 'Cedar', current: null, forecasts: [forecast(9 * HOUR + 5, { HasPrecipitation: true, icon_phrase: 'Rain' })] }] });
  assert.deepEqual(result.hours.map(h => h.level), ['unknown', 'rain']);
  assert.equal(result.level, 'rain'); assert.equal(result.hours[1].place, 'Cedar');
  const instant = assessRain({ startMs: now, endMs: now, nowMs: now, places: [] });
  assert.deepEqual(instant.hours.map(h => h.startMs), [now - now % HOUR]);
  assert.equal(instant.level, 'unknown');
});

test('assessRain applies 49/50 percent, current conditions, missing forecast hours, and missing-place evidence', () => {
  const now = 3 * HOUR + 5;
  const result = assessRain({ startMs: now, endMs: now + HOUR * 3, nowMs: now, places: [
    { name: 'Pine', current: { has_precipitation: false, weather_text: 'Clear now' }, forecasts: [forecast(3 * HOUR, { HasPrecipitation: false }), forecast(4 * HOUR, { precipitation_probability: 49 }), forecast(5 * HOUR, { precipitation_probability: 50, icon_phrase: 'Showers' })] },
    { name: 'Cedar', current: null, forecasts: [forecast(4 * HOUR, { HasPrecipitation: true, icon_phrase: 'Rain' })] }
  ] });
  assert.deepEqual(result.hours.map(h => h.level), ['unknown', 'rain', 'possible', 'unknown']);
  assert.equal(result.hours[1].place, 'Cedar'); assert.equal(result.hours[2].probability, 50);
  assert.equal(result.level, 'rain');
});

test('assessRain treats incomplete evidence as unknown and empty places as unknown', () => {
  const ms = HOUR;
  const result = assessRain({ startMs: ms, endMs: ms + 1, nowMs: 0, places: [{ name: 'Pine', current: null, forecasts: [forecast(ms, { precipitation_probability: '50' }), forecast(ms + HOUR, { icon_phrase: 'Cloudy' })] }] });
  assert.equal(result.level, 'unknown'); assert.equal(result.hours[0].level, 'unknown');
  assert.equal(assessRain({ startMs: ms, endMs: ms + HOUR, nowMs: 0, places: [] }).level, 'unknown');
});

test('arrival adds only the walk after the final ride, not walks between rides', () => {
  const d = HOUR, m = 60_000;
  const [r] = normaliseRoutes({ routes: [rawRoute([walk(60), transit(d, d + 5 * m), walk(120), transit(d + 9 * m, d + 15 * m), walk(30)])] }, 0);
  assert.equal(r.arriveMs, d + 15 * m + 30_000); assert.equal(r.leaveMs, d - m); assert.equal(r.walkS, 210);
});

test('buses are slate instead of Google\'s lime, and trains keep their line colour', () => {
  const d = 10 * HOUR, a = d + 300_000;
  const color = vehicle => normaliseRoutes({ response_data: { routes: [{ duration: '300s', legs: [{ steps: [transit(d, a, { vehicle, color: '#55dd33' })] }] }] } }, d - 50_000)[0].legs[0].color;
  assert.equal(color('BUS'), '#6f8597');
  assert.equal(color('SUBWAY'), '#55dd33');
});

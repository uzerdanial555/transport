import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js';
const H = 3600, t0 = 1797926400; // a whole hour
const data = (mm, pc, now = 0) => ({ current: { precipitation: now }, hourly: { time: mm.map((_, i) => t0 + i * H), precipitation: mm, precipitation_probability: pc } });
const check = (d, from, to) => Trip.assessRain({ startMs: from * 1000, endMs: to * 1000, nowMs: from * 1000, places: [Trip.openMeteo('start', d)] });

test('hourly figures are moved back to the hour they describe', () => {
  // Rain stamped t0+2h fell between t0+1h and t0+2h.
  const d = data([0, 0, 3, 0], [10, 10, 90, 10]);
  assert.deepEqual(check(d, t0, t0 + 3 * H).hours.map(h => h.level), ['dry', 'rain', 'dry']);
});
test('light traces with a high chance count as possible, 0.2 mm as rain', () => {
  assert.equal(check(data([0, .1], [0, 60]), t0, t0 + H).level, 'possible');
  assert.equal(check(data([0, .2], [0, 10]), t0, t0 + H).level, 'rain');
});
test('raining now counts for the current hour', () => assert.equal(check(data([0, 0], [0, 0], .8), t0, t0 + H).level, 'rain'));
test('missing data is unknown, never dry', () => {
  assert.equal(check({}, t0, t0 + H).level, 'unknown');
  assert.equal(check(undefined, t0, t0 + H).level, 'unknown');
  assert.equal(check(data([0, 0], [0, 0]), t0, t0 + 5 * H).level, 'unknown');
});

const sky = (code, temp, day = 1) => ({ weather_code: code, temperature_2m: temp, apparent_temperature: temp + 5, relative_humidity_2m: 80, is_day: day });
const hours = (...s) => Object.fromEntries(['weather_code', 'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'is_day'].map(k => [k, s.map(x => x[k])]));
test('sky uses the live reading now and the nearest hour later', () => {
  const p = Trip.openMeteo('start', { current: sky(0, 31.4), hourly: { time: [t0, t0 + H, t0 + 2 * H], ...hours(sky(3, 30), sky(2, 29), sky(95, 26)) } });
  assert.equal(Trip.skyAt(p, t0 * 1000, t0 * 1000).text, 'Sunny, 31°C, feels like 36°C, humidity 80%');
  assert.match(Trip.skyAt(p, (t0 + 1.2 * H) * 1000, t0 * 1000).text, /^Partly cloudy, 29°C/);
  assert.match(Trip.skyAt(p, (t0 + 1.8 * H) * 1000, t0 * 1000).text, /^Thunderstorm, 26°C/);
  assert.equal(Trip.skyAt(p, (t0 + 9 * H) * 1000, t0 * 1000), null);
});
test('never sunny at night, and nothing is shown without data', () => {
  assert.equal(Trip.skyWords(0, 0)[1], 'Clear night');
  for (const d of [undefined, {}, { current: { precipitation: 0 } }]) assert.equal(Trip.skyAt(Trip.openMeteo('x', d), t0 * 1000, t0 * 1000), null);
});

test('PM2.5 colours change exactly at NEA\'s cut-offs', () => {
  const c = v => { const b = Trip.pmBand(v); return b && b.colour + ' ' + b.word; };
  assert.deepEqual([0, 55, 56, 150, 151, 250, 251].map(c), ['green Normal', 'green Normal', 'yellow Elevated', 'yellow Elevated', 'red High', 'red High', 'red Very high']);
  assert.deepEqual([undefined, null, '9', -1, NaN].map(c), [null, null, null, null, null]);
});
test('PM2.5 comes from the nearest region, and old or missing readings are dropped', () => {
  const at = Date.parse('2026-12-22T17:00:00+08:00'), reg = (name, latitude, longitude) => ({ name, labelLocation: { latitude, longitude } });
  const d = { data: { regionMetadata: [reg('north', 1.41803, 103.82), reg('south', 1.29587, 103.82), reg('east', 1.35735, 103.94), reg('west', 1.35735, 103.7), reg('central', 1.35735, 103.82)],
    items: [{ timestamp: '2026-12-22T17:00:00+08:00', readings: { pm25_one_hourly: { north: 12, south: 60, east: 3, west: 6, central: 5 } } }] } };
  assert.equal(Trip.pmAt(d, [1.3007, 103.856], at + 6e5).region, 'south');
  assert.equal(Trip.pmAt(d, [1.3007, 103.856], at + 6e5).colour, 'yellow');
  assert.equal(Trip.pmAt(d, [1.4369, 103.7865], at).region, 'north');
  assert.equal(Trip.pmAt(d, [1.3535, 103.945], at).region, 'east');
  assert.equal(Trip.pmAt(d, [1.3, 103.8], at + 4 * 36e5), null);
  for (const x of [null, {}, { data: { items: [] } }]) assert.equal(Trip.pmAt(x, [1.3, 103.8], at), null);
});

test('PM2.5 for the whole island uses the worst region', () => {
  const at = Date.parse('2026-12-22T15:00:00Z'), d = v => ({ data: { items: [{ timestamp: new Date(at).toISOString(), readings: { pm25_one_hourly: v } }] } });
  const x = Trip.pmIsland(d({ north: 9, south: 60, east: 14 }), at + 6e5);
  assert.deepEqual([x.low, x.high, x.region, x.colour], [9, 60, 'south', Trip.pmBand(60).colour]);
  assert.equal(Trip.pmIsland(d({ north: 9 }), at + 4 * 36e5), null);
  assert.equal(Trip.pmIsland(d({}), at), null); assert.equal(Trip.pmIsland(null, at), null);
});

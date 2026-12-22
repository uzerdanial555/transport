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

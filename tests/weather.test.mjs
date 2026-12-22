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

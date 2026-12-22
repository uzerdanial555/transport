import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/walk.js'; import '../public/sun.js'; import '../public/sky.js';
const SG = [1.3, 103.85], t = s => Date.parse('2026-12-22T' + s + ':00+08:00');
const ride = (a, b, at, vehicle = 'BUS', line = '99') => ({ mode: 'TRANSIT', vehicle, line, points: [a, b], departMs: t(at), arriveMs: t(at) + 12e5 });
const S = [1.37, 103.9], N = [1.42, 103.9], E = [1.37, 103.95];

test('sun position matches Singapore in December', () => {
  const noon = Trip.sunAt(t('13:03'), SG); assert.ok(Math.abs(noon.height - 65.3) < .6, noon.height); assert.ok(Math.abs(noon.from - 180) < 3, noon.from);
  assert.ok(Math.abs(Trip.sunAt(t('07:02'), SG).height) < 1.5); assert.ok(Math.abs(Trip.sunAt(t('19:04'), SG).height) < 1.5);
  const am = Trip.sunAt(t('09:00'), SG).from, pm = Trip.sunAt(t('17:00'), SG).from; assert.ok(am > 105 && am < 125, am); assert.ok(pm > 235 && pm < 255, pm);
});
test('sun position in June is to the north at noon', () => assert.ok(Math.abs(((Trip.sunAt(Date.parse('2026-06-21T13:07:00+08:00'), SG).from + 180) % 360) - 180) < 4));
test('morning and evening rides get opposite sides', () => {
  assert.equal(Trip.sunSide(ride(S, N, '08:30')).side, 'right'); assert.equal(Trip.sunSide(ride(N, S, '08:30')).side, 'left');
  assert.equal(Trip.sunSide(ride(S, N, '17:30')).side, 'left');
  assert.match(Trip.sunTip(ride(S, N, '08:30'), 0), /^☀️ Sit on the left for shade/);
});
test('a there-and-back ride has no shady side', () => {
  const l = ride(S, N, '08:30'); l.points = [S, N, [1.3701, 103.9]]; assert.equal(Trip.sunSide(l).side, 'both');
});
test('nothing at night, underground, in cloud or rain', () => {
  assert.equal(Trip.sunSide(ride(S, N, '21:00')), null);
  assert.equal(Trip.sunSide(ride(S, N, '08:30', 'TRAIN', 'DT')), null);
  assert.equal(Trip.sunSide(ride([1.30, 103.85], [1.33, 103.845], '08:30', 'TRAIN', 'NS')), null);
  assert.ok(Trip.sunSide(ride([1.36, 103.848], [1.43, 103.83], '08:30', 'TRAIN', 'NS')));
  assert.equal(Trip.sunTip(ride(S, N, '08:30'), 3), ''); assert.equal(Trip.sunTip(ride(S, N, '08:30'), 61), '');
  assert.match(Trip.sunTip(ride(S, N, '08:30')), /^If it’s sunny, sit on the left/);
});
const deg = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
test('moon phases match known dates', () => {
  // 2026: new moon 12 August (solar eclipse), full moon 28 August (lunar eclipse), 3 March (lunar eclipse).
  assert.ok(deg(Trip.moonAt(Date.parse('2026-08-12T17:37:00Z'), SG).age, 0) < 4);
  assert.ok(deg(Trip.moonAt(Date.parse('2026-08-28T04:18:00Z'), SG).age, 180) < 4);
  assert.equal(Trip.moonAt(Date.parse('2026-03-03T11:38:00Z'), SG).name, 'Full moon');
  assert.equal(Trip.moonAt(Date.parse('2026-08-16T12:00:00Z'), SG).name, 'Crescent moon');
});
test('a full moon rises in the east as the sun sets', () => {
  const m = Trip.moonAt(Date.parse('2026-03-03T19:40:00+08:00'), SG); assert.ok(m.height > 0 && m.height < 15, m.height); assert.ok(deg(m.from, 85) < 15, m.from);
});
const wind = (vals, time) => ({ data: { stations: [{ id: 'a', location: { latitude: 1.3, longitude: 103.8 } }, { id: 'b', location: { latitude: 1.4, longitude: 103.9 } }], readings: [{ timestamp: time, data: Object.entries(vals).map(([stationId, value]) => ({ stationId, value })) }] } });
test('wind stations are matched up, turned into km/h, and averaged around north', () => {
  const at = '2026-12-22T22:34:00+08:00', now = Date.parse(at) + 6e4, w = Trip.winds(wind({ a: 350, b: 10, c: 5 }, at), wind({ a: 5, b: 5 }, at), now);
  assert.equal(w.list.length, 2); assert.ok(Math.abs(w.list[0].kmh - 9.26) < .01); assert.ok(deg(Trip.windMean(w.list).from, 0) < .1);
  assert.equal(Trip.windWords(w.list), 'Light breeze from the north, 9 to 9 km/h across the island.');
  assert.match(Trip.windWords([{ kmh: 9, from: 0 }, { kmh: 9, from: 180 }]), /different directions/);
  assert.equal(Trip.winds(wind({ a: 1 }, at), wind({ a: 1 }, at), now + 72e5), null); assert.equal(Trip.winds(null, {}, now), null);
});

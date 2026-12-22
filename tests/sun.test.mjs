import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/walk.js'; import '../public/sun.js';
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
test('wind is shown with where it blows from', () => {
  const p = Trip.openMeteo('x', { current: { weather_code: 1, temperature_2m: 30, is_day: 1, wind_speed_10m: 12.4, wind_direction_10m: 50 } });
  assert.equal(Trip.skyAt(p, 0, 0).text, 'Mostly sunny, 30°C, wind 12 km/h from the north-east');
});

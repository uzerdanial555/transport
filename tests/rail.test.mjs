import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/stations.js'; import '../public/walk.js';
import { STATIONS } from '../lib/stations.js';

const leg = (from, to, stops, minutes = stops * 2) => ({ mode: 'TRANSIT', vehicle: 'TRAIN', line: 'X', from, to, stops, points: [], departMs: 0, arriveMs: minutes * 60000 });
const names = (...a) => Trip.railStops(leg(...a))?.map(s => s.name);

test('a ride lists every station in order, both ways', () => {
  assert.deepEqual(names('Tampines', 'Bedok', 3), ['Tampines', 'Simei', 'Tanah Merah', 'Bedok']);
  assert.deepEqual(names('Bedok MRT Station', 'Tampines MRT Station (EW2)', 3), ['Bedok', 'Tanah Merah', 'Simei', 'Tampines']);
  assert.deepEqual(names('Tanah Merah', 'Changi Airport', 2), ['Tanah Merah', 'Expo', 'Changi Airport']);
  assert.deepEqual(names('Woodlands', 'Orchard', 11), ['Woodlands', 'Woodlands South', 'Springleaf', 'Lentor', 'Mayflower', 'Bright Hill', 'Upper Thomson', 'Caldecott', 'Stevens', 'Napier', 'Orchard Boulevard', 'Orchard']);
});
test('on a ring, the number of stops picks the way round', () => {
  assert.deepEqual(names('HarbourFront', 'Promenade', 6), ['HarbourFront', 'Keppel', 'Cantonment', 'Prince Edward Road', 'Marina Bay', 'Bayfront', 'Promenade']);
  assert.equal(names('Dhoby Ghaut', 'HarbourFront', 27)?.length, 28); assert.equal(names('Bayfront', 'Stadium', 3)?.[1], 'Promenade');
  assert.deepEqual(names('Sengkang', 'Ranggung', 1), ['Sengkang', 'Ranggung']); assert.equal(names('Sengkang', 'Ranggung', 5)?.length, 6);
});
test('no list is shown when it is not certain', () => {
  assert.equal(names('Tampines', 'Bishan', 3), undefined); assert.equal(names('Tampines', 'Bedok', 9), undefined);
  assert.equal(names('Nowhere', 'Bedok', 2), undefined); assert.equal(Trip.railStops({ ...leg('Tampines', 'Bedok', 3), vehicle: 'BUS' }), null);
});
test('neighbours on each line are as LTA numbers them, and close enough to be real', () => {
  const codes = Object.keys(STATIONS);
  for (const c of codes) { const [, l, n] = c.match(/^(\D+)(\d*)$/), next = codes.find(k => k.startsWith(l) && +k.slice(l.length) > +n);
    if (!next || !n) continue; const r = Trip.railStops(leg(STATIONS[c], STATIONS[next], 1)); assert.ok(r, c + ' to ' + next); assert.ok(r[1].along > 200 && r[1].along < 4300, `${c} ${r[1].along}`); }
});

const ride = () => { const l = leg('Tampines', 'Bugis', 10, 21); return Trip.rail(l, Trip.railStops(l), 0); };
test('nothing is counted until the train leaves, then the stops count down to yours', () => {
  const r = ride(); assert.equal(r.view(600000).state, 'board'); assert.equal(r.view(0).left, 10);
  r.at(0, 1000); let last = 10; const seen = new Set();
  for (let t = 1000; t <= 22 * 60000; t += 1000) { const v = r.view(t); assert.ok(v.left <= last && last - v.left <= 1); last = v.left; seen.add(v.state); }
  assert.deepEqual([...seen], ['riding', 'ready', 'here']); assert.equal(last, 0);
  assert.equal(r.view(1000 + 20.9 * 60000).state, 'ready'); assert.equal(r.view(1000 + 21 * 60000).state, 'here');
});
test('tapping a station, or being found at one twice, puts the count right', () => {
  const r = ride(); r.at(0, 0); r.at(5, 60000); assert.equal(r.view(60000).left, 5); assert.equal(r.view(60000).next, r.list[6].name);
  r.at(3, 70000); assert.equal(r.view(70000).left, 7);
  r.fix(r.list[8].at, 30, 80000); assert.equal(r.view(80000).left, 7); r.fix(r.list[8].at, 30, 82000); assert.equal(r.view(82000).left, 2);
  r.fix(r.list[9].at, 900, 84000); r.fix(r.list[9].at, 900, 86000); assert.equal(r.view(86000).left, 2);
});
test('a whole trip shows the train count and moves on to the walk at the end', () => {
  const l = leg('Tampines', 'Bedok', 3), s = Trip.railStops(l), [a, b] = [s[0].at, s[3].at], east = ([x, y], d) => [x, y + d / 111290];
  l.fromPoint = a; l.toPoint = b; l.points = s.map(x => x.at);
  const f = Trip.follow({ legs: [{ mode: 'WALK', points: [east(a, 300), a], turns: [] }, l, { mode: 'WALK', points: [b, east(b, -400)], turns: [] }] }, { now: 0 });
  assert.equal(f.view(0).rail, null); f.tap(1000); assert.equal(f.view(1000).rail.state, 'board');
  f.rail.at(0, 2000); assert.equal(f.view(3000).rail.left, 3); assert.equal(f.view(7 * 60000).rail.state, 'here');
  f.tap(7 * 60000); assert.equal(f.view(7 * 60000).kind, 'walk'); assert.equal(f.view(7 * 60000).rail, null);
});

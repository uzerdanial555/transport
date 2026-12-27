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

// ---- Changing trains.
const T = (line, from, to, headsign, a, b, stops = 0) => ({ mode: 'TRANSIT', vehicle: 'TRAIN', line, from, to, headsign, stops, points: [a, b], fromPoint: a, toPoint: b, departMs: 0, arriveMs: 6e5 }), W = (...points) => ({ mode: 'WALK', points, turns: [], seconds: 120 });
const TAMP = [1.3532, 103.9453], EW = [1.3009, 103.8561], DT = [1.2995, 103.8575], STEV = [1.3201, 103.8259], HOME = [1.3560, 103.9400], END = [1.3205, 103.8280];
const CHANGE = { legs: [W(HOME, TAMP), T('EW', 'Tampines', 'Bugis', 'Tuas Link', TAMP, EW, 10), W(EW, DT), T('DT', 'Bugis', 'Stevens', 'Bukit Panjang', DT, STEV, 4), W(STEV, END)] };
test('a change at one station is told from a walk between two, and only three stations need a tap out', () => {
  assert.deepEqual(Trip.changeTo(CHANGE.legs, 3), { station: 'Bugis', gates: false }); assert.ok(Trip.insideWalk(CHANGE.legs, 2));
  for (const i of [0, 4]) assert.ok(!Trip.insideWalk(CHANGE.legs, i)); assert.equal(Trip.changeTo(CHANGE.legs, 1), null);
  const at = (a, b) => Trip.changeTo([T('A', 'X', a, '', EW, EW), W(EW, DT), T('B', b, 'Y', '', DT, STEV)], 2);
  for (const s of ['Newton', 'Tampines', 'Bukit Panjang']) assert.equal(at(s, s + ' MRT Station').gates, true, s);
  for (const s of ['Bishan', 'Little India', 'Woodlands', 'Outram Park']) assert.equal(at(s, s).gates, false, s);
  assert.equal(at('Bencoolen', 'Bras Basah'), null); assert.equal(Trip.changeTo([T('A', 'X', 'Bugis', '', EW, EW), W(EW, DT), { ...T('15', 'Bugis', 'Y', '', DT, STEV), vehicle: 'BUS' }], 2), null);
});
test('changing trains goes straight to the next train, by location or by tap, and never points along the street', () => {
  const f = Trip.follow(CHANGE, { now: 0 }); let t = 0; assert.equal(f.view(t).kind, 'walk');
  for (let i = 0; i < 4; i++) f.fix(TAMP, 10, t += 3000); assert.equal(f.leg, 1); assert.equal(f.view(t).change, null);
  f.rail.at(0, t); t += 25 * 60000; const seen = new Set(); for (let i = 0; i < 8; i++) { f.fix(EW, 20, t += 3000); seen.add(f.view(t).kind); }
  assert.deepEqual([...seen], ['train']); assert.equal(f.leg, 3); assert.deepEqual(f.view(t).change, { station: 'Bugis', gates: false }); assert.equal(f.view(t).rail.state, 'board');
  const g = Trip.follow(CHANGE, { now: 0 }); g.tap(1000); assert.equal(g.leg, 1); g.tap(1500); assert.equal(g.leg, 1); g.rail.at(0, 1500); g.tap(2000); assert.equal(g.leg, 3); g.rail.at(0, 2500); g.tap(3000); assert.equal(g.leg, 4); assert.equal(g.view(3000).kind, 'walk');
  // A trip saved by the last version, on the walk that is no longer shown.
  assert.equal(Trip.follow(CHANGE, { now: 0, back: { leg: 2, auto: true, aboard: false, missed: false, rail: null, ride: null } }).leg, 3);
  // Standing in the station, the street guide looks at the walks that are really outdoors.
  assert.notEqual(Trip.guide(CHANGE, EW, 'home').name, 'Bugis');
});
test('a trip that starts at a station begins with the train, not the first walk after it', () => assert.equal(Trip.follow({ legs: CHANGE.legs.slice(1) }, { now: 0 }).leg, 0));
test('a stray location while queuing does not start the count, but really moving along the line does', () => {
  const l = leg('Bugis', 'Stevens', 4, 9), list = Trip.railStops(l), fresh = () => Trip.rail(l, list, 0), [bugis, rochor, india] = list.map(s => s.at);
  let r = fresh(); for (let i = 1; i < 30; i++) r.fix(india, 60, i * 5000); assert.equal(r.view(150000).state, 'board', 'a rough one, however long');
  r = fresh(); r.fix(india, 20, 1000); r.fix(india, 20, 4000); r.fix(india, 20, 7000); assert.equal(r.view(7000).state, 'board', 'a sharp one, but short');
  r = fresh(); for (let i = 1; i < 30; i++) r.fix(i % 3 ? india : bugis, 20, i * 5000); assert.equal(r.view(150000).state, 'board', 'jumping there and back');
  r = fresh(); r.fix(india, 80, 1000); r.fix(rochor, 80, 40000); assert.equal(r.view(40000).state, 'board', 'the wrong way round');
  r = fresh(); r.fix(rochor, 80, 1000); r.fix(india, 80, 100000); assert.equal(r.view(100000).left, 2); assert.ok(r.view(100000).self);
  r = fresh(); for (let i = 0; i < 5; i++) r.fix(rochor, 20, 1000 + i * 5000); assert.equal(r.view(21000).left, 3);
  r.at(1, 22000); assert.ok(!r.view(22000).self); r.fix(india, 60, 60000); r.fix(india, 60, 65000); assert.equal(r.view(65000).left, 2);
});
test('"Not on the train yet" goes back to waiting, and the next tap starts afresh', () => {
  const l = leg('Bugis', 'Stevens', 4, 9), list = Trip.railStops(l), r = Trip.rail(l, list, 0);
  r.at(0, 0); assert.notEqual(r.view(4 * 60000).left, 4); r.wait(); assert.equal(r.view(4 * 60000).state, 'board'); assert.equal(r.view(30 * 60000).state, 'board');
  const kept = Trip.rail(l, list, 0); kept.back(JSON.parse(JSON.stringify(r.save()))); assert.equal(kept.view(1).state, 'board');
  r.at(0, 30 * 60000); assert.equal(r.view(30 * 60000).left, 4);
});
test('the direction is the end of the line on the signs, also after a line has grown', () => {
  const eve = Date.parse('2026-12-25T19:00:00+08:00'), day = Date.parse('2026-12-26T06:00:00+08:00'), to = (line, headsign, now, vehicle = 'TRAIN') => Trip.towards({ line, headsign, vehicle }, now);
  for (const line of ['TE', 'TE Line', 'Thomson-East Coast Line']) assert.equal(to(line, 'Bayshore', eve), 'Sungei Bedok', line);
  assert.equal(to('TE', 'Bayshore MRT Station', eve), 'Sungei Bedok'); assert.equal(to('DT', 'Expo', eve), 'Expo'); assert.equal(to('DT', 'Expo', day), 'Sungei Bedok');
  assert.equal(to('TE', 'Woodlands North', day), 'Woodlands North'); assert.equal(to('DT', 'Bukit Panjang', day), 'Bukit Panjang'); assert.equal(to('EW', 'Expo', day), 'Expo'); assert.equal(to('14', 'Bayshore', day, 'BUS'), 'Bayshore'); assert.equal(to('TE', '', day), '');
});
test('the time you reach your station follows the count, and moves when you correct it', () => {
  const l = leg('Bugis', 'Stevens', 4, 9), r = Trip.rail(l, Trip.railStops(l), 0);
  assert.equal(Math.round(r.takes), 540); assert.equal(r.view(0).reach, undefined);
  r.at(0, 1000); assert.equal(Math.round(r.view(2000).reach / 1000), 541); assert.equal(r.view(200000).reach, r.view(2000).reach);
  const before = r.view(2000).reach; r.at(1, 400000); assert.ok(r.view(400000).reach > before && r.view(400000).reach < 400000 + 540000);
});
test('waiting for a train has no "I got off" button until it leaves', () => {
  const f = Trip.follow(CHANGE, { now: 0 }); f.tap(1000); assert.equal(f.view(1000).rail.state, 'board'); assert.equal(f.view(1000).button, null);
  f.rail.at(0, 2000); assert.equal(f.view(3000).button.kind, 'off'); f.rail.wait(); assert.equal(f.view(4000).button, null);
});

test('a count that has fallen behind catches up from a sharp location between two stations', () => {
  const r = ride(), mid = [0, 1].map(k => (r.list[3].at[k] + r.list[4].at[k]) / 2);
  r.at(0, 0);
  r.fix(mid, 20, 1000); assert.equal(r.view(1000).left, 10, 'once is not enough');
  r.fix(mid, 20, 4000); assert.equal(r.view(4000).left, 7);
  const rough = ride(); rough.at(0, 0);
  rough.fix(mid, 90, 1000); rough.fix(mid, 90, 4000); assert.equal(rough.view(4000).left, 10, 'a rough one is ignored');
});

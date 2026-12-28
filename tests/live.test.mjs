import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/peak.js'; import '../public/live.js';
const M = 6e4, now = Date.parse('2026-12-21T06:00:00Z'); // Monday 14:00, off-peak
const walk = m => ({ mode: 'WALK', seconds: m * 60 });
const ride = (vehicle, line, from, dep, arr) => ({ mode: 'TRANSIT', vehicle, line, from, fromPoint: [1.3, 103.8], headsign: 'X', departMs: now + dep * M, arriveMs: now + arr * M });
const at = (m, load = 'SEA') => ({ at: now + m * M, load, tracked: true });
const legs = [walk(5), ride('BUS', '53', 'Stop', 6, 20), walk(2), ride('TRAIN', 'EW', 'Bugis', 25, 40), ride('BUS', '7', 'Other', 45, 50)];

test('asks about buses and trains, keeping their place in the trip', () => {
  assert.deepEqual(Trip.liveAsk({ legs }).map(x => [x.leg, x.ask.kind]), [[1, 'bus'], [3, 'train'], [4, 'bus']]);
});
test('picks the first bus you can walk to, with minutes rounded down', () => {
  const b = Trip.busTimes(legs, 1, { next: [at(3.9), at(9.9), at(20)] }, now);
  assert.deepEqual(b.buses.map(x => x.min), [3, 9, 20]);
  assert.equal(b.pick.min, 9); assert.equal(b.state, 'ok');
});
test('buses you cannot use are called missed or too early, and gone ones are dropped', () => {
  assert.equal(Trip.busTimes(legs, 1, { next: [at(2)] }, now).state, 'missed');
  assert.equal(Trip.busTimes(legs, 4, { next: [at(2), at(30)] }, now).state, 'early');
  assert.equal(Trip.busTimes(legs, 1, { next: [at(-2)] }, now).state, 'none');
  assert.equal(Trip.busTimes(legs, 1, null, now).state, 'unknown');
});
test('a route card shows the first bus you can catch, only when it is your first ride', () => {
  const next = (l, r) => Trip.nextBus({ legs: l }, r, now), b = [at(3.9), { ...at(9.9), tracked: false }];
  assert.deepEqual(next(legs, { 1: { next: b } }), { line: '53', min: 9, tracked: false, later: [] });
  assert.deepEqual(next(legs, { 1: { next: [at(2), at(9), at(20), { ...at(34), tracked: false }] } }).later, [{ min: 20, tracked: true }, { min: 34, tracked: false }]);
  assert.equal(next(legs.slice(2), { 1: { next: [at(5)] }, 2: { next: [at(60)] } }), null); // train first
  assert.equal(next(legs, { 1: { next: [at(2)] } }), null); // gone before you get there
  assert.equal(next(legs, { 1: { next: b, mixed: true } }), null); // could be the other way
  for (const r of [null, {}, { 1: null }]) assert.equal(next(legs, r), null);
  assert.equal(next([walk(5)], {}), null);
});
test('during a trip the card shows the next bus due, as part of the walk may be done', () => {
  const rides = { 1: { next: [at(2), at(9)] } };
  assert.equal(Trip.nextBus({ legs }, rides, now).min, 9);
  assert.equal(Trip.nextBus({ legs }, rides, now, true).min, 2);
});
test('walking goes first only when it gets you there about as soon, counting the wait for the bus', () => {
  const list = [{ legs: [walk(3), ride('BUS', '190', 'Stop', 5, 10)], arriveMs: now + 10 * M }];
  const place = (mins, next) => Trip.walkPlace({ arriveMs: now + mins * M }, list, { 0: next && { next } }, now);
  assert.deepEqual(place(15, [at(5)]), { at: 0, sooner: false });
  assert.deepEqual(place(16, [at(5)]), { at: 1, sooner: false });
  assert.deepEqual(place(20, [at(30)]), { at: 0, sooner: true }); // the bus is far off
  assert.deepEqual(place(12, null), { at: 1, sooner: false }); // no live time to compare with
});
test('crowd level comes from LTA first', () => {
  const c = Trip.crowd({ legs }, { 1: { next: [at(3, 'LSD'), at(9, 'SEA')] }, 3: { level: 'm', live: false, busy: [[1, 2]] }, 4: { next: [] } }, now);
  assert.deepEqual(c.rows.map(r => [r.level, r.source]), [['l', 'live'], ['m', 'forecast'], [null, 'usual']]);
  assert.equal(c.level, 'm');
});
test('missing data is never called quiet', () => {
  assert.equal(Trip.crowd({ legs }, null, now).level, 'off');
  assert.equal(Trip.crowd({ legs }, { 3: { level: 'l', live: true } }, now).level, 'part');
  const peak = legs.map(l => (l.departMs ? { ...l, departMs: l.departMs + 240 * M, arriveMs: l.arriveMs + 240 * M } : l));
  assert.equal(Trip.crowd({ legs: peak }, null, now).level, 'likely');
  assert.equal(Trip.crowd({ legs: peak }, { 3: { level: 'h', live: false } }, now).level, 'h');
});

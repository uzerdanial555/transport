import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/stations.js';
import { readFileSync } from 'node:fs';
import { check, exitsOf } from '../scripts/exits.mjs';
import { unknown } from '../scripts/new-stations.mjs';

// Made-up positions around one station: the walk heads north, then east.
const rows = [['Exit 1', 1.3005, 103.8], ['Exit 2', 1.2995, 103.8], ['Exit 3', 1.3005, 103.80008]];
const path = [[1.3, 103.8], [1.3005, 103.8], [1.3005, 103.803]];

test('takes the exit the walk goes out through, the nearer of two close ones', () => {
  assert.equal(Trip.exitFor(rows.slice(0, 2), path), 'Exit 1');
  assert.equal(Trip.exitFor(rows, path), 'Exit 3');
});
test('says nothing rather than guess', () => {
  assert.equal(Trip.exitFor([['Exit 9', 1.31, 103.81]], path), '');
  assert.equal(Trip.exitFor(undefined, path), '');
  assert.equal(Trip.exitFor(rows, []), '');
});
test('only for a walk that follows a train', () => {
  const legs = [{ mode: 'TRANSIT', vehicle: 'TRAIN', to: 'Somewhere' }, { mode: 'WALK', points: path }];
  assert.equal(Trip.exitAt({ SOMEWHERE: rows }, legs, 1), 'Exit 3');
  assert.equal(Trip.exitAt({ SOMEWHERE: rows }, [{ ...legs[0], vehicle: 'BUS' }, legs[1]], 1), '');
  assert.equal(Trip.exitAt(null, legs, 1), '');
});
test('reads the LTA file into one list for each station', () => {
  const f = (s, e, lng, lat) => ({ properties: { STATION_NA: s, EXIT_CODE: e }, geometry: { coordinates: [lng, lat, 0] } });
  assert.deepEqual(exitsOf({ features: [f('SOMEWHERE MRT STATION', 'Exit A', 103.8, 1.3), f('SOMEWHERE MRT STATION', 'Exit A', 103.8, 1.3), f('', 'Exit 1', 103.8, 1.3), f('X MRT STATION', 'Exit 1', 0, 0)] }), { SOMEWHERE: [['Exit A', 1.3, 103.8]] });
});
test('a short download never replaces the list', () => {
  const now = JSON.parse(readFileSync(new URL('../public/icons/exits.json', import.meta.url)));
  assert.equal(check(now, now), now);
  assert.throws(() => check({}, now), /Refusing/);
  assert.throws(() => check(Object.fromEntries(Object.entries(now).slice(0, 160)), now), /Refusing/);
});
test('names a station the app does not have', () => {
  assert.deepEqual(unknown({ BUGIS: [], 'SUNGEI BEDOK': [], 'MARINA SOUTH': [], 'MADE UP CENTRAL': [] }), ['MADE UP CENTRAL']);
});

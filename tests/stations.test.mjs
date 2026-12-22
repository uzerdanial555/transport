import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/stations.js';
import { STATIONS } from '../lib/stations.js';
const NOW = Date.parse('2026-12-22T12:00:00+08:00'), names = (q, mine = [], now = NOW) => Trip.suggest(q, mine, now).map(x => x.label);

test('every station LTA lists can be suggested, once', () => {
  const have = Trip.stations(NOW).map(s => s.name); assert.equal(new Set(have).size, have.length);
  for (const n of Object.values(STATIONS)) assert.ok(have.includes(n), n);
});
test('typing the start of a name finds it first', () => {
  for (const [q, want] of [['bis', 'Bishan MRT'], ['Bugis', 'Bugis MRT'], ['bugis mrt', 'Bugis MRT'], ['bugis mrt station', 'Bugis MRT'], ['harbour f', 'HarbourFront MRT'], ['dhobyg', 'Dhoby Ghaut MRT'], ['one north', 'one-north MRT'], ['fajar', 'Fajar LRT'], ['lebar', 'Paya Lebar MRT'], ['amk', 'Ang Mo Kio MRT'], ['keppel', 'Keppel MRT']])
    assert.equal(names(q)[0], want, q);
});
test('small spelling slips still work', () => {
  assert.equal(names('payar lebar')[0], 'Paya Lebar MRT'); assert.equal(names('tampinse')[0], 'Tampines MRT'); assert.equal(names('serangon')[0], 'Serangoon MRT');
});
test('short lists, and nothing for blanks, postal codes or other places', () => {
  assert.ok(names('b').length <= 6); for (const q of ['', '  ', '238801', 'zzzz', 'mrt station']) assert.deepEqual(names(q), [], q);
});
test('own places come first and are not doubled', () => {
  assert.equal(names('bu', ['Burger place'])[0], 'Burger place'); assert.equal(names('bugis', ['Bugis MRT']).filter(x => x === 'Bugis MRT').length, 1);
});
test('stations opening on 26 December 2026 wait for the day', () => {
  assert.ok(!names('xilin').includes('Xilin MRT')); assert.equal(names('xilin', [], Date.parse('2026-12-26T00:01:00+08:00'))[0], 'Xilin MRT');
});

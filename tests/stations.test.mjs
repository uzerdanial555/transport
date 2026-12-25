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

// ---- Malls, schools and other places.
import { readFileSync } from 'node:fs';
const ROWS = JSON.parse(readFileSync(new URL('../public/icons/places.json', import.meta.url))).places, PLACES = Trip.readPlaces(ROWS);
const spots = (q, mine = []) => Trip.suggest(q, mine, NOW, 6, PLACES), first = q => spots(q)[0]?.label;
test('places are found by name, by words in any order, by nickname and with a small slip', () => {
  for (const q of ['somerset 313', '313 somerset', '313@somerset', '313']) assert.equal(first(q), '313@Somerset', q);
  for (const [q, want] of [['vivo', 'VivoCity'], ['vivocty', 'VivoCity'], ['mbs', 'Marina Bay Sands'], ['nus', 'National University of Singapore'], ['sgh', 'Singapore General Hospital'], ['ion orch', 'ION Orchard'], ['tampines mall', 'Tampines Mall'], ['mustafa', 'Mustafa Centre']]) assert.equal(first(q), want, q);
});
test('stations stay on top, with room left for places', () => {
  for (const q of ['somerset', 'bishan', 'tampines']) { const r = spots(q); assert.match(r[0].label, /MRT$/, q); assert.ok(r.filter(x => x.place).length >= 2, q); assert.ok(r.length <= 6); }
  assert.ok(spots('somerset').some(x => x.label === '313@Somerset'));
  for (const q of ['', 'v', '238801', '53239', 'zzzzzz']) assert.ok(!spots(q).some(x => x.place), q);
});
test('the list is clean: one of each name, inside Singapore, no names shared with a station', () => {
  assert.ok(ROWS.length > 5000); assert.equal(new Set(ROWS.map(r => r[0].toLowerCase())).size, ROWS.length);
  const names = new Set(Trip.stations(Infinity).map(s => s.name.toLowerCase()));
  for (const [n, lat, lng, w] of ROWS) { assert.ok(lat > 1.15 && lat < 1.49 && lng > 103.58 && lng < 104.1, n); assert.ok(w >= 0 && w <= 3); assert.ok(w === 0 || n === 'Gardens by the Bay' || !names.has(n.toLowerCase()), n); }
  assert.equal(Trip.nearStation(PLACES.find(p => p.label === '313@Somerset').at, NOW).name, 'Somerset MRT');
});

// ---- Streets and HDB blocks.
const ROADS = JSON.parse(readFileSync(new URL('../public/icons/streets.json', import.meta.url))).streets, STREETS = Trip.readStreets(ROADS);
const roads = (q, mine = []) => Trip.suggest(q, mine, NOW, 6, PLACES, STREETS), top = q => roads(q)[0]?.label;
test('streets are found in full, shortened and with a small slip', () => {
  for (const [q, want] of [['tampines st 11', 'Tampines Street 11'], ['amk ave 10', 'Ang Mo Kio Avenue 10'], ['orchard rd', 'Orchard Road'], ['haji lane', 'Haji Lane'], ['jln besar', 'Jalan Besar'], ['tampnes st 11', 'Tampines Street 11'], ['pasir ris dr 3', 'Pasir Ris Drive 3']]) assert.equal(top(q), want, q);
  assert.ok(roads('orchard').some(x => x.street));
});
test('HDB blocks are found however they are written, with a position', () => {
  for (const q of ['406 ang mo kio', 'blk 406 amk ave 10', '406 AMK Ave 10', 'ang mo kio ave 10 blk 406', 'Block 406 Ang Mo Kio #05-12']) assert.equal(top(q), 'Blk 406 Ang Mo Kio Avenue 10', q);
  const at = Trip.spotOf('Blk 406 Ang Mo Kio Avenue 10', PLACES, STREETS); assert.ok(Math.abs(at[0] - 1.362) < .003 && Math.abs(at[1] - 103.854) < .004, at.join());
  assert.equal(top('441b clementi ave 3'), 'Blk 441B Clementi Avenue 3'); assert.equal(Trip.spotOf('Blk 441B Clementi Avenue 3', PLACES, STREETS), null);
  assert.ok(!roads('9999 ang mo kio ave 10').some(x => /^Blk/.test(x.label)));
});
test('streets do not push out stations, places or favourites', () => {
  assert.equal(top('somerset 313'), '313@Somerset'); assert.equal(top('jalan besar'), 'Jalan Besar MRT'); assert.equal(top('tampines'), 'Tampines MRT'); assert.equal(top('clementi mall'), 'The Clementi Mall');
  assert.equal(roads('orchard road', ['Orchard road office'])[0].label, 'Orchard road office');
  for (const q of ['', 'o', '406', '238801', '53239', 'zzzzzz']) assert.ok(!roads(q).some(x => x.street), q);
  assert.equal(Trip.spotOf('313@somerset', PLACES, STREETS)[0], 1.301); assert.equal(Trip.spotOf('nowhere at all', PLACES, STREETS), null);
});
test('the street list is clean: one of each, inside Singapore, every block near its street', () => {
  assert.ok(ROADS.length > 3500); assert.equal(new Set(ROADS.map(r => r[0].toLowerCase())).size, ROADS.length); let blocks = 0, placed = 0;
  for (const [n, lat, lng, , list] of ROADS) {
    assert.ok(!lat && !lng || lat > 1.15 && lat < 1.48 && lng > 103.6 && lng < 104.1, n);
    for (const b of list?.split(',') ?? []) { assert.match(b, /^[0-9A-Z]+( -?\d+ -?\d+)?$/, n); blocks++; if (b.includes(' ')) placed++; }
  }
  assert.ok(blocks > 13000 && placed / blocks > .9, placed + '/' + blocks);
});

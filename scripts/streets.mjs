// Makes public/icons/streets.json, the streets and HDB blocks offered while typing: node scripts/streets.mjs overpass.json hdb.json [hdb.json ...]
// overpass.json answers the query in scripts/streets.txt. The hdb files are pages of "HDB Property Information" from data.gov.sg (d_17f5382f26140b1fdae0ba2ef6239d2f), 5000 rows each.
// HDB says which blocks exist, OpenStreetMap says where they are.
import { readFile, writeFile } from 'node:fs/promises';
import '../public/trip.js'; import '../public/stations.js';

const read = async f => JSON.parse(await readFile(f, 'utf8')), [osm, ...hdb] = process.argv.slice(2);
const { elements } = await read(osm), blocks = (await Promise.all(hdb.map(read))).flatMap(d => d.result.records);
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 111290), key = s => Trip.streetWords(s).join(' ');
const tidy = s => s.normalize('NFKC').replace(/\s+/g, ' ').trim(), mid = l => { const m = i => l.reduce((n, p) => n + p[i], 0) / l.length, c = [m(0), m(1)]; return l.reduce((a, b) => metres(b, c) < metres(a, c) ? b : a); };
const roads = new Map(), homes = new Map();
for (const { tags: t, center: c } of elements) {
  if (!c) continue; const at = [c.lat, c.lon];
  if (!t.highway) { for (const n of t['addr:housenumber'].split(/[;,]/)) homes.set(tidy(n).toUpperCase() + '|' + key(t['addr:street']), at); continue; }
  const name = tidy(t['name:en'] ?? t.name).replace(/^Lor /, 'Lorong ').replace(/^St\.? /, 'Saint ');
  // Not streets people go to: checkpoints, ramps, shops and squares drawn as footpaths, and names that aren't in English letters.
  if (name.length < 5 || !/^[\x20-\x7e’]+$/.test(name) || /checkpoint|causeway|flyover|viaduct|underpass|tunnel|bridge|plaza|\bshop\b|entrance|\bexit\b|zone|forecourt|function|expressway|convention|catchment|[()]/i.test(name)) continue;
  if (t.highway === 'pedestrian' && !/ (Street|Road|Walk|Lane|Place|Quay|Avenue|Drive|Link|Terrace|Boulevard)( \d+)?$/.test(name)) continue;
  const r = roads.get(key(name)) ?? { name, spots: [], blocks: new Map() }; r.spots.push(at); roads.set(key(name), r);
}
// HDB writes "ANG MO KIO AVE 10".
const full = s => Trip.streetWords(s).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
let placed = 0;
for (const b of blocks) {
  const k = key(b.street), r = roads.get(k) ?? { name: full(b.street), spots: [], blocks: new Map() }, n = b.blk_no.trim().toUpperCase(), at = homes.get(n + '|' + k) ?? null;
  roads.set(k, r); r.blocks.set(n, at); if (at) { placed++; if (!r.drawn && !r.spots.length) r.found = [...(r.found ?? []), at]; }
}
const order = new Intl.Collator('en', { numeric: true }).compare, rows = [];
for (const r of roads.values()) {
  const spots = r.spots.length ? r.spots : r.found ?? [], at = spots.length ? mid(spots) : null, far = at ? Math.max(...spots.map(p => metres(p, at))) : 0;
  // A block is written as its number and its steps of 0.0001 degrees from the street's own position. Just the number when nobody has drawn it yet, or when the drawing is clearly somewhere else.
  const list = [...r.blocks].sort((a, b) => order(a[0], b[0])).map(([n, p]) => p && at && metres(p, at) < far + 1500 ? `${n} ${Math.round((p[0] - at[0]) * 1e4)} ${Math.round((p[1] - at[1]) * 1e4)}` : n).join(',');
  // [name, lat, lng, 1 = too long for one spot to say much, blocks]
  rows.push([r.name, ...(at ? at.map(x => +x.toFixed(4)) : [0, 0]), far > 900 ? 1 : 0, ...(list ? [list] : [])]);
}
rows.sort((a, b) => order(a[0], b[0]));
await writeFile(new URL('../public/icons/streets.json', import.meta.url), '{"streets":[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]}\n');
console.log(rows.length, 'streets,', rows.filter(r => r[3]).length, 'long,', rows.filter(r => !r[1]).length, 'without a position,', blocks.length, 'blocks,', placed, 'placed');

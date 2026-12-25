// Makes public/icons/places.json, the places offered while typing, from OpenStreetMap: node scripts/places.mjs overpass.json
// The file is the answer from https://overpass-api.de/api/interpreter to the query in scripts/places.txt.
import { readFile, writeFile } from 'node:fs/promises';
import '../public/trip.js'; import '../public/stations.js';

const { elements } = JSON.parse(await readFile(process.argv[2], 'utf8'));
const tidy = s => s.normalize('NFKC').replace(/\s+/g, ' ').trim(), key = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '');
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 111290);
// How likely someone is going there. It settles which of two equally good matches comes first.
const weight = t => t.shop === 'mall' || t.aeroway || /^(university|hospital)$/.test(t.amenity) || /^(attraction|zoo|theme_park|museum)$/.test(t.tourism) || t.place === 'island' ? 0
  : t.shop || t.amenity || t.tourism || t.leisure || t.natural ? 1 : /^(residential|apartments)$/.test(t.building ?? t.landuse) ? 3 : 2;
// What people type that OpenStreetMap doesn't say.
const NICK = { 'Marina Bay Sands': 'MBS', 'Gardens by the Bay': 'GBTB', 'Plaza Singapura': 'Plaza Sing', "KK Women's and Children's Hospital": 'KKH', 'Changi Airport Terminal 1': 'T1', 'Changi Airport Terminal 2': 'T2', 'Changi Airport Terminal 3': 'T3', 'Changi Airport Terminal 4': 'T4', 'Bugis Junction': 'BJ' };
const stations = new Set(Trip.stations(Infinity).map(s => key(s.name)));
const all = [];
for (const e of elements) {
  const t = e.tags, name = tidy(t['name:en'] ?? t.name), at = e.center ? [e.center.lat, e.center.lon] : [e.lat, e.lon];
  // Block numbers, car parks, stations and shelters are found in other ways, or aren't places to go.
  if (!/[a-z]{3}/i.test(name) || name.length > 60 || /[^\x20-\x7eÀ-ɏ’–]/.test(name)) continue;
  if (/^(blk|block|tower|wing|level|phase|car ?park|carpark|multi-?storey|substation|guard ?house|bin cent|toilet|lobby|zone|entrance|exit|building|hall|house|canteen|playground|fitness)\b[\s\da-z]{0,4}$|car ?park$|substation|\b[ML]RT\b|bus stop|\bvoid deck/i.test(name)) continue;
  // Zoo animals, factories and company names, places not open yet, and names that are already a station, unless they are a sight. Nowhere east of 104.1: only a lighthouse at sea.
  if (t.attraction === 'animal' || t.zoo || t.building === 'industrial' || /\bPte\b|\bLtd\b|Terminal 5|^link\b/i.test(name) || t.proposed || t.construction || (stations.has(key(name)) && weight(t) && !NICK[name]) || at[1] > 104.1) continue;
  if (/^(private|no)$/.test(t.access) && t.leisure) continue;
  const also = [NICK[name], t.short_name, t.alt_name, t.old_name, t['name:en'] && t.name].filter(Boolean).flatMap(x => x.split(';')).map(tidy).filter(x => x.length > 1 && x.length < 40 && /^[\x20-\x7e]+$/.test(x) && key(x) !== key(name));
  all.push({ name, at, w: weight(t), also: [...new Set(also)], size: e.type === 'node' ? 0 : 1 });
}
// The same place is often drawn several times: as a point, a building and a site.
const by = new Map();
for (const p of all) { const k = key(p.name); (by.get(k) ?? by.set(k, []).get(k)).push(p); }
const out = [];
for (const list of by.values()) {
  const spots = [];
  for (const p of list.sort((a, b) => a.w - b.w || b.size - a.size)) { const same = spots.find(s => metres(s.at, p.at) < 600); if (same) same.also = [...new Set([...same.also, ...p.also])]; else spots.push(p); }
  // A name found in many places says too little by itself.
  if (spots.length > 4) continue;
  const areas = spots.map(p => Trip.nearStation(p.at, Date.now()).name.replace(/ [ML]RT$/, ''));
  if (new Set(areas).size < areas.length) spots.length = 1;
  spots.forEach((p, i) => out.push({ ...p, name: spots.length > 1 ? `${p.name} (${areas[i]})` : p.name }));
}
const said = new Set(), once = out.sort((a, b) => a.w - b.w || (a.name < b.name ? -1 : 1)).filter(p => !said.has(key(p.name)) && said.add(key(p.name)));
// [name, lat, lng, how likely 0-3, other names]
const rows = once.map(p => [p.name, +p.at[0].toFixed(4), +p.at[1].toFixed(4), p.w, ...(p.also.length ? [p.also.join('|')] : [])]);
await writeFile(new URL('../public/icons/places.json', import.meta.url), '{"places":[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]}\n');
console.log(rows.length, 'places', [0, 1, 2, 3].map(w => rows.filter(r => r[3] === w).length));

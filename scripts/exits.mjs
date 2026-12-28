// Makes public/icons/exits.json from LTA's "MRT Station Exit" GeoJSON (data.gov.sg, Singapore Open Data Licence).
// node scripts/exits.mjs            downloads the latest
// node scripts/exits.mjs <file>     reads one you already have
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function exitsOf(geo) {
  const out = {};
  for (const f of geo.features ?? []) {
    const p = f.properties ?? {}, [lng, lat] = f.geometry?.coordinates ?? [];
    const name = String(p.STATION_NA ?? '').toUpperCase().replace(/\s+(MRT|LRT)( STATION)?.*$/, '').trim();
    const code = String(p.EXIT_CODE ?? '').trim();
    if (!name || !/^exit [a-z0-9]{1,3}$/i.test(code) || !(lat > 1.1 && lat < 1.5 && lng > 103.5 && lng < 104.1)) continue;
    const row = [code.replace(/^exit/i, 'Exit').replace(/[a-z]$/, c => c.toUpperCase()), +lat.toFixed(5), +lng.toFixed(5)];
    if (!(out[name] ??= []).some(x => x.join() === row.join())) out[name].push(row);
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

// A short or broken download must never replace a good list. Stations and exits only get added, give or take a few closures.
export function check(next, old) {
  const count = x => [Object.keys(x).length, Object.values(x).flat().length], [s, e] = count(next), [s0, e0] = count(old);
  if (s < 150 || e < 500 || s < s0 * 0.95 || e < e0 * 0.95) throw new Error(`Refusing the new list: ${s} stations and ${e} exits, against ${s0} and ${e0} now.`);
  return next;
}

const DATASET = 'https://api-open.data.gov.sg/v1/public/api/datasets/d_b39d3a0871985372d7e1637193335da5/poll-download';
const json = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`); return r.json(); };

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = new URL('../public/icons/exits.json', import.meta.url);
  const geo = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : await json((await json(DATASET)).data.url);
  const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, out = check(exitsOf(geo), old), text = JSON.stringify(out);
  const changed = !existsSync(file) || readFileSync(file, 'utf8') !== text;
  if (changed) writeFileSync(file, text);
  console.log(`${Object.keys(out).length} stations, ${Object.values(out).flat().length} exits, ${changed ? 'updated' : 'no change'}`);
}

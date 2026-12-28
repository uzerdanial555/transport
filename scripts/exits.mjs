// Makes public/icons/exits.json from LTA's "MRT Station Exit" GeoJSON (data.gov.sg, Singapore Open Data Licence).
// node scripts/exits.mjs <downloaded.geojson>
import { readFileSync, writeFileSync } from 'node:fs';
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

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = exitsOf(JSON.parse(readFileSync(process.argv[2], 'utf8')));
  writeFileSync(new URL('../public/icons/exits.json', import.meta.url), JSON.stringify(out));
  console.log(`${Object.keys(out).length} stations, ${Object.values(out).flat().length} exits`);
}

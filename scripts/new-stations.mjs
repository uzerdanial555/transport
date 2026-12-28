// Fails, naming them, when LTA's exit list has a station the app doesn't know. The monthly Claude check runs this.
// The exit list has no line or order, so a new station has to be added to public/stations.js by hand.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import '../public/trip.js';
import '../public/stations.js';

// In LTA's list but not open to passengers.
const CLOSED = ['MARINA SOUTH'];
const tight = s => String(s).toUpperCase().replace(/\s+(MRT|LRT)$/, '').replace(/[^A-Z0-9]/g, '');
export function unknown(exits) {
  // A year ahead, so stations the app already holds for their opening day count as known.
  const have = new Set([...Trip.stations(Date.now() + 366 * 864e5).map(s => tight(s.label)), ...CLOSED.map(tight)]);
  return Object.keys(exits).filter(name => !have.has(tight(name)));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const names = unknown(JSON.parse(readFileSync(new URL('../public/icons/exits.json', import.meta.url), 'utf8')));
  if (names.length) { console.error(`New in LTA's list, add to public/stations.js: ${names.join(', ')}`); process.exit(1); }
  console.log('Every station in the exit list is in the app.');
}

// Names the version in public/sw.js after the files it saves, so phones fetch the new version exactly when something changed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const at = f => new URL('../public/' + f, import.meta.url);
const name = files => { const h = createHash('sha256'); for (const f of files) h.update(readFileSync(at(f))); return h.digest('hex').slice(0, 12); };
export const shellOf = sw => JSON.parse(sw.match(/const SHELL = (\[.*?\]);/s)[1].replaceAll("'", '"'));
// The Plan page's scripts, joined into one file so a phone makes one request instead of ten. Edit the separate files, never this one.
const PLAN = ['trip', 'peak', 'stations', 'stops', 'live', 'walk', 'remind', 'sun', 'sky', 'map', 'app'];
export const plan = () => '// Made by `npm run stamp` from the separate files. Edit those, not this.\n' + PLAN.map(f => `// ---- ${f}.js\n` + readFileSync(at(f + '.js'), 'utf8').trim() + '\n;').join('\n') + '\n';
export const stamped = sw => sw
  .replace(/VERSION = 'app-\w+'/, `VERSION = 'app-${name(shellOf(sw).map(p => (p === '/' ? 'index.html' : p.slice(1))))}'`)
  .replace(/STREETS = 'streets-\w+'/, `STREETS = 'streets-${name(['streets-main.json', 'streets-small.json', 'icons/places.json', 'icons/streets.json', 'icons/exits.json'])}'`);
if (import.meta.url === pathToFileURL(process.argv[1]).href) { writeFileSync(at('icons/plan.js'), plan()); const sw = readFileSync(at('sw.js'), 'utf8'); writeFileSync(at('sw.js'), stamped(sw)); console.log(stamped(sw).match(/app-\w+/)[0]); }

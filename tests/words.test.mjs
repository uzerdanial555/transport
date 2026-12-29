import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const code = read('icons/words.js'), rows = code.match(/WORDS=`\n([^`]*)\n`/)[1].split('\n').map(l => l.split('|'));
const Shell = { lang: 'en' }; new Function('Shell', code)(Shell);
const to = (lang, s) => { Shell.lang = lang; return Shell.t(s); };

test('every line has all three languages, each once, with the same blanks', () => {
  const seen = new Set();
  for (const r of rows) {
    assert.equal(r.length, 4, r[0]); assert.ok(r.every(x => x.trim()), r[0]); assert.ok(!seen.has(r[0]), 'twice: ' + r[0]); seen.add(r[0]);
    const n = (r[0].match(/\{[nh]?\}/g) ?? []).length, want = Array.from({ length: n }, (_, i) => `{${i + 1}}`);
    for (const t of r.slice(1)) assert.deepEqual([...new Set(t.match(/\{\d\}/g) ?? [])].sort(), want, r[0]);
  }
});
test('each language is in its own letters', () => { for (const [en, zh, , ta] of rows) { if (/PM2\.5/.test(en) || /^\{/.test(en)) continue; assert.match(zh, /[\u4e00-\u9fff]/, en); if (en !== 'on.') assert.match(ta, /[\u0b80-\u0bff]/, en); } });
test('English is left alone, and so is anything without a translation', () => {
  assert.equal(to('en', 'Find route'), 'Find route'); assert.equal(to('zh', 'Paya Lebar'), 'Paya Lebar'); assert.equal(to('ta', '08:30'), '08:30');
  assert.equal(to('ms', 'Blk 5, Tampines St 11'), 'Blk 5, Tampines St 11');
});
test('names and numbers land in the right place', () => {
  assert.equal(to('zh', 'Get off at Bugis, 08:42'), '08:42在Bugis下车'); assert.equal(to('ms', '1 stop to go'), '1 hentian lagi'); assert.equal(to('ms', '12 stops to go'), '12 hentian lagi');
  assert.equal(to('ms', 'Walk 1 h 5 min'), 'Jalan kaki 1 jam 5 min'); assert.equal(to('zh', ' Next: Bugis. Get off at Expo. '), ' 下一站：Bugis。在Expo下车。 ');
});
test('a full stop in a name does not end the sentence', () => assert.equal(to('ms', 'Next: St. Andrew’s Village. Get off at Opp St. Joseph’s.'), 'Seterusnya: St. Andrew’s Village. Turun di Opp St. Joseph’s.'));
test('long mixed lines are put together piece by piece', () => {
  assert.equal(to('zh', 'Best match, Fastest · No changes · 08:10 to 08:50 · 6 min walking'), '最佳选择, 最快 · 不用换乘 · 08:10至08:50 · 步行6分钟');
  assert.equal(to('ms', 'Towards Tuas Link. 10 stops, 21 min.'), 'Menuju ke Tuas Link. 10 hentian, 21 min.');
});
test('all the fixed text on the pages is translated, except credits and names', () => {
  const same = /^(Da |DA |OneMap|LTA|NEA|Open-Meteo|OpenStreetMap|Singapore Land|contributors|©|\||\.|,|•••|\+|−|map by|CC BY)/, left = [];
  for (const f of ['index.html', 'bus.html', 'mrt.html']) {
    const body = read(f).split('<body')[1].replace(/<script[^]*?<\/script>|<p class="note( credit)?">(?:(?!<\/p>)[^])*<a href="https[^]*?<\/p>/g, '');
    for (const [, a, b] of body.matchAll(/>([^<>]+)<|(?:placeholder|aria-label)="([^"]+)"/g)) { const s = (a ?? b).trim(); if (/[A-Za-z]/.test(s) && !same.test(s) && to('zh', s) === s) left.push(f + ': ' + s); }
  }
  assert.deepEqual(left, []);
});
test('no station name is mistaken for a word', async () => {
  const { STATIONS } = await import('../lib/stations.js');
  for (const name of Object.values(STATIONS)) for (const lang of ['zh', 'ms', 'ta']) assert.equal(to(lang, name), name);
});
test('the wordings of a ride and the walking directions are all translated', () => {
  const app = read('app.js'), hm = () => '08:30', plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, far = () => '350 m';
  const ride = new Function('plural', 'hm', 'far', 'named', app.match(/const RIDE=[^]*?\[v\.state\]\};/)[0] + app.match(/const RAIL=[^]*?\[v\.state\]\};/)[0] + 'return{RIDE,RAIL}')(plural, hm, far, l => `the ${l.line} Line`);
  const l = { from: 'Simei', line: '15', headsign: 'Tuas Link' }, list = [{ name: 'Simei' }, { name: 'Expo' }, { name: 'Bugis' }], said = [];
  for (const state of ['finding', 'away', 'waiting', 'boarding', 'aboard', 'riding', 'ready', 'bell', 'here', 'passed', 'lost', 'off', 'unsure', 'far', 'soon']) said.push(...ride.RIDE({ state, left: 2, next: 'Expo', stop: 'Bugis', seen: { name: 'Expo', at: 0 } }, l));
  for (const state of ['board', 'riding', 'ready', 'here']) said.push(...ride.RAIL({ state, left: 2, next: 'Expo', stop: 'Bugis' }, l, list), ...ride.RAIL({ state, left: 2, next: 'Expo', stop: 'Bugis' }, l, list, { gates: true }), ...ride.RAIL({ state, left: 1, next: 'Bugis', stop: 'Bugis' }, { ...l, headsign: '' }, list.slice(1)));
  const ETA = new Function('hm', app.match(/const ETA=[^]*?\.`\};/)[0] + 'return ETA')(hm);
  for (const state of ['board', 'riding', 'ready']) said.push(ETA({ state, stop: 'Bugis', reach: 3e5 }, 540, 0));
  said.push(ETA({ state: 'board', stop: 'Bugis' }, 540, 0, 3e5)); assert.equal(said.at(-1), 'About 14 min to Bugis. Arriving about 08:30 if you take the next bus.');
  assert.equal(ETA({ state: 'board', stop: 'Bugis' }, 540, 0), 'About 9 min to Bugis. Arriving about 08:30 if you leave now.'); assert.equal(ETA({ state: 'ready', stop: 'Bugis', reach: 5 }, 540, 0), 'About 1 min to Bugis. Arriving about 08:30.'); assert.equal(ETA({ state: 'here' }, 540, 0), '');
  said.push('Almost at Bugis', 'Check your stop.', 'Check your stop. Then take Bus 15 at Simei.', 'Stop alert set for about 08:30.', 'Turn on alerts to be told with the phone locked.', 'Alerts are on for your stop, train disruptions and late buses on your trip. Your stop alert arrives even with the app closed.', 'Then take Bus 15 at Simei.', 'Then take the 15 Line at Simei. Towards Tuas Link.', 'Then take the 15 Line at Bugis. Clockwise, towards Expo.', 'I’m at the bus stop', 'I’m at the station', 'I’m on Bus 15', 'Towards Tuas Link', 'Change at Bugis', ...app.match(/const STAY=.*/)[0].match(/'[^']+'/g).map(x => x.slice(1, -1)));
  for (const s of said.filter(x => x && x !== 'Bugis')) for (const lang of ['zh', 'ta']) assert.doesNotMatch(to(lang, s).replace(/Simei|Expo|Bugis|Tuas Link|GPS/g, ''), /[A-Za-z]{2}/, s);
});
test('the next bus on a route card is translated', () => {
  assert.equal(to('zh', 'Bus 15 in 6 min'), '15路巴士6分钟后到'); assert.equal(to('ms', 'Bus 15 in 6 min (timetable)'), 'Bas 15 dalam 6 min (jadual)');
  for (const s of ['Bus 15 in 6 min', 'Bus 15 in 6 min (timetable)', 'Bus 15 is arriving', 'Bus 15 is arriving (timetable)', 'Then 20 min', 'Then 20 min (timetable)', 'Then 20 and 34 min', 'Then 20 and 34 min (timetable)']) for (const lang of ['zh', 'ta']) assert.doesNotMatch(to(lang, s), /[A-Za-z]{2}/, s);
});
test('the short crowd labels are translated and cover every level', () => {
  const BUSY = new Function(read('app.js').match(/const BUSY=.*/)[0] + 'return BUSY')();
  assert.deepEqual(Object.keys(BUSY).sort(), ['h', 'l', 'likely', 'm', 'off', 'part']);
  for (const [t] of Object.values(BUSY)) for (const lang of ['zh', 'ms', 'ta']) assert.notEqual(to(lang, t), t, t);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const send = (url, navigator = {}) => { const window = {}; new Function('window', 'navigator', read('stats.js'))(window, navigator); return window.vaq[0][1]({ type: 'pageview', url }); };

test('visitor counts never include a bus stop, station or search', () => {
  assert.equal(send('https://x.app/bus.html?stop=53239').url, 'https://x.app/bus.html');
  assert.equal(send('https://x.app/#from=Novena+MRT&to=home').url, 'https://x.app/');
});
test('nothing is sent when the browser asks not to be tracked', () => {
  assert.equal(send('https://x.app/', { globalPrivacyControl: true }), null); assert.equal(send('https://x.app/', { doNotTrack: '1' }), null);
});
test('every page loads the privacy filter before the counter', () => {
  for (const f of ['index.html', 'bus.html', 'mrt.html']) assert.ok(read(f).indexOf('/stats.js') > 0 && read(f).indexOf('/stats.js') < read(f).indexOf('/_vercel/insights/script.js'), f);
});

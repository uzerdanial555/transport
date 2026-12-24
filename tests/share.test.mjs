import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../public/' + f, import.meta.url));

test('every page has a title, words and a picture for shared links', () => {
  for (const f of ['index.html', 'bus.html', 'mrt.html']) {
    const page = read(f).toString(), tag = k => page.match(new RegExp(`<meta property="og:${k}" content="([^"]+)"`))?.[1];
    for (const k of ['title', 'description', 'url']) assert.ok(tag(k), `${f} ${k}`);
    // The picture must stay in /icons/, which the firewall lets anyone download.
    assert.equal(tag('image'), 'https://mapofdan.vercel.app/icons/share.png');
  }
  const png = read('icons/share.png');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]); assert.ok(png.length < 300_000); // WhatsApp skips big pictures.
});

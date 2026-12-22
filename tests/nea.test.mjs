import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../api/nea.js';

const real = globalThis.fetch, using = async (fake, run) => { globalThis.fetch = fake; try { return await run(); } finally { globalThis.fetch = real; } };
test('NEA readings are shared for 5 minutes', () => using(async u => Response.json({ data: { from: String(u).split('/').at(-1) } }), async () => {
  const res = await GET(), d = await res.json();
  assert.deepEqual(Object.values(d).map(x => x.data.from), ['wind-direction', 'wind-speed', 'pm25']);
  assert.match(res.headers.get('CDN-Cache-Control'), /max-age=300/);
}));
test('one refused reading does not lose the others, and is not kept for long', () => using(async u => String(u).endsWith('pm25') ? new Response('{"code":24,"data":null}', { status: 429 }) : Response.json({ data: {} }), async () => {
  const res = await GET(), d = await res.json();
  assert.equal(d.pm25, null); assert.ok(d['wind-speed']);
  assert.match(res.headers.get('CDN-Cache-Control'), /max-age=20$/);
}));

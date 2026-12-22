import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../api/route.js';

let sent, answer;
globalThis.fetch = async (url, o) => { sent = { url, ...o }; if (answer instanceof Error) throw answer; return answer; };
const call = (body, headers = {}) => POST(new Request('http://x/api/route', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers }));
const trip = { from: { text: 'Bugis MRT, Singapore' }, to: { lat: 1.35, lng: 103.94 } };
beforeEach(() => {
  sent = null; answer = Response.json({ routes: [{ duration: '1s' }] });
  process.env.GOOGLE_MAPS_API_KEY = 'test-key'; delete process.env.APP_PASSCODE; console.error = () => {};
});

test('forwards both kinds of place and keeps the key in a header', async () => {
  const r = await call(trip);
  assert.deepEqual(await r.json(), { routes: [{ duration: '1s' }] });
  const b = JSON.parse(sent.body);
  assert.equal(b.origin.address, 'Bugis MRT, Singapore');
  assert.deepEqual(b.destination.location.latLng, { latitude: 1.35, longitude: 103.94 });
  assert.equal(sent.headers['X-Goog-Api-Key'], 'test-key');
  assert.ok(!sent.url.includes('test-key'));
  assert.equal(r.headers.get('cache-control'), 'no-store');
});
test('refuses bad input without calling Google', async () => {
  for (const b of ['{', {}, { from: { text: ' ' }, to: trip.to }, { from: { text: 'a'.repeat(201) }, to: trip.to }, { from: { lat: 51, lng: 0 }, to: trip.to }, 'x'.repeat(3000)]) {
    const r = await call(b);
    assert.ok(r.status >= 400 && r.status < 500);
    assert.equal(sent, null);
  }
});
test('needs the passcode when one is set', async () => {
  process.env.APP_PASSCODE = 'café 1';
  for (const h of [{}, { 'x-app-passcode': 'wrong' }, { 'x-app-passcode': '%' }]) assert.equal((await call(trip, h)).status, 401);
  assert.equal(sent, null);
  assert.equal((await call(trip, { 'x-app-passcode': encodeURIComponent('café 1') })).status, 200);
});
test('refuses other sites and reports a missing key', async () => {
  assert.equal((await call(trip, { 'sec-fetch-site': 'cross-site' })).status, 403);
  delete process.env.GOOGLE_MAPS_API_KEY;
  assert.equal((await (await call(trip)).json()).error, 'no_key');
  assert.equal(sent, null);
});
test('names the exact reason Google refused the key', async () => {
  for (const [s, reason, c] of [[403, 'SERVICE_DISABLED', 'key_api_off'], [403, 'BILLING_DISABLED', 'key_billing'], [400, 'API_KEY_INVALID', 'key_invalid'], [403, 'API_KEY_SERVICE_BLOCKED', 'key_blocked'], [403, 'API_KEY_HTTP_REFERRER_BLOCKED', 'key_site_limit'], [403, 'SOMETHING_NEW', 'key_refused']]) {
    answer = Response.json({ error: { message: 'secret detail', details: [{ '@type': 'x' }, { reason }] } }, { status: s });
    assert.deepEqual(await (await call(trip)).json(), { error: c });
  }
});
test('turns Google failures into plain codes and never leaks details', async () => {
  for (const [s, c] of [[403, 'key_refused'], [429, 'quota'], [404, 'not_found'], [500, 'google_down']]) {
    answer = new Response('secret detail', { status: s });
    assert.deepEqual(await (await call(trip)).json(), { error: c });
  }
  answer = new Error('test-key');
  assert.deepEqual(await (await call(trip)).json(), { error: 'google_down' });
  answer = Response.json({});
  assert.deepEqual(await (await call(trip)).json(), { routes: [] });
});

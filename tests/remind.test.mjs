import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, createPublicKey, verify } from 'node:crypto';
import '../public/trip.js'; import '../public/remind.js';
import * as remind from '../api/remind.js';
import { POST as push } from '../api/push.js';
import { authorization, pushAddress, seal, setup } from '../lib/push.js';

const curve = createECDH('prime256v1'); curve.generateKeys();
const endpoint = 'https://web.push.apple.com/abc';
let calls, answer;
beforeEach(() => {
  process.env.QSTASH_TOKEN = 't'; process.env.VAPID_PRIVATE_KEY = curve.getPrivateKey().toString('base64url'); delete process.env.APP_PASSCODE;
  calls = []; answer = () => Response.json({ messageId: 'msg_1' });
  globalThis.fetch = async (url, init) => { calls.push([String(url), init]); return answer(); };
});
const req = (method, body) => new Request('https://x/api/remind', { method, body: body && JSON.stringify(body) });

test('without its two settings the alert is off', async () => {
  delete process.env.QSTASH_TOKEN;
  for (const r of [await remind.GET(req('GET')), await remind.POST(req('POST', {})), await push(req('POST', {}))]) assert.equal(r.status, 503);
});
test('the key is also found under the name it was saved as', () => {
  process.env.upstash = process.env.VAPID_PRIVATE_KEY; delete process.env.VAPID_PRIVATE_KEY;
  assert.ok(setup()); delete process.env.upstash; assert.equal(setup(), null);
});
test('only real push services are accepted', () => {
  for (const ok of [endpoint, 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/x']) assert.ok(pushAddress(ok), ok);
  for (const no of ['http://web.push.apple.com/a', 'https://evil.com/.push.apple.com', 'https://push.apple.com.evil.com/a', 'https://localhost/a', 'https://a@fcm.googleapis.com/a', 'https://fcm.googleapis.com:8443/a', '', 5]) assert.ok(!pushAddress(no), String(no));
});
test('booking sends a delayed call to /api/push, and only its ticket cancels it', async () => {
  const ticket = await (await remind.POST(req('POST', { endpoint, seconds: 300 }))).json();
  const [url, init] = calls[0];
  assert.equal(url, 'https://qstash.upstash.io/v2/publish/https://mapofdan.vercel.app/api/push'); assert.equal(init.headers['Upstash-Delay'], '300s');
  for (const bad of [{ endpoint, seconds: 5 }, { endpoint, seconds: 9000 }, { endpoint: 'https://evil.com', seconds: 60 }]) assert.equal((await remind.POST(req('POST', bad))).status, 400);
  assert.equal((await remind.DELETE(req('DELETE', { id: ticket.id, mac: 'no' }))).status, 400); assert.equal(calls.length, 1);
  assert.equal((await remind.DELETE(req('DELETE', ticket))).status, 200); assert.equal(calls[1][0], 'https://qstash.upstash.io/v2/messages/msg_1');
  answer = () => new Response('', { status: 201 });
  assert.equal((await push(req('POST', JSON.parse(init.body)))).status, 200); assert.equal(calls[2][0], endpoint); assert.ok(!calls[2][1].body);
});
test('a push nobody here wrote, or a stale one, is not sent', async () => {
  const at = Math.floor(Date.now() / 1000), { secret } = setup();
  assert.equal((await push(req('POST', { endpoint, at, mac: 'x' }))).status, 403);
  assert.equal((await push(req('POST', { endpoint, at: at - 700, mac: seal(secret, `push|${endpoint}|${at - 700}`) }))).status, 200); assert.equal(calls.length, 0);
});
test('the sender proof verifies against the public key', () => {
  const s = setup(), [, jwt, k] = authorization(s, endpoint).match(/^vapid t=(.+), k=(.+)$/), [h, b, mac] = jwt.split('.'), pub = Buffer.from(k, 'base64url');
  const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(`${h}.${b}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(mac, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(b, 'base64url')).aud, 'https://web.push.apple.com');
});
function phone() {
  const log = []; let n = 0, stored = null;
  const r = Trip.reminder({ load: () => stored, save: x => { stored = x; }, book: async s => { log.push('book ' + s); return { id: ++n, mac: 'm' }; }, cancel: t => log.push('cancel ' + t.id), note: () => {} });
  return { r, log };
}
test('one alert is booked, and moved only when traffic shifts the time by over a minute', async () => {
  const { r, log } = phone();
  await r.want(1, '1|Bugis', 600e3, {}, 0); await r.want(1, '1|Bugis', 650e3, {}, 50e3); await r.want(1, '1|Bugis', 900e3, {}, 20e3);
  assert.deepEqual(log, ['book 600']);
  await r.want(1, '1|Bugis', 900e3, {}, 100e3); assert.deepEqual(log, ['book 600', 'cancel 1', 'book 800']);
  r.drop(); assert.equal(log.at(-1), 'cancel 2'); assert.equal(r.booked, null);
});
test('arriving early takes back an alert that would ring too late', async () => {
  const { r, log } = phone();
  await r.want(1, 'k', 600e3, {}, 0); await r.want(1, 'k', 310e3, {}, 300e3); assert.deepEqual(log, ['book 600', 'cancel 1']);
});
test('the alert rings one stop early, between one and three minutes', () => {
  assert.equal(Trip.remindAt(1e6, 600, 5), 1e6 - 120e3); assert.equal(Trip.remindAt(1e6, 60, 5), 1e6 - 60e3); assert.equal(Trip.remindAt(1e6, 3000, 2), 1e6 - 180e3);
});

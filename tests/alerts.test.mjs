import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../api/alerts.js';
import { forget } from '../lib/lta.js';
import '../public/trip.js'; import '../public/peak.js'; import '../public/live.js';
const M = 60_000, sgt = t => new Date(t + 480 * M).toISOString().slice(0, 19).replace('T', ' ');
let value;
globalThis.fetch = async () => (value instanceof Response ? value : Response.json({ value }));
const call = (h = {}) => POST(new Request('http://x/api/alerts', { method: 'POST', body: '{}', headers: h }));
const nel = { Line: 'NEL', Direction: 'HarbourFront', Stations: 'NE9,NE8,NE7,NE6', FreePublicBus: 'NE9', FreeMRTShuttle: '', MRTShuttleDirection: '' };
const leg = (vehicle, line, lineName = '') => ({ mode: 'TRANSIT', vehicle, line, lineName, from: 'Stop', departMs: 0, arriveMs: 1 });
beforeEach(() => { forget(); process.env.LTA_ACCOUNT_KEY = 'k'; delete process.env.APP_PASSCODE; console.error = () => {}; });

test('a disruption names the line, stations and free buses', async () => {
  value = { Status: 2, AffectedSegments: [nel], Message: [{ Content: 'NEL - 40 min extra', CreatedDate: sgt(Date.now() - 5 * M) }, { Content: 'last week', CreatedDate: '2020-01-01 10:00:00' }] };
  const d = await (await call()).json();
  assert.equal(d.disrupted, true); assert.equal(d.messages.length, 1);
  const [a, b] = Trip.trainAlerts(d, { legs: [leg('TRAIN', 'NE')] });
  assert.equal(a.title, 'North East Line disrupted'); assert.equal(a.mine, true);
  assert.equal(a.text, 'Boon Keng to Dhoby Ghaut, towards HarbourFront. Free buses are running.');
  assert.equal(b.mine, true);
  assert.ok(Trip.trainAlerts(d, { legs: [leg('TRAIN', 'NS')] }).every(x => !x.mine));
});
test('normal service has nothing to show, and a recovered line is not called disrupted', async () => {
  value = { Status: 1, AffectedSegments: [], Message: [] };
  assert.deepEqual(Trip.trainAlerts(await (await call()).json(), null), []);
  forget(); value = { Status: 1, AffectedSegments: [{ ...nel, Stations: '' }], Message: [] };
  assert.deepEqual(Trip.trainAlerts(await (await call()).json(), null), []);
});
test('minor delays still show LTA\'s message, matched to the line', async () => {
  value = { Status: 1, AffectedSegments: [], Message: [{ Content: '1711hrs : EWL - extra 10 minutes', CreatedDate: sgt(Date.now()) }] };
  const d = await (await call()).json();
  assert.equal(Trip.trainAlerts(d, { legs: [leg('TRAIN', 'CG')] })[0].mine, true);
  assert.equal(Trip.trainAlerts(d, { legs: [leg('TRAIN', 'Sengkang LRT')] })[0].mine, false);
});
test('a disruption without details is still reported', () => {
  assert.equal(Trip.trainAlerts({ disrupted: true, lines: [], messages: [] }, null).length, 1);
});
test('an unreadable or failed answer is an error, never "no disruptions"', async () => {
  for (const v of [{}, [], { Status: 'x' }]) { forget(); value = v; assert.equal((await call()).status, 502); }
  forget(); value = new Response('', { status: 401 }); assert.deepEqual(await (await call()).json(), { error: 'lta_key_refused' });
  delete process.env.LTA_ACCOUNT_KEY; assert.equal((await call()).status, 503);
  process.env.APP_PASSCODE = 'p'; assert.equal((await call()).status, 401);
});
test('a bus is late only when tracked and 5 or more minutes after the plan', () => {
  const now = Date.now(), route = { legs: [{ ...leg('BUS', '197'), departMs: now + 4 * M, arriveMs: now + 30 * M }] };
  const late = (min, tracked = true) => Trip.lateBuses(route, { 0: { next: [{ at: now + min * M, load: 'SEA', tracked }] } }, now);
  assert.equal(late(11)[0].min, 7); assert.equal(late(8).length, 0); assert.equal(late(11, false).length, 0);
  assert.deepEqual(Trip.lateBuses(route, null, now), []);
});

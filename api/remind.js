// GET -> {key}. POST {endpoint, seconds} -> {id, mac}. DELETE {id, mac}.
// Books the stop alert with Upstash QStash, which calls /api/push when it is due.
import { readJson, refuse, reply } from '../lib/guard.js';
import { pushAddress, seal, sealed, setup, SITE } from '../lib/push.js';

const off = () => reply(503, { error: 'no_alerts' });
const queue = (s, path, init) => fetch(s.queue + path, { ...init, headers: { Authorization: 'Bearer ' + s.token, ...init.headers }, signal: AbortSignal.timeout(8000) });

export async function GET(request) {
  const refused = refuse(request);
  if (refused) return refused;
  const s = setup();
  return s ? reply(200, { key: s.key }) : off();
}

export async function POST(request) {
  const refused = refuse(request);
  if (refused) return refused;
  const s = setup();
  if (!s) return off();
  const { endpoint, seconds } = (await readJson(request)) ?? {};
  // No ride here is longer than two hours.
  if (!pushAddress(endpoint) || !Number.isInteger(seconds) || seconds < 10 || seconds > 7200) return reply(400, { error: 'bad_alert' });
  const at = Math.floor(Date.now() / 1000) + seconds;
  try {
    const r = await queue(s, `/v2/publish/${SITE()}/api/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Upstash-Delay': seconds + 's', 'Upstash-Retries': '1' },
      body: JSON.stringify({ endpoint, at, mac: seal(s.secret, `push|${endpoint}|${at}`) }),
    });
    const id = r.ok ? (await r.json()).messageId : null;
    return typeof id === 'string' ? reply(200, { id, mac: seal(s.secret, 'cancel|' + id) }) : reply(502, { error: 'queue_down' });
  } catch {
    return reply(502, { error: 'queue_down' });
  }
}

export async function DELETE(request) {
  const refused = refuse(request);
  if (refused) return refused;
  const s = setup();
  if (!s) return off();
  const { id, mac } = (await readJson(request)) ?? {};
  if (typeof id !== 'string' || !/^[\w-]{1,200}$/.test(id) || !sealed(s.secret, 'cancel|' + id, mac)) return reply(400, { error: 'bad_alert' });
  try {
    const r = await queue(s, '/v2/messages/' + id, { method: 'DELETE', headers: {} });
    // Already sent is as good as cancelled.
    return r.ok || r.status === 404 ? reply(200, { ok: true }) : reply(502, { error: 'queue_down' });
  } catch {
    return reply(502, { error: 'queue_down' });
  }
}

// POST {endpoint, at, mac}, from QStash when a stop alert is due. The seal shows that /api/remind wrote it.
import { readJson, reply } from '../lib/guard.js';
import { authorization, pushAddress, sealed, setup } from '../lib/push.js';

export async function POST(request) {
  const s = setup();
  if (!s) return reply(503, { error: 'no_alerts' });
  const { endpoint, at, mac } = (await readJson(request)) ?? {};
  if (!pushAddress(endpoint) || !Number.isInteger(at) || !sealed(s.secret, `push|${endpoint}|${at}`, mac)) return reply(403, { error: 'forbidden' });
  // Too late to be any use.
  if (Date.now() / 1000 > at + 600) return reply(200, { sent: false });
  try {
    const r = await fetch(endpoint, { method: 'POST', headers: { Authorization: authorization(s, endpoint), TTL: '300', Urgency: 'high' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
    // A phone that has unsubscribed will never accept it, so don't ask for another try.
    if (r.ok || r.status === 404 || r.status === 410) return reply(200, { sent: r.ok });
    return reply(502, { error: 'push_refused' });
  } catch {
    return reply(502, { error: 'push_down' });
  }
}

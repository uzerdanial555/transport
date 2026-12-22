// POST -> {at, disrupted, lines, messages}: LTA's current train disruptions. The key stays on the server.
import { refuse, reply } from '../lib/guard.js';
import { ltaKey, trainAlerts } from '../lib/lta.js';

export async function POST(request) {
  const refused = refuse(request);
  if (refused) return refused;
  if (!ltaKey()) return reply(503, { error: 'no_lta_key' });
  try {
    return reply(200, { at: Date.now(), ...await trainAlerts() });
  } catch (e) {
    return reply(502, { error: e?.code === 'lta_key_refused' ? 'lta_key_refused' : 'lta_down' });
  }
}

// POST {codes: ['53239', ...]} -> {at, stops: [{code, services: [{no, to, next}]} | null]}
// Live arrivals for every service at up to 8 bus stops, from LTA. The key stays on the server.
import { readJson, refuse, reply } from '../lib/guard.js';
import { boards, ltaKey } from '../lib/lta.js';

export async function POST(request) {
  const refused = refuse(request);
  if (refused) return refused;
  if (!ltaKey()) return reply(503, { error: 'no_lta_key' });
  const codes = (await readJson(request))?.codes;
  if (!Array.isArray(codes) || !codes.length || codes.length > 8 || !codes.every(c => typeof c === 'string' && /^\d{5}$/.test(c))) return reply(400, { error: 'bad_codes' });
  try {
    return reply(200, { at: Date.now(), stops: await boards([...new Set(codes)]) });
  } catch (e) {
    return reply(502, { error: e?.code === 'lta_key_refused' ? 'lta_key_refused' : 'lta_down' });
  }
}

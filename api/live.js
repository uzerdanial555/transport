// POST {rides: [{kind: 'bus'|'train', line, name, lat, lng, headsign, at}]} -> {at, rides}
// Live bus arrivals and station crowd levels from LTA. The key stays on the server.
import { inSingapore, readJson, refuse, reply } from '../lib/guard.js';
import { lookUp } from '../lib/lta.js';

const text = (v, max) => typeof v === 'string' && v.trim() !== '' && v.length <= max;

function valid(r) {
  if (!r || !text(r.line, 60) || !text(r.name, 120)) return false;
  if (r.kind === 'bus') return /^[0-9a-z]{1,6}$/i.test(r.line) && inSingapore(r.lat, r.lng) && (r.headsign === undefined || typeof r.headsign === 'string');
  return r.kind === 'train' && Number.isFinite(r.at);
}

export async function POST(request) {
  const refused = refuse(request);
  if (refused) return refused;
  if (!process.env.LTA_ACCOUNT_KEY) return reply(503, { error: 'no_lta_key' });
  const rides = (await readJson(request))?.rides;
  if (!Array.isArray(rides) || !rides.length || rides.length > 8 || !rides.every(valid)) return reply(400, { error: 'bad_rides' });
  try {
    return reply(200, { at: Date.now(), rides: await lookUp(rides) });
  } catch (e) {
    return reply(502, { error: e?.code === 'lta_key_refused' ? 'lta_key_refused' : 'lta_down' });
  }
}

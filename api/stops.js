// GET -> {stops: [[code, name, road, lat, lng], ...]}, every bus stop in Singapore.
// Public LTA data with nothing personal in it, so it needs no passcode and Vercel can keep a copy for a day.
import { reply } from '../lib/guard.js';
import { ltaKey, stopList } from '../lib/lta.js';

export async function GET() {
  if (!ltaKey()) return reply(503, { error: 'no_lta_key' });
  try {
    return Response.json({ stops: await stopList() }, { headers: { 'Cache-Control': 'public, max-age=86400', 'CDN-Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' } });
  } catch (e) {
    return reply(502, { error: e?.code === 'lta_key_refused' ? 'lta_key_refused' : 'lta_down' });
  }
}

// POST {from, to} -> {routes} from Google's Routes API. The key stays on the server.
// A place is {text} or {lat, lng}. Nothing about a trip is logged or stored.
import { createHash, timingSafeEqual } from 'node:crypto';

const MASK = 'routes.duration,routes.legs.steps.travelMode,routes.legs.steps.staticDuration,routes.legs.steps.polyline.encodedPolyline,routes.legs.steps.transitDetails';
const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const hash = s => createHash('sha256').update(s).digest();

// The page URI-encodes the passcode, because headers cannot carry every character.
function passcode(request) {
  try { return decodeURIComponent(request.headers.get('x-app-passcode') ?? ''); } catch { return ''; }
}

function place(p) {
  if (typeof p?.text === 'string') {
    const text = p.text.trim();
    return text && text.length <= 200 ? { address: text } : null;
  }
  const { lat, lng } = p ?? {};
  const inSingapore = Number.isFinite(lat) && Number.isFinite(lng) && lat > 1.15 && lat < 1.48 && lng > 103.59 && lng < 104.1;
  return inSingapore ? { location: { latLng: { latitude: lat, longitude: lng } } } : null;
}

export async function POST(request) {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return reply(403, { error: 'forbidden' });
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return reply(503, { error: 'no_key' });
  const code = process.env.APP_PASSCODE;
  if (code && !timingSafeEqual(hash(passcode(request)), hash(code))) return reply(401, { error: 'passcode' });

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 2000) return reply(413, { error: 'bad_place' });
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: 'bad_place' });
  }
  const origin = place(body?.from), destination = place(body?.to);
  if (!origin || !destination) return reply(400, { error: 'bad_place' });

  try {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': MASK },
      body: JSON.stringify({ origin, destination, travelMode: 'TRANSIT', computeAlternativeRoutes: true, languageCode: 'en', regionCode: 'SG', units: 'METRIC' }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      console.error('Routes API status', res.status);
      return reply(502, { error: res.status === 403 ? 'key_refused' : res.status === 429 ? 'quota' : res.status === 400 || res.status === 404 ? 'not_found' : 'google_down' });
    }
    const data = await res.json();
    return reply(200, { routes: Array.isArray(data.routes) ? data.routes : [] });
  } catch {
    return reply(504, { error: 'google_down' });
  }
}

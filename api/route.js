// POST {from, to} -> {routes} from Google's Routes API. The key stays on the server.
// A place is {text} or {lat, lng}. Nothing about a trip is logged or stored.
import { inSingapore, readJson, refuse, reply } from '../lib/guard.js';

const MASK = 'routes.duration,routes.legs.steps.travelMode,routes.legs.steps.staticDuration,routes.legs.steps.polyline.encodedPolyline,routes.legs.steps.transitDetails,routes.legs.steps.navigationInstruction.instructions';

function place(p) {
  if (typeof p?.text === 'string') {
    const text = p.text.trim();
    return text && text.length <= 200 ? { address: text } : null;
  }
  const { lat, lng } = p ?? {};
  return inSingapore(lat, lng) ? { location: { latLng: { latitude: lat, longitude: lng } } } : null;
}

// Google's standard reasons for refusing a key, as short codes the page can explain.
const REASONS = {
  SERVICE_DISABLED: 'key_api_off', BILLING_DISABLED: 'key_billing', API_KEY_INVALID: 'key_invalid', API_KEY_SERVICE_BLOCKED: 'key_blocked',
  API_KEY_HTTP_REFERRER_BLOCKED: 'key_site_limit', API_KEY_IP_ADDRESS_BLOCKED: 'key_site_limit',
};
async function whyRefused(res) {
  try {
    const { error } = await res.json();
    const known = REASONS[error?.details?.find(d => REASONS[d?.reason])?.reason];
    // Only refusals are written out: other errors could repeat a place name.
    if (!known && res.status === 403) console.error('Google refusal:', error?.status, error?.details?.map(d => d?.reason).filter(Boolean).join(), String(error?.message).slice(0, 300));
    return known;
  } catch { return undefined; }
}

export async function POST(request) {
  const refused = refuse(request);
  if (refused) return refused;
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return reply(503, { error: 'no_key' });
  const body = await readJson(request);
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
      const why = await whyRefused(res);
      console.error('Routes API status', res.status, why ?? '');
      return reply(502, { error: why ?? (res.status === 403 ? 'key_refused' : res.status === 429 ? 'quota' : res.status === 400 || res.status === 404 ? 'not_found' : 'google_down') });
    }
    const data = await res.json();
    return reply(200, { routes: Array.isArray(data.routes) ? data.routes : [] });
  } catch {
    return reply(504, { error: 'google_down' });
  }
}

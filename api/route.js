// POST {from, to} -> {routes} from OneMap, or from Google's Routes API when OneMap has none. Keys stay on the server.
// POST {postal: '238801'} -> {at: [lat, lng]}, where that postal code is. It is asked here so that it shares this address's request limit.
// A place is {text} or {lat, lng}. Nothing about a trip is logged or stored.
import { inSingapore, readJson, refuse, reply } from '../lib/guard.js';
import { hasOneMap, oneMapRoutes, whereIsPostal } from '../lib/onemap.js';

const MASK = 'routes.duration,routes.legs.steps.travelMode,routes.legs.steps.staticDuration,routes.legs.steps.polyline.encodedPolyline,routes.legs.steps.transitDetails,routes.legs.steps.navigationInstruction.instructions';

// Google's Routes API also says where an address is: the start of any route from it. That needs no second key.
const POSTAL = /^(?:0[1-9]|[1-7]\d|8[0-2])\d{4}$/, MIDDLE = { lat: 1.3506, lng: 103.8485 };
// For a code it doesn't know, Google answers with the middle of Singapore, which is forest. No address is within 300 m of it.
const unknown = (lat, lng) => Math.hypot(lat - 1.35208, lng - 103.81984) * 111195 < 300;
function whereIs(data) {
  const { latitude: lat, longitude: lng } = data.routes?.[0]?.legs?.[0]?.startLocation?.latLng ?? {};
  const country = data.geocodingResults?.origin?.type?.includes?.('country');
  return inSingapore(lat, lng) && !country && !unknown(lat, lng) ? reply(200, { at: [lat, lng] }) : reply(404, { error: 'not_found' });
}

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

// OneMap is asked first: it is free. An empty answer means Google is asked instead, where there is a key for it.
async function fromOneMap(postal, origin, destination) {
  if (!hasOneMap()) return null;
  if (postal) {
    const at = await whereIsPostal(postal).catch(() => null);
    return at ? reply(200, { at }) : null;
  }
  const routes = await oneMapRoutes(origin, destination);
  return routes.length ? reply(200, { routes, source: 'onemap' }) : null;
}

export async function POST(request) {
  const refused = refuse(request);
  if (refused) return refused;
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key && !hasOneMap()) return reply(503, { error: 'no_key' });
  const body = await readJson(request);
  const postal = body?.postal;
  if (postal !== undefined && !(typeof postal === 'string' && POSTAL.test(postal))) return reply(400, { error: 'bad_postal' });
  const origin = postal ? { address: 'Singapore ' + postal } : place(body?.from), destination = place(postal ? MIDDLE : body?.to);
  if (!origin || !destination) return reply(400, { error: 'bad_place' });

  const answer = await fromOneMap(postal, origin, destination);
  if (answer) return answer;
  if (!key) return reply(502, { error: 'not_found' });

  try {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': postal ? 'routes.legs.startLocation,geocodingResults' : MASK },
      body: JSON.stringify({ origin, destination, ...(postal ? { travelMode: 'WALK' } : { travelMode: 'TRANSIT', computeAlternativeRoutes: true }), languageCode: 'en', regionCode: 'SG', units: 'METRIC' }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      const why = await whyRefused(res);
      console.error('Routes API status', res.status, why ?? '');
      const error = why ?? (res.status === 403 ? 'key_refused' : res.status === 429 ? 'quota' : res.status === 400 || res.status === 404 ? 'not_found' : 'google_down');
      return reply(502, { error });
    }
    const data = await res.json();
    if (postal) return whereIs(data);
    return reply(200, { routes: Array.isArray(data.routes) ? data.routes : [] });
  } catch {
    return reply(504, { error: 'google_down' });
  }
}

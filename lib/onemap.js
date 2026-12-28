// Routes from OneMap (Singapore Land Authority), put into the same shape as Google's, which the page reads.
// Needs ONEMAP_EMAIL and ONEMAP_PASSWORD. Without them it does nothing. Places are never logged.
import { inSingapore } from './guard.js';

const BASE = 'https://www.onemap.gov.sg';
const login = () => ({ email: process.env.ONEMAP_EMAIL?.trim(), password: process.env.ONEMAP_PASSWORD });
export const hasOneMap = () => Boolean(login().email && login().password);

// A token lasts three days. It is kept while the server stays warm and renewed an hour early.
let kept = null, refusedUntil = 0;
export const forget = () => { kept = null; refusedUntil = 0; };
async function token(signal) {
  if (kept && kept.until > Date.now()) return kept.token;
  // A wrong password is not tried again for a while, so the account doesn't get locked.
  if (refusedUntil > Date.now()) return null;
  const res = await fetch(BASE + '/api/auth/post/getToken', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(login()), signal });
  const d = res.ok ? await res.json() : {};
  if (!d.access_token) { console.error('OneMap login status', res.status); if (res.status < 500 && res.status !== 429) refusedUntil = Date.now() + 10 * 60_000; return null; }
  const ends = Number(d.expiry_timestamp) * 1000 || Date.now() + 2 * 24 * 36e5;
  kept = { token: d.access_token, until: ends - 36e5 };
  return kept.token;
}

async function get(path, signal) {
  for (let turn = 1; turn <= 2; turn++) {
    const t = await token(signal);
    if (!t) return null;
    const res = await fetch(BASE + path, { headers: { Authorization: t }, signal });
    if (res.ok) return res.json();
    if (res.status !== 401) { console.error('OneMap status', res.status, path.split('?')[0]); return null; }
    kept = null;
  }
  return null;
}

// "Tampines MRT" lists Tampines East first, so a result with exactly the name asked for wins over the first one.
const bare = s => String(s ?? '').toLowerCase().replace(/\(.*?\)|\bstation\b/g, '').replace(/[^a-z0-9]/g, '');
async function find(text, signal) {
  const data = await get('/api/common/elastic/search?' + new URLSearchParams({ searchVal: text, returnGeom: 'Y', getAddrDetails: 'Y', pageNum: '1' }), signal);
  const hit = data?.results?.find(r => bare(r.SEARCHVAL) === bare(text)) ?? data?.results?.[0], lat = Number(hit?.LATITUDE), lng = Number(hit?.LONGITUDE);
  return inSingapore(lat, lng) ? { at: [lat, lng], postal: hit.POSTAL } : null;
}

export async function whereIsPostal(postal) {
  const hit = await find(postal, AbortSignal.timeout(5000));
  return hit?.postal === postal ? hit.at : null;
}

// A place from the page, as Google was given it.
async function position(p, signal) {
  if (p.location) return [p.location.latLng.latitude, p.location.latLng.longitude];
  const text = p.address.match(/\b\d{6}\b/)?.[0] ?? p.address.replace(/[\s,]*\bsingapore\s*$/i, '');
  return (await find(text || p.address, signal))?.at ?? null;
}

// OneMap shouts: "FARRER PARK MRT STATION". The page and LTA know it as "Farrer Park".
const title = s => String(s ?? '').toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Mrt|Lrt|Cte|Pie|Ecp|Aye|Bke|Sle|Tpe|Kje|Kpe|Ue|Nus|Ntu|Ite|Hdb|Cc)\b/g, w => w.toUpperCase());
const stopName = (name, rail) => title(rail ? String(name ?? '').replace(/\s+(MRT|LRT)?\s*STATION$/i, '') : name);

const LINES = {
  NS: ['North South Line', '#d42e12'], EW: ['East West Line', '#009645'], CG: ['East West Line', '#009645'], NE: ['North East Line', '#9900aa'],
  CC: ['Circle Line', '#fa9e0d'], CE: ['Circle Line', '#fa9e0d'], DT: ['Downtown Line', '#005ec4'], TE: ['Thomson-East Coast Line', '#9d5b25'],
  BP: ['Bukit Panjang LRT', '#748477'], SE: ['Sengkang LRT', '#748477'], SW: ['Sengkang LRT', '#748477'], PE: ['Punggol LRT', '#748477'], PW: ['Punggol LRT', '#748477'],
};
const VEHICLE = { BUS: 'BUS', SUBWAY: 'SUBWAY', RAIL: 'RAIL', TRAM: 'LIGHT_RAIL' };
const stop = (s, rail) => ({ name: stopName(s?.name, rail), location: { latLng: { latitude: s?.lat, longitude: s?.lon } } });

function step(leg) {
  const shape = { staticDuration: Math.round((leg.endTime - leg.startTime) / 1000) + 's', polyline: { encodedPolyline: leg.legGeometry?.points ?? '' } };
  if (leg.mode === 'WALK') return { travelMode: 'WALK', ...shape, ...(leg.walk && { polyline: { encodedPolyline: leg.walk.points }, turns: leg.walk.turns }) };
  const rail = leg.mode !== 'BUS', line = String(leg.route ?? ''), [name, color] = (rail && LINES[line]) || [line];
  return { travelMode: 'TRANSIT', ...shape, transitDetails: {
    stopDetails: { departureStop: stop(leg.from, rail), arrivalStop: stop(leg.to, rail), departureTime: new Date(leg.startTime).toISOString(), arrivalTime: new Date(leg.endTime).toISOString() },
    headsign: title(leg.headsign), stopCount: (leg.intermediateStops?.length ?? 0) + 1,
    transitLine: { name, nameShort: line, color, vehicle: { type: VEHICLE[leg.mode] ?? 'OTHER' } },
  } };
}

const turnsOf = d => (d.route_instructions ?? []).flatMap(row => {
  const at = String(row[3]).split(',').map(Number), text = String(row[9] ?? '');
  return text && !/arrived/i.test(text) && at.every(Number.isFinite) ? [{ text, at }] : [];
});

// Walking the whole way, offered beside the rides when the two places are within 2 km in a straight line and the walk is 30 minutes or less.
const metres = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180)) * 111_200;
async function wholeWalk(from, to, signal) {
  if (metres(from, to) > 2000) return null;
  const d = await get(`/api/public/routingsvc/route?routeType=walk&start=${from.join(',')}&end=${to.join(',')}`, AbortSignal.any([signal, AbortSignal.timeout(2500)])).catch(() => null);
  const secs = d?.route_summary?.total_time;
  if (!d?.route_geometry || !(secs <= 1800)) return null;
  const duration = Math.round(secs) + 's';
  return { duration, legs: [{ steps: [{ travelMode: 'WALK', staticDuration: duration, polyline: { encodedPolyline: d.route_geometry }, turns: turnsOf(d) }] }] };
}

// The public transport answer only says "path" for every walk, so turns come from OneMap's walking route, asked leg by leg.
// Its line replaces the leg's own, so the turns sit on it. When it can't be had, or goes a long way round, the leg is left as it was.
async function addTurns(itineraries, signal) {
  const asked = new Map(), limit = AbortSignal.any([signal, AbortSignal.timeout(2500)]);
  const walk = leg => {
    const key = `start=${leg.from?.lat},${leg.from?.lon}&end=${leg.to?.lat},${leg.to?.lon}`;
    if (!asked.has(key) && asked.size < 8) asked.set(key, get('/api/public/routingsvc/route?routeType=walk&' + key, limit).catch(() => null));
    return asked.get(key);
  };
  await Promise.all(itineraries.flatMap(i => i.legs).filter(l => l.mode === 'WALK').map(async leg => {
    const d = await walk(leg), far = d?.route_summary?.total_distance;
    if (!d?.route_geometry || !(far <= leg.distance * 1.3 + 50)) return;
    leg.walk = { points: d.route_geometry, turns: turnsOf(d) };
  }));
}

// Routes leaving now, or [] when OneMap has none or can't be asked. Everything shares one time limit, to answer before the page gives up.
export async function oneMapRoutes(origin, destination, now = Date.now()) {
  if (!hasOneMap()) return [];
  try {
    const signal = AbortSignal.timeout(4500);
    const [from, to] = await Promise.all([position(origin, signal), position(destination, signal)]);
    if (!from || !to) return [];
    const sg = new Date(now + 8 * 36e5).toISOString();
    // Signed in first, so the two questions below don't each sign in.
    await token(signal);
    const onFoot = wholeWalk(from, to, signal);
    const data = await get('/api/public/routingsvc/route?' + new URLSearchParams({
      start: from.join(','), end: to.join(','), routeType: 'pt', mode: 'TRANSIT',
      date: `${sg.slice(5, 7)}-${sg.slice(8, 10)}-${sg.slice(0, 4)}`, time: sg.slice(11, 19), maxWalkDistance: '1500', numItineraries: '3',
    }), signal);
    const itineraries = data?.plan?.itineraries ?? [];
    await addTurns(itineraries, signal);
    const routes = itineraries.map(i => ({ duration: Math.round(i.duration) + 's', legs: [{ steps: i.legs.map(step) }] }));
    // With no rides at all, Google is still asked, as before.
    const walk = routes.length && !itineraries.some(i => i.legs.every(l => l.mode === 'WALK')) && await onFoot;
    return walk ? [...routes, walk] : routes;
  } catch {
    console.error('OneMap failed');
    return [];
  }
}

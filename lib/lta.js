// Live bus arrivals and station crowd levels from LTA DataMall (API guide v6.9, sections 2.1, 2.4, 2.24 and 2.25).
import { STATIONS } from './stations.js';

const BASE = 'https://datamall2.mytransport.sg/ltaodataservice/';
// Either name works in Vercel.
export const ltaKey = () => process.env.LTA_ACCOUNT_KEY || process.env.LTADataMall;
const PAGE = 500, MIN = 60_000, HALF_HOUR = 30 * MIN;

// LTA answers 500 when asked too quickly, so a server error is tried again after a short wait.
async function lta(path) {
  for (let turn = 1; ; turn++) {
    const res = await fetch(BASE + path, {
      headers: { AccountKey: ltaKey().trim(), accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return res.json();
    console.error('LTA status', res.status, path.split('?')[0], (await res.text()).slice(0, 120));
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error('lta'), { code: 'lta_key_refused' });
    if (turn === 3) throw Object.assign(new Error('lta'), { code: 'lta_down' });
    await new Promise(done => setTimeout(done, 250 * turn));
  }
}

// Keeps good answers for a while, shares a request already on its way, and never keeps a failure.
const kept = new Map();
export const forget = () => kept.clear();
function keep(name, ms, load) {
  const hit = kept.get(name);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = load();
  if (kept.size > 300) for (const [k, v] of kept) if (v.until <= Date.now()) kept.delete(k);
  kept.set(name, { until: Date.now() + ms, value });
  value.catch(() => { if (kept.get(name)?.value === value) kept.delete(name); });
  return value;
}

// ---- Buses
const plain = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 110_574, (a[1] - b[1]) * 111_290);

const busStops = () => keep('stops', 24 * 60 * MIN, async () => {
  // One page at a time: asking for all of them at once makes LTA refuse some.
  const stops = [];
  for (let i = 0; i < 30; i++) {
    const page = (await lta('BusStops?$skip=' + i * PAGE)).value ?? [];
    stops.push(...page);
    if (page.length < PAGE) break;
  }
  if (!stops.length) throw Object.assign(new Error('lta'), { code: 'lta_down' });
  return stops.map(s => ({ code: s.BusStopCode, name: s.Description, road: s.RoadName, at: [Number(s.Latitude), Number(s.Longitude)] }));
});

// Every service's stops in order, one list per direction: {"961": [["75009", ...], [...]]}. A list with a page missing would skip stops, so any failure fails it all.
export const busRoutes = () => keep('routes', 24 * 60 * MIN, async () => {
  const down = () => Object.assign(new Error('lta'), { code: 'lta_down' }), rows = [];
  // About 27,000 rows, four pages at a time.
  for (let i = 0, last = false; !last; i += 4) {
    if (i >= 200) throw down();
    const pages = await Promise.all([0, 1, 2, 3].map(async n => (await lta('BusRoutes?$skip=' + (i + n) * PAGE)).value));
    if (!pages.every(Array.isArray)) throw down();
    const short = pages.findIndex(p => p.length < PAGE);
    if (short >= 0 && pages.slice(short + 1).some(p => p.length)) throw down();
    rows.push(...pages.flat()); last = short >= 0;
  }
  if (!rows.length) throw down();
  const services = new Map();
  for (const r of rows.sort((a, b) => a.Direction - b.Direction || a.StopSequence - b.StopSequence)) {
    const ways = services.get(r.ServiceNo) ?? services.set(r.ServiceNo, new Map()).get(r.ServiceNo);
    (ways.get(r.Direction) ?? ways.set(r.Direction, []).get(r.Direction)).push(r.BusStopCode);
  }
  return Object.fromEntries([...services].map(([no, ways]) => [no, [...ways.values()]]));
});

// Stops on opposite sides of a road are close together, so a matching name wins over the nearest point.
export function findStop(stops, name, at) {
  const near = stops.map(s => ({ ...s, d: metres(s.at, at) })).filter(s => s.d <= 200).sort((a, b) => a.d - b.d);
  return near.find(s => plain(s.name) === plain(name)) ?? near.find(s => s.d <= 25) ?? null;
}

const nextBuses = services => services.flatMap(s => [s.NextBus, s.NextBus2, s.NextBus3])
  .map(b => ({ at: Date.parse(b?.EstimatedArrival), load: ['SEA', 'SDA', 'LSD'].includes(b?.Load) ? b.Load : null, tracked: Number(b?.Monitored) === 1, deck: ['SD', 'DD', 'BD'].includes(b?.Type) ? b.Type : null }))
  .filter(b => Number.isFinite(b.at)).sort((a, b) => a.at - b.at).slice(0, 3);

// Every bus stop as [code, name, road, lat, lng], small enough for a phone to keep and search by itself.
export const stopList = async () => (await busStops()).filter(s => /^\d{5}$/.test(s.code) && s.at.every(Number.isFinite))
  .map(s => [s.code, s.name, s.road ?? '', +s.at[0].toFixed(5), +s.at[1].toFixed(5)]);

// Every service at a stop. LTA updates these about every 20 seconds, so people looking at the same stop share an answer.
async function board(code) {
  const data = await keep('stop ' + code, 15_000, () => lta('v3/BusArrival?BusStopCode=' + code));
  return { code, services: (data.Services ?? []).map(s => ({ no: String(s.ServiceNo), to: s.NextBus?.DestinationCode || null, next: nextBuses([s]) }))
    .sort((a, b) => a.no.localeCompare(b.no, 'en', { numeric: true })) };
}
export const boards = codes => settle(codes.map(board));

async function bus({ line, name, lat, lng, headsign }) {
  const stops = await busStops();
  const stop = findStop(stops, name, [lat, lng]);
  if (!stop) return null;
  const data = await lta(`v3/BusArrival?BusStopCode=${stop.code}&ServiceNo=${encodeURIComponent(line)}`);
  let services = (data.Services ?? []).filter(s => plain(s.ServiceNo) === plain(line));
  // Some stops list a service twice, once for each direction.
  if (services.length > 1) {
    const ends = s => plain(stops.find(x => x.code === s.NextBus?.DestinationCode)?.name);
    const right = services.filter(s => headsign && ends(s) === plain(headsign));
    if (right.length) services = right;
  }
  const next = nextBuses(services);
  return { stop: stop.code, next, mixed: services.length > 1 };
}

// ---- Trains
const FEED = { NS: 'NSL', EW: 'EWL', CG: 'CGL', NE: 'NEL', CC: 'CCL', CE: 'CEL', DT: 'DTL', TE: 'TEL', BP: 'BPL', STC: 'SLRT', SE: 'SLRT', SW: 'SLRT', PTC: 'PLRT', PE: 'PLRT', PW: 'PLRT' };
const SERVES = { EW: ['EW', 'CG'], CG: ['CG', 'EW'], CC: ['CC', 'CE'], CE: ['CE', 'CC'] };
const prefix = code => code.match(/^[A-Z]+/)[0];
const station = s => plain(String(s).replace(/\(.*?\)/g, '').replace(/\b(mrt|lrt)\b/gi, '').replace(/\bstation\b/gi, ''));

// Google names the station and line; LTA wants a code. At an interchange the line decides which code.
export function stationCode(name, line) {
  const codes = Object.keys(STATIONS).filter(c => station(STATIONS[c]) === station(name));
  const short = String(line).toUpperCase().match(/^[A-Z]{2}/)?.[0];
  for (const p of SERVES[short] ?? [short]) {
    const code = codes.find(c => prefix(c) === p);
    if (code) return code;
  }
  return codes.length === 1 ? codes[0] : null;
}

const level = v => (['l', 'm', 'h'].includes(v) ? v : null);

async function live(feed) {
  const data = await keep('live ' + feed, MIN, () => lta('PCDRealTime?TrainLine=' + feed));
  return (data.value ?? []).map(r => ({ code: r.Station, from: Date.parse(r.StartTime), to: Date.parse(r.EndTime), level: level(r.CrowdLevel) }));
}

// The guide lists flat fields; the feed nests them as days > Stations > Interval. Both are read.
async function forecast(feed) {
  const data = await keep('forecast ' + feed, 60 * MIN, () => lta('PCDForecast?TrainLine=' + feed));
  return (data.value ?? []).flatMap(d => d.Stations
    ? d.Stations.flatMap(s => (s.Interval ?? []).map(i => ({ code: s.Station, from: Date.parse(i.Start), level: level(i.CrowdLevel) })))
    : [{ code: d.Station, from: Date.parse(d.Start), level: level(d.CrowdLevel) }]);
}

// Half-hours LTA expects at this level, joined into windows.
export function busyWindows(slots, wanted = 'h') {
  const out = [];
  for (const s of slots.filter(s => s.level === wanted).sort((a, b) => a.from - b.from)) {
    const last = out.at(-1);
    if (last && s.from <= last[1]) last[1] = Math.max(last[1], s.from + HALF_HOUR);
    else out.push([s.from, s.from + HALF_HOUR]);
  }
  return out;
}

async function train({ line, name, at }, now) {
  const code = stationCode(name, line);
  if (!code) return null;
  const feed = FEED[prefix(code)];
  const [a, b] = await Promise.allSettled([live(feed), forecast(feed)]);
  if (a.status === 'rejected' && b.status === 'rejected') throw a.reason;
  const current = (a.value ?? []).find(r => r.code === code && r.level && now - r.to < 20 * MIN);
  const slots = (b.value ?? []).filter(r => r.code === code && Number.isFinite(r.from));
  const slot = slots.find(r => r.level && r.from <= at && at < r.from + HALF_HOUR);
  // A live reading describes now, so it is only used for trains leaving soon.
  const pick = current && at - now <= 15 * MIN ? { level: current.level, live: true } : slot ? { level: slot.level, live: false } : null;
  // On a day with no crowded half-hour, the moderate ones are the busiest.
  const busyLevel = ['h', 'm'].find(v => slots.some(r => r.level === v)) ?? null;
  return { code, level: pick?.level ?? null, live: pick?.live ?? false, busy: busyLevel && busyWindows(slots, busyLevel), busyLevel };
}

// Every question gets an answer or null. Only a refused key, or every lookup failing, fails the whole request.
async function settle(asked) {
  const done = await Promise.allSettled(asked);
  const failed = done.filter(d => d.status === 'rejected').map(d => d.reason);
  const refused = failed.find(e => e?.code === 'lta_key_refused');
  if (refused || (failed.length && failed.length === done.length)) throw refused ?? failed[0];
  return done.map(d => d.value ?? null);
}
export const lookUp = (rides, now = Date.now()) => settle(rides.map(r => (r.kind === 'bus' ? bus(r) : train(r, now))));

// ---- Train disruptions (guide section 2.11 and Annex C)
// Status 2 means a disruption or major delay. Status 1 is normal service or minor delays, and can still carry a message.
export async function trainAlerts(now = Date.now()) {
  const data = await keep('alerts', MIN, () => lta('TrainServiceAlerts'));
  const v = [].concat(data.value)[0];
  if (![1, 2].includes(Number(v?.Status))) throw Object.assign(new Error('lta'), { code: 'lta_down' });
  const names = s => [...new Set(String(s ?? '').split(/[,|;]/).map(c => STATIONS[c.trim()] ?? c.trim()).filter(Boolean))];
  const disrupted = Number(v.Status) === 2;
  return {
    disrupted,
    lines: disrupted ? (v.AffectedSegments ?? []).map(s => ({ line: String(s.Line ?? ''), towards: String(s.Direction ?? ''), stations: names(s.Stations), freeBus: Boolean(s.FreePublicBus), shuttle: Boolean(s.FreeMRTShuttle) })) : [],
    // Newest first. Messages from an earlier day are old news.
    messages: (v.Message ?? []).map(m => ({ text: String(m.Content ?? '').trim(), at: Date.parse(String(m.CreatedDate ?? '').replace(' ', 'T') + '+08:00') || null }))
      .filter(m => m.text && (!m.at || now - m.at < 12 * 60 * MIN)).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 3),
  };
}

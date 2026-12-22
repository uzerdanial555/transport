// Checks shared by every server function.
import { createHash, timingSafeEqual } from 'node:crypto';

export const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const inSingapore = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat > 1.15 && lat < 1.48 && lng > 103.59 && lng < 104.1;
const hash = s => createHash('sha256').update(s).digest();

// The page URI-encodes the passcode, because headers cannot carry every character.
function passcode(request) {
  try { return decodeURIComponent(request.headers.get('x-app-passcode') ?? ''); } catch { return ''; }
}

// Returns a refusal, or null when the request may go ahead.
export function refuse(request) {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return reply(403, { error: 'forbidden' });
  const code = process.env.APP_PASSCODE;
  if (code && !timingSafeEqual(hash(passcode(request)), hash(code))) return reply(401, { error: 'passcode' });
  return null;
}

// Returns the parsed body, or null when it is too big or not JSON.
export async function readJson(request) {
  try {
    const raw = await request.text();
    return raw.length > 4000 ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

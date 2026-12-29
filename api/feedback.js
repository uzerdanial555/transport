// GET -> {on}. POST {text, lang, shot?} -> {ok}. Emails what people write in the app, with their screenshot if they add one, through Resend.
// The address it goes to is the FEEDBACK_TO setting, so it is never in the page or in this code. Nothing is stored here.
import { refuse, reply } from '../lib/guard.js';

// The page shrinks a screenshot to well under this before sending it.
const SHOT = 1_500_000, BODY = SHOT + 8000, PER_PERSON = 5, PER_DAY = 50;
function setup() {
  const key = process.env.RESEND_API_KEY || process.env.Resend, to = process.env.FEEDBACK_TO;
  return key && to ? { key, to } : null;
}
const off = () => reply(503, { error: 'no_feedback' });
// Kept in this server's memory only, so it slows a flood down but cannot stop one. Resend's own daily limit is the backstop.
let day = '', counts = new Map(), total = 0;
function allowed(who) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; counts = new Map(); total = 0; }
  const n = (counts.get(who) ?? 0) + 1;
  counts.set(who, n);
  return n <= PER_PERSON && ++total <= PER_DAY;
}
async function body(request) {
  try {
    const raw = await request.text();
    return raw.length > BODY ? null : JSON.parse(raw);
  } catch { return null; }
}

export async function GET(request) {
  return refuse(request) ?? (setup() ? reply(200, { on: true }) : off());
}

export async function POST(request) {
  const refused = refuse(request);
  if (refused) return refused;
  const s = setup();
  if (!s) return off();
  const data = (await body(request)) ?? {};
  const text = typeof data.text === 'string' ? data.text.trim() : '', shot = data.shot ?? '';
  // "/9j/" is how every JPEG starts in base64.
  const picture = typeof shot === 'string' && shot.length <= SHOT && /^\/9j\/[A-Za-z0-9+/]+=*$/.test(shot);
  if (!text || text.length > 1000 || (shot !== '' && !picture)) return reply(400, { error: 'bad_feedback' });
  if (!allowed(request.headers.get('x-real-ip') ?? '')) return reply(429, { error: 'too_many' });
  const lang = ['en', 'zh', 'ms', 'ta'].includes(data.lang) ? data.lang : 'en';
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + s.key, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ from: 'Da Map <onboarding@resend.dev>', to: [s.to], subject: 'Da Map feedback', text: `${text}\n\nApp language: ${lang}`, attachments: picture ? [{ filename: 'screenshot.jpg', content: shot }] : undefined }),
    });
    return r.ok ? reply(200, { ok: true }) : reply(502, { error: 'mail_down' });
  } catch {
    return reply(502, { error: 'mail_down' });
  }
}

// Web push for the stop alert. It carries no message: the phone already has the words, so the server never learns the stop.
import { createECDH, createHmac, createPrivateKey, sign, timingSafeEqual } from 'node:crypto';

export const SITE = () => process.env.SITE_URL || 'https://mapofdan.vercel.app';
const b64 = x => Buffer.from(x).toString('base64url');

// The two settings the alert needs, or null when the owner has not set it up.
export function setup() {
  const token = process.env.QSTASH_TOKEN?.trim(), secret = (process.env.VAPID_PRIVATE_KEY || process.env.upstash)?.trim();
  if (!token || !secret) return null;
  try {
    const curve = createECDH('prime256v1');
    curve.setPrivateKey(Buffer.from(secret, 'base64url'));
    return { token, secret, key: b64(curve.getPublicKey()), queue: (process.env.QSTASH_URL?.trim() || 'https://qstash.upstash.io').replace(/\/$/, '') };
  } catch {
    return null;
  }
}

// Only the push services phones and browsers really use, so the server can't be made to call anything else.
export function pushAddress(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && !u.username && (u.hostname === 'fcm.googleapis.com' || u.hostname === 'updates.push.services.mozilla.com'
      || u.hostname.endsWith('.push.apple.com') || u.hostname.endsWith('.notify.windows.com'));
  } catch {
    return false;
  }
}

// Proves that something was written by this server.
export const seal = (secret, text) => createHmac('sha256', secret).update(text).digest('base64url');
export function sealed(secret, text, mac) {
  const a = Buffer.from(seal(secret, text)), b = Buffer.from(typeof mac === 'string' ? mac : '');
  return a.length === b.length && timingSafeEqual(a, b);
}

// Tells the push service who is sending (VAPID, RFC 8292).
export function authorization({ secret, key }, endpoint, now = Date.now()) {
  const pub = Buffer.from(key, 'base64url');
  const signer = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: secret, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } });
  const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: SITE() }));
  const mac = sign('sha256', Buffer.from(`${head}.${body}`), { key: signer, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64(mac)}, k=${key}`;
}

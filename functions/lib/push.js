// Web Push with the runtime's own crypto: RFC 8291 encryption and RFC 8292 (VAPID) signing.
const enc = new TextEncoder(), cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
export const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const un64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', namedCurve: 'P-256' };

// Only the browsers' own push services, so nobody can aim this at another address
export const goodEndpoint = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && u.length < 900 && /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };

/** The site's signing key. Made once, on first use, and kept in the database. */
export async function keys(db) {
  const read = () => db.prepare("SELECT v FROM meta WHERE k = 'vapid'").first();
  let row = await read();
  if (!row) {
    const jwk = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify'])).privateKey);
    await db.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('vapid', ?)").bind(JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d })).run();
    row = await read();
  }
  const jwk = JSON.parse(row.v);
  return { jwk, pub: b64u(cat(Uint8Array.of(4), un64u(jwk.x), un64u(jwk.y))) };
}
async function hkdf(salt, ikm, info, len) {
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));
}
export async function seal(text, p256dh, auth) {
  const them = un64u(p256dh), pair = await crypto.subtle.generateKey(EC, true, ['deriveBits']), us = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', them, EC, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(un64u(auth), secret, cat(enc.encode('WebPush: info\0'), them, us), 32), salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']), cat(enc.encode(text), Uint8Array.of(2))));
  return cat(salt, Uint8Array.of(0, 0, 16, 0, us.length), us, body);
}
/** Sends one message. Gives back the push service's status: 404 and 410 mean that device is gone. */
export async function send(sub, text, { jwk, pub }) {
  const part = o => b64u(enc.encode(JSON.stringify(o))), head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://tradingflow.pages.dev' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('jwk', jwk, SIGN, false, ['sign']), enc.encode(head));
  const r = await fetch(sub.endpoint, { method: 'POST', body: await seal(text, sub.p256dh, sub.auth), headers: { Authorization: `vapid t=${head}.${b64u(sig)}, k=${pub}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high' } });
  return r.status;
}

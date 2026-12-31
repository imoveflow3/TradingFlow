// Who has paid. Stripe takes the money, D1 remembers who is a member, and a signed
// cookie lets a member's browser load prices, bots and news.
//
// The lock is OFF until PAYWALL is "on" in wrangler.toml AND all three Stripe settings
// exist. A half-finished setup can never lock people out with no way to pay.
export const PRICE = 9, GRACE = 3 * 86400, PASS = 3 * 86400;
const OWNER = '2f2b492c59601bbbcaffc3dedb7a5b21ec80246b8af7ad6854c5fecfc5f816c7'; // the same hash index.html uses
const enc = new TextEncoder(), now = () => Math.floor(Date.now() / 1000), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

export const payReady = env => !!(env.DB && env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_ID && env.STRIPE_WEBHOOK_SECRET);
export const paywallOn = env => env.PAYWALL === 'on' && payReady(env);

const TABLE = 'CREATE TABLE IF NOT EXISTS members (uid TEXT PRIMARY KEY, customer TEXT NOT NULL, sub TEXT NOT NULL, status TEXT NOT NULL, until INTEGER NOT NULL, ending INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)';
let made; const table = db => made ||= db.prepare(TABLE).run().catch(e => { made = null; throw e; });

export async function isOwner(who) { return !!who?.email && who.email_verified !== false && hex(await crypto.subtle.digest('SHA-256', enc.encode(who.email.toLowerCase()))) === OWNER; }
export async function memberOf(db, uid) { await table(db); return db.prepare('SELECT * FROM members WHERE uid = ?').bind(uid).first(); }
export const active = m => !!m && ['active', 'trialing', 'past_due'].includes(m.status) && m.until + GRACE > now();

// ── The pass: uid.expiry.signature ──
let secret; async function key(db) {
  return secret ||= (async () => {
    const read = () => db.prepare("SELECT v FROM meta WHERE k = 'pass'").first(); let row = await read();
    if (!row) { await db.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('pass', ?)").bind(hex(crypto.getRandomValues(new Uint8Array(32)))).run(); row = await read(); }
    return crypto.subtle.importKey('raw', enc.encode(row.v), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  })().catch(e => { secret = null; throw e; });
}
const unhex = s => Uint8Array.from(s.match(/../g) || [], x => parseInt(x, 16));
export async function passFor(db, uid, until) { const exp = Math.min(now() + PASS, until), body = btoa(uid) + '.' + exp; return { exp, value: body + '.' + hex(await crypto.subtle.sign('HMAC', await key(db), enc.encode(body))) }; }
export async function hasPass(request, env) {
  const v = /(?:^|;\s*)tf_pass=([^;]+)/.exec(request.headers.get('Cookie') || '')?.[1]; if (!v) return false;
  const [u, exp, sig, more] = v.split('.'); if (more !== undefined || !/^[0-9a-f]{64}$/.test(sig || '') || !(+exp > now())) return false;
  return crypto.subtle.verify('HMAC', await key(env.DB), unhex(sig), enc.encode(u + '.' + exp));
}

// ── Stripe ──
export async function stripe(env, path, form, method = form ? 'POST' : 'GET') {
  const r = await fetch('https://api.stripe.com/v1/' + path, { method, headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Stripe-Version': '2024-06-20', ...(form && { 'Content-Type': 'application/x-www-form-urlencoded' }) }, body: form && new URLSearchParams(form) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('stripe ' + r.status + ' ' + (j.error?.code || j.error?.type || '')); return j;
}
/** Asks Stripe for the plan as it is now, so messages arriving late or out of order cannot undo a newer one. */
export async function syncPlan(env, id) {
  const s = await stripe(env, 'subscriptions/' + encodeURIComponent(id)), uid = s.metadata?.uid; if (!uid) return null;
  if (!s.items?.data?.some(i => i.price?.id === env.STRIPE_PRICE_ID)) return null; // some other product on the same Stripe account
  await table(env.DB); const until = s.current_period_end || s.items.data[0].current_period_end || 0, was = await memberOf(env.DB, uid);
  if (!was && s.status === 'canceled') return null; // the account was deleted, so nothing about it is kept
  // An old, ended plan never replaces a running one
  if (was && was.sub !== s.id && active(was) && !['active', 'trialing', 'past_due'].includes(s.status)) return was;
  await env.DB.prepare('INSERT INTO members (uid, customer, sub, status, until, ending, at) VALUES (?,?,?,?,?,?,?) ON CONFLICT (uid) DO UPDATE SET customer = excluded.customer, sub = excluded.sub, status = excluded.status, until = excluded.until, ending = excluded.ending, at = excluded.at')
    .bind(uid, typeof s.customer === 'string' ? s.customer : s.customer?.id || '', s.id, s.status, until, s.cancel_at_period_end ? 1 : 0, now()).run();
  return memberOf(env.DB, uid);
}
/** For deleting an account: stops the plan at Stripe first, and only then forgets it. */
export async function endPlan(env, m) {
  if (!['canceled', 'incomplete_expired'].includes(m.status)) {
    const s = await stripe(env, 'subscriptions/' + encodeURIComponent(m.sub));
    if (!['canceled', 'incomplete_expired'].includes(s.status)) await stripe(env, 'subscriptions/' + encodeURIComponent(m.sub), null, 'DELETE');
  }
  await env.DB.prepare('DELETE FROM members WHERE uid = ?').bind(m.uid).run();
}
/** True only when the message was signed with our webhook secret in the last five minutes. */
export async function fromStripe(env, header, text) {
  const parts = (header || '').split(',').map(x => x.split('=')), t = parts.find(x => x[0] === 't')?.[1], sigs = parts.filter(x => x[0] === 'v1').map(x => x[1]);
  if (!/^\d+$/.test(t || '') || Math.abs(now() - t) > 300) return false;
  const k = await crypto.subtle.importKey('raw', enc.encode(env.STRIPE_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  for (const s of sigs) if (/^[0-9a-f]{64}$/.test(s) && await crypto.subtle.verify('HMAC', k, unhex(s), enc.encode(t + '.' + text))) return true;
  return false;
}

// What follows an account between devices, and its phone alerts. Signed-in only.
//   GET  /api/account?key=1            -> the public key browsers need to turn alerts on (open to all)
//   POST /api/account { put, gone }    -> saves changes, answers with everything saved
//   POST /api/account { sub, bots, news } | { unsub } | { test }   -> phone alerts for this device
import { whoIs } from './strategy.js';
import { keys, send, goodEndpoint } from '../lib/push.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const LIMIT = { bot: [40, 20000], run: [24, 80000], doc: [12, 20000] };
export const DOCS = ['watchlist', 'stocks', 'nick', 'cfg', 'cost', 'setup', 'steps', 'guide'];
const b64 = (s, lo, hi) => typeof s === 'string' && s.length >= lo && s.length <= hi && /^[A-Za-z0-9_-]+$/.test(s);

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'off' }, 503);
  return new URL(request.url).searchParams.get('key') ? json({ key: (await keys(env.DB)).pub }) : json({ error: 'bad' }, 400);
}

export async function onRequestPost({ request, env }) {
  const db = env.DB; if (!db) return json({ error: 'off' }, 503);
  const who = await whoIs(request.headers.get('Authorization')); if (!who) return json({ error: 'signin' }, 401);
  const text = await request.text(); if (text.length > 900000) return json({ error: 'big' }, 413);
  let b; try { b = JSON.parse(text); } catch { b = null; } if (!b || typeof b !== 'object') return json({ error: 'bad' }, 400);
  const uid = who.sub, q = (sql, ...a) => db.prepare(sql).bind(...a), now = Math.floor(Date.now() / 1000);

  if (b.sub) {
    const s = b.sub, k = s.keys || {};
    if (!goodEndpoint(s.endpoint) || !b64(k.p256dh, 80, 100) || !b64(k.auth, 16, 40)) return json({ error: 'bad' }, 400);
    await db.batch([q(`INSERT INTO push (endpoint, uid, p256dh, auth, bots, news, at) VALUES (?,?,?,?,?,?,?) ON CONFLICT (endpoint) DO UPDATE SET uid = excluded.uid, p256dh = excluded.p256dh, auth = excluded.auth, bots = excluded.bots, news = excluded.news`,
      s.endpoint, uid, k.p256dh, k.auth, b.bots === false ? 0 : 1, b.news === false ? 0 : 1, now),
      q('DELETE FROM push WHERE uid = ? AND endpoint NOT IN (SELECT endpoint FROM push WHERE uid = ? ORDER BY at DESC, rowid DESC LIMIT 6)', uid, uid)]);
    return json({ ok: true });
  }
  if (b.unsub) { await db.batch([q('DELETE FROM push WHERE endpoint = ? AND uid = ?', String(b.unsub), uid), q('DELETE FROM outbox WHERE endpoint = ?', String(b.unsub))]); return json({ ok: true }); }
  if (b.test) {
    const s = await q('SELECT * FROM push WHERE endpoint = ? AND uid = ?', String(b.test), uid).first(); if (!s) return json({ error: 'gone' }, 404);
    const code = await send(s, JSON.stringify({ title: 'Alerts are on', text: 'This is what a TradingFlow alert looks like.', url: './', id: 'test' }), await keys(db)).catch(() => 0);
    return json({ ok: code >= 200 && code < 300, code });
  }

  const good = x => x && Object.hasOwn(LIMIT, x.kind) && typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) && (x.kind !== 'doc' || DOCS.includes(x.id));
  const put = (Array.isArray(b.put) ? b.put : []).slice(0, 80).filter(x => good(x) && x.body != null), gone = (Array.isArray(b.gone) ? b.gone : []).slice(0, 80).filter(good), jobs = [], full = [];
  if (put.length) {
    const count = Object.fromEntries((await q('SELECT kind, COUNT(*) AS n FROM items WHERE uid = ? AND gone = 0 GROUP BY kind', uid).all()).results.map(r => [r.kind, r.n]));
    for (const x of put) {
      const body = JSON.stringify(x.body), [most, long] = LIMIT[x.kind], rev = Math.min(now + 60, Math.max(0, Math.floor(+x.rev) || 0));
      if (body.length > long || (count[x.kind] || 0) + put.filter(y => y.kind === x.kind).length > most * 2) { full.push(x.id); continue; }
      // A deleted bot stays deleted, and an older copy never replaces a newer one
      jobs.push(q(`INSERT INTO items (uid, kind, id, body, rev) VALUES (?,?,?,?,?) ON CONFLICT (uid, kind, id) DO UPDATE SET body = excluded.body, rev = excluded.rev WHERE items.gone = 0 AND excluded.rev >= items.rev`, uid, x.kind, x.id, body, rev));
    }
  }
  for (const x of gone) jobs.push(q("UPDATE items SET gone = 1, body = '', rev = ? WHERE uid = ? AND kind = ? AND id = ?", now, uid, x.kind, x.id));
  if (jobs.length) await db.batch(jobs);
  const rows = (await q('SELECT kind, id, body, rev FROM items WHERE uid = ? AND gone = 0', uid).all()).results, alerts = (await q('SELECT id, title, text, url, at FROM alerts WHERE uid = ? ORDER BY at DESC LIMIT 30', uid).all()).results;
  return json({ items: rows.map(r => ({ ...r, body: JSON.parse(r.body) })), alerts, full });
}

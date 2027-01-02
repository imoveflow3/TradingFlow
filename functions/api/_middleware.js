// The paywall for data. Everything under /api is for members once it is on, except what is listed here.
import { paywallOn, hasPass } from '../lib/pay.js';
const OPEN = new Set(['pay', 'stripe', 'tick']), TASTE = 'BTCUSD', RANGES = new Set(['NAS100', 'SPX500', 'XAUUSD', 'EURUSD', 'GBPUSD', 'BTCUSD']), SYMS = new Set(['^NDX', '^GSPC', 'HL:GOLD', 'EURUSD=X', 'GBPUSD=X', 'BTC-USD']);
const pay = () => new Response(JSON.stringify({ error: 'pay' }), { status: 402, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function onRequest({ request, env, next }) {
  if (!paywallOn(env)) return next();
  const url = new URL(request.url), q = url.searchParams, name = url.pathname.replace(/^\/api\//, '');
  if (OPEN.has(name) || await hasPass(request, env)) return next();
  // Anyone may delete their account, paid up or not
  if (request.method === 'POST' && name === 'community') { const b = await request.clone().json().catch(() => null); if (b?.do === 'wipe') return next(); }
  if (request.method !== 'GET') return pay();
  if (name === 'account' && q.get('key')) return next();
  // The home page teaser: Bitcoin in full, the six mountains, and only the names of the rest
  if (name === 'board') {
    if (q.get('k')) return q.get('k') === TASTE ? next() : pay();
    const r = await next(); if (!r.ok) return r; const { rows } = await r.json();
    return new Response(JSON.stringify({ teaser: true, rows: rows.map(x => x.k === TASTE ? x : { k: x.k, at: x.at, locked: true, day: RANGES.has(x.k) ? x.day : [] }) }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });
  }
  if (name === 'quotes') { const s = (q.get('symbols') || '').split(',').filter(x => SYMS.has(x)); if (!s.length) return pay(); url.search = '?symbols=' + encodeURIComponent(s.join(',')); return next(new Request(url, { headers: request.headers })); }
  return pay();
}

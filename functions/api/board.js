// GET /api/board        -> every market's score, last 64 hourly candles and six months of closes
// GET /api/board?k=GOLD -> the same for one market, worked out again if it is over a minute old
//
// The home page used to make 84 price requests to work this out in the browser.
// The answers are kept in the database, so a visit is one small request. Rows
// that have aged are refreshed a couple at a time, after the reply is sent.
import { TFS, aggregate, rateTF, compositeOf, verdictOf } from '../../engine.js';
import { loadCandles } from './candles.js';

// The indexes are scored on the index itself, not the future
export const BOARD = { EURUSD: 'EURUSD=X', GBPUSD: 'GBPUSD=X', AUDUSD: 'AUDUSD=X', NZDUSD: 'NZDUSD=X', USDJPY: 'USDJPY=X', USDCHF: 'USDCHF=X', USDCAD: 'USDCAD=X',
  EURGBP: 'EURGBP=X', EURJPY: 'EURJPY=X', GBPJPY: 'GBPJPY=X', XAUUSD: 'HL:GOLD', BTCUSD: 'BTC-USD', SPX500: '^GSPC', NAS100: '^NDX' };
const OLD = 180e3, json = (o, status = 200, age = 0) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': age ? `public, max-age=${age}` : 'no-store' } });
const short = v => +v.toPrecision(7);

async function work(k) {
  const raw = {}, sym = BOARD[k];
  await Promise.all([...new Set(TFS.map(t => t.id))].map(async id => { const { out } = await loadCandles(sym, id); if (out) raw[id] = out; }));
  const rated = TFS.map(t => { const d = raw[t.id], x = d ? rateTF(t.agg > 1 ? aggregate(d, t.agg) : d) : null; return { tf: t.disp, weight: t.weight, rating: x && { score: +x.score.toFixed(3) } }; });
  const comp = compositeOf(rated), src = raw['60m'] || raw['1d']; if (!comp || !src) return null;
  const from = Date.now() / 1000 - 183 * 86400, day = raw['1d'];
  return { k, at: Date.now(), results: rated, lean: +comp.composite.toFixed(4), verdict: verdictOf(comp.composite), hourly: !!raw['60m'],
    hour: Object.fromEntries(['t', 'o', 'h', 'l', 'c'].map(f => [f, src[f].slice(-64).map(short)])), day: day ? day.c.filter((v, i) => day.t[i] > from).map(short) : [] };
}
const store = (db, r) => db.prepare('INSERT INTO board (k, body, at) VALUES (?,?,?) ON CONFLICT (k) DO UPDATE SET body = excluded.body, at = excluded.at').bind(r.k, JSON.stringify(r), r.at).run();

/** Works out the stalest markets again. Marks them first so two visitors never do the same one. */
export async function refresh(db, n) {
  const { results } = await db.prepare("SELECT k, at FROM board WHERE k <> 'news'").all(), have = new Map(results.map(r => [r.k, r.at]));
  const due = Object.keys(BOARD).filter(k => !(Date.now() - have.get(k) < OLD)).sort((a, b) => (have.get(a) || 0) - (have.get(b) || 0)).slice(0, n);
  for (const k of due) {
    const was = have.get(k); if (was) { const { meta } = await db.prepare('UPDATE board SET at = ? WHERE k = ? AND at = ?').bind(Date.now() - OLD + 30e3, k, was).run(); if (!meta.changes) continue; }
    const r = await work(k).catch(() => null); if (r) await store(db, r);
  }
  return due.length;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const k = new URL(request.url).searchParams.get('k'), db = env.DB;
  if (k) {
    if (!Object.hasOwn(BOARD, k)) return json({ error: 'bad market' }, 400);
    const row = db && await db.prepare('SELECT body FROM board WHERE k = ?').bind(k).first().catch(() => null), old = row && JSON.parse(row.body);
    if (old && Date.now() - old.at < 60e3) return json(old, 200, 20);
    const r = await work(k).catch(() => null);
    if (r && db) waitUntil(store(db, r).catch(() => {}));
    return r || old ? json(r || old, 200, 20) : json({ error: 'no prices' }, 502);
  }
  if (!db) return json({ error: 'off' }, 503);
  const { results } = await db.prepare("SELECT body FROM board WHERE k <> 'news'").all();
  waitUntil(refresh(db, 2).catch(() => {}));
  return json({ rows: results.map(r => JSON.parse(r.body)) }, 200, 20);
}

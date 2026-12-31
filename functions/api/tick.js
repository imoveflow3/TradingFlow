// GET /api/tick: the site's heartbeat. Checks practice bots, warns before big news,
// sends waiting alerts, and keeps the price board and news fresh.
// Safe for anyone to call: it does its work at most once every four minutes and says nothing private.
import { BOTS, botById, run, rollup } from '../../bots.js';
import { makeBot, clean } from '../../rules.js';
import { TF, LIST, symOf, nm } from '../../botkit.js';
import { fmt } from '../../viz.js';
import { keys, send } from '../lib/push.js';
import { loadCandles, DEEP_FOR } from './candles.js';
import { refresh } from './board.js';
import { topUp } from './news.js';
import { onRequestGet as calendar } from './calendar.js';

const RUNS = 6, SENDS = 20, A_DAY = 20;
const dec = k => /JPY$/.test(k) ? 3 : k.length === 6 && !/^(BTC|ETH|SOL|XA|SPX|NAS)/.test(k) ? 5 : 2;
const json = o => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// Alerts are named after the candle that gave the signal. That one is finished, so its time never changes.
/** Trades a practice bot opened or closed after `mark`, in plain words. */
export function newsOf(x, d, mark) {
  const bot = x.mine ? makeBot({ id: x.mine.id, spec: clean(x.mine.spec) }) : botById(x.bot); if (!bot) return [];
  const { trades, open } = run(d, bot, x.cfg, { cost: +x.cost || 0, from: +x.from || 0 }), f = v => fmt(v, dec(x.k)), out = [], name = bot.name.slice(0, 40), side = t => t.dir > 0 ? 'buy' : 'sell';
  for (const t of trades) if (t.xt > mark) out.push({ id: `${x.id}-c${d.t[t.i - 1]}`, at: t.xt, title: `${name} closed its ${nm(x.k)} ${side(t)}`, text: `${t.r > 0 ? 'Won' : 'Lost'} ${Math.abs(t.r).toFixed(1)}R at ${f(t.exit)}. Practice money.` });
  if (open && open.t > mark) out.push({ id: `${x.id}-o${d.t[open.i - 1]}`, at: open.t, title: `${name} opened a ${nm(x.k)} ${side(open)}`, text: `In at ${f(open.entry)}, stop ${f(open.sl)}${open.tp == null ? '' : `, target ${f(open.tp)}`}. Practice money.` });
  return out;
}

async function bots(db, now) {
  const { results } = await db.prepare("SELECT uid, id, body, mark FROM items WHERE kind = 'run' AND gone = 0 AND due <= ? AND uid IN (SELECT uid FROM push WHERE bots = 1) ORDER BY due LIMIT ?").bind(now, RUNS).all(), prices = new Map();
  for (const r of results) {
    let x, due = now + 3600, mark = r.mark; const jobs = [];
    try {
      x = JSON.parse(r.body); if (!LIST.includes(x.k) && !/^[A-Z0-9]{2,10}$/.test(x.k) || !Object.hasOwn(TF, x.tf)) throw 0;
      const [iv, secs] = TF[x.tf], deep = x.tf === '1D' || x.cfg?.trend, key = x.k + iv + deep;
      if (!prices.has(key)) prices.set(key, loadCandles(symOf(x.k), iv, deep ? DEEP_FOR[iv] : undefined).then(v => v.out));
      let d = await prices.get(key); if (!d) throw 0; if (x.tf === '4H') d = rollup(d, secs);
      // Look again just after the next candle closes
      due = Math.max(now + 240, (Math.floor(now / secs) + 1) * secs + 20);
      // The first look only notes where things stand, so old trades never arrive as news
      if (mark) for (const n of newsOf(x, d, mark)) jobs.push(db.prepare(`INSERT OR IGNORE INTO alerts (uid, id, title, text, url, at) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM alerts WHERE uid = ? AND at > ?) < ?`).bind(r.uid, n.id, n.title, n.text, './#chart=' + x.k, now, r.uid, now - 86400, A_DAY),
        db.prepare(`INSERT OR IGNORE INTO outbox (endpoint, id, body, at) SELECT p.endpoint, a.id, ?, ? FROM push p JOIN alerts a ON a.uid = p.uid WHERE p.uid = ? AND p.bots = 1 AND a.id = ? AND a.at = ?`).bind(JSON.stringify({ title: n.title, text: n.text, url: './#chart=' + x.k, id: n.id }), now, r.uid, n.id, now));
      mark = Math.max(mark, d.t.at(-2)); // the newest candle is still moving, so look at it again next time
    } catch { /* bad prices or a bot we no longer know: try again later */ }
    jobs.push(db.prepare("UPDATE items SET due = ?, mark = ? WHERE uid = ? AND kind = 'run' AND id = ?").bind(due, mark, r.uid, r.id));
    await db.batch(jobs);
  }
  return results.length;
}

async function events(db, now, ctx) {
  const { events: list = [] } = await (await calendar(ctx)).json();
  for (const e of list) {
    const t = Date.parse(e.date) / 1000; if (e.impact !== 'High' || !(t > now + 60 && t < now + 2100)) continue;
    const id = ('ev-' + t + '-' + e.country + e.title).replace(/[^\w-]/g, '').slice(0, 60), first = await db.prepare('INSERT OR IGNORE INTO meta (k, v) VALUES (?, ?)').bind(id, String(now)).run(); if (!first.meta.changes) continue;
    await db.prepare('INSERT OR IGNORE INTO outbox (endpoint, id, body, at) SELECT endpoint, ?, ?, ? FROM push WHERE news = 1').bind(id, JSON.stringify({ title: `Big news in ${Math.round((t - now) / 60)} minutes`, text: `${String(e.title).slice(0, 80)} (${e.country}). Prices can jump around it.`, url: './news', id }), now).run();
  }
}

async function post(db, now) {
  const { results } = await db.prepare('SELECT o.id, o.body, p.* FROM outbox o JOIN push p ON p.endpoint = o.endpoint WHERE o.at > ? ORDER BY o.at LIMIT ?').bind(now - 5400, SENDS).all(); let sent = 0;
  if (results.length) {
    const key = await keys(db), jobs = [];
    await Promise.all(results.map(async s => {
      const code = await send(s, s.body, key).catch(() => 0), del = (t, w, ...a) => jobs.push(db.prepare(`DELETE FROM ${t} WHERE ${w}`).bind(...a));
      if (code === 404 || code === 410) { del('push', 'endpoint = ?', s.endpoint); del('outbox', 'endpoint = ?', s.endpoint); }
      else if (code >= 200 && code < 500 && code !== 429) { del('outbox', 'endpoint = ? AND id = ?', s.endpoint, s.id); if (code < 300) sent++; else console.log('push refused', code); }
    }));
    if (jobs.length) await db.batch(jobs);
  }
  return sent;
}

export async function onRequestGet(ctx) {
  const db = ctx.env.DB; if (!db) return json({ ok: false });
  const now = Math.floor(Date.now() / 1000), got = await db.prepare("UPDATE meta SET v = ? WHERE k = 'tick' AND CAST(v AS INTEGER) < ?").bind(String(now), now - 235).run();
  if (!got.meta.changes) return json({ ok: true, rested: true });
  const did = {}, step = async (n, f) => { try { did[n] = await f() ?? true; } catch (e) { did[n] = false; console.log('tick', n, e?.message); } };
  await step('bots', () => bots(db, now)); await step('events', () => events(db, now, ctx)); await step('sent', () => post(db, now));
  await step('news', () => topUp(db, new URL(ctx.request.url).origin)); await step('board', () => refresh(db, 1));
  await step('tidy', () => db.batch([db.prepare('DELETE FROM outbox WHERE at < ?').bind(now - 5400), db.prepare('DELETE FROM alerts WHERE at < ?').bind(now - 30 * 86400), db.prepare("DELETE FROM meta WHERE k LIKE 'ev-%' AND CAST(v AS INTEGER) < ?").bind(now - 172800)]).then(() => true));
  return json({ ok: true, did });
}

// A practice bot: pretend money on real prices. Used by the chart page and My Bots,
// so both always show the same trades and the same balance.
import { botById, defaults, upgraded, run } from './bots.js';
import { makeBot } from './rules.js';
import { START, TF, series, slow, cost0 } from './botkit.js';

export const MAX = 12;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const runs = () => load('tf_practice_bots', []);
// It keeps its own copy of the rules, so editing or deleting the original never changes it
export const runBot = x => x.mine ? makeBot(x.mine) : botById(x.bot);
/** The settings someone saved for a bot, or the ones it comes with. */
export function savedCfg(bot, k, tf) {
  const d = defaults(bot, k, tf), c = load('tf_lab_cfg', {})[bot.id + (upgraded(bot, k, tf) ? ':up' : '')] || {};
  return { ...d, ...c, p: { ...d.p, ...c.p } };
}
export const savedCost = k => load('tf_lab_cost', {})[k] ?? cost0(k);
export function newRun(bot, k, tf, { cfg, cost, risk }) {
  const now = Date.now() / 1000;
  return { id: Date.now().toString(36), bot: bot.id, mine: bot.mine && { id: bot.id, spec: bot.mine.spec }, cfg, k, tf, cost, risk, at: now | 0, from: now - TF[tf][1] | 0, done: [] };
}
/** Replays every candle since the last look, so nothing is missed while the page was closed. */
export async function settle(x) {
  // Daily bots and the 200-candle trend need a long run-up to match the backtest
  let d = await series(x.k, x.tf, slow(x.tf) || x.cfg.trend); if (d.t[60] > x.from) d = await series(x.k, x.tf, true);
  const r = run(d, runBot(x), x.cfg, { cost: x.cost, from: x.from });
  return { d, open: r.open, price: d.c.at(-1), from: r.trades.at(-1)?.next, fresh: r.trades.map(({ t, xt, dir, entry, exit, r, why }) => ({ t, xt, dir, entry, exit, r, why })) };
}
/** Adds what settle() found to the saved bot. True if something changed. */
export function keep(x, got) {
  if (got.from == null) return false;
  x.done.push(...got.fresh.filter(t => !x.done.some(o => o.t === t.t))); x.from = got.from; return true;
}
export const balance = (x, list = x.done) => list.reduce((v, t) => v * (1 + x.risk / 100 * t.r), START);
/** How far a trade is in profit at a price, counted in its own risk. */
export const rAt = (o, price, cost) => (o.dir * (price - o.entry) - o.entry * cost / 100) / o.dist;
/** What the account was worth over time: [[seconds, dollars]], open trades included. */
export function curve(x, d, open, now = Date.now() / 1000) {
  const secs = TF[x.tf][1], list = [...x.done].sort((a, b) => a.t - b.t).map(t => ({ ...t, dist: t.r ? (t.dir * (t.exit - t.entry) - t.entry * x.cost / 100) / t.r : 0 })), out = [[x.at, START]];
  let bal = START, j = 0;
  for (; j < list.length && d && list[j].xt < d.t[0]; j++) { bal *= 1 + x.risk / 100 * list[j].r; out.push([list[j].xt, bal]); }
  for (let i = 0; d && i < d.t.length; i++) {
    const end = Math.min(now, d.t[i] + secs); if (end <= x.at) continue;
    while (j < list.length && list[j].xt <= d.t[i]) { bal *= 1 + x.risk / 100 * list[j].r; j++; }
    const on = list[j] && list[j].t <= d.t[i] ? list[j] : open && open.t <= d.t[i] ? open : null;
    out.push([end, on && on.dist > 0 ? bal * (1 + x.risk / 100 * rAt(on, d.c[i], x.cost)) : bal]);
  }
  return out;
}

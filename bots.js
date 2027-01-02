// The bots on the chart page, and the backtest that judges them.
//
// Pure: no fetch, no DOM. The live signals, the practice bots and the backtest
// all call signals() and run() here, so they can never disagree about the rules.
//
// How a trade is simulated:
//   • A signal is read on a finished candle. The trade opens at the NEXT candle's open.
//   • If one candle touches both the stop and the target, the stop is counted.
//   • If price gaps past the stop, the exit is the worse opening price.
//   • A trailing stop only moves after a candle closes, so it never uses a price early.
//   • The cost (spread and fees) comes off every trade.
import { rateTF } from './engine.js';

// ─── INDICATORS: arrays lined up with the candles, null until there is enough data
export function emaA(v, n) {
  const out = Array(v.length).fill(null), k = 2 / (n + 1);
  if (v.length < n) return out;
  let e = 0; for (let i = 0; i < n; i++) e += v[i] / n;
  out[n - 1] = e;
  for (let i = n; i < v.length; i++) out[i] = e = v[i] * k + e * (1 - k);
  return out;
}
export function rsiA(c, n) {
  const out = Array(c.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
    if (i >= n) out[i] = l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l);
  }
  return out;
}
export function atrA(d, n = 14) {
  const out = Array(d.c.length).fill(null); let a = 0;
  for (let i = 1; i < d.c.length; i++) {
    const tr = Math.max(d.h[i] - d.l[i], Math.abs(d.h[i] - d.c[i - 1]), Math.abs(d.l[i] - d.c[i - 1]));
    a = i <= n ? a + tr / n : (a * (n - 1) + tr) / n;
    if (i >= n) out[i] = a;
  }
  return out;
}
const highest = (v, i, n) => { let m = -Infinity; for (let j = i - n; j < i; j++) if (v[j] > m) m = v[j]; return m; };
const lowest = (v, i, n) => { let m = Infinity; for (let j = i - n; j < i; j++) if (v[j] < m) m = v[j]; return m; };

// Minutes since midnight in New York. The offset is looked up once a day.
const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }), nyOff = {};
export function nyMinutes(t) {
  const day = Math.floor(t / 86400);
  if (nyOff[day] == null) { const [h] = nyFmt.format(new Date((day * 86400 + 43200) * 1000)).split(':'); nyOff[day] = (+h - 12) * 60; }
  const m = Math.floor(t / 60) + nyOff[day]; return [m % 1440, Math.floor(m / 1440)];
}

// ─── THE BOTS ────────────────────────────────────────────────
// p: the bot's own numbers [key, label, default, min, max]
// sig(d, p): one entry per candle, 1 buy, -1 sell, 0 nothing, using only candles up to that one
export const BOTS = [
  { id: 'trend', name: 'Trend Rider', draw: 'trend', stop: 1.5, target: 2, p: [['fast', 'Fast average', 9, 2, 100], ['slow', 'Slow average', 21, 5, 300]],
    rule: p => `Buys when the ${p.fast}-candle average crosses above the ${p.slow}-candle average. Sells when it crosses below.`,
    sig: (d, p) => { const f = emaA(d.c, p.fast), s = emaA(d.c, p.slow); return d.c.map((_, i) => i && s[i - 1] != null && f[i - 1] != null ? (f[i] > s[i] && f[i - 1] <= s[i - 1] ? 1 : f[i] < s[i] && f[i - 1] >= s[i - 1] ? -1 : 0) : 0); } },
  { id: 'retest', name: 'Break and Retest', draw: 'retest', stop: 1, target: 2, p: [['swing', 'Swing size', 5, 2, 30], ['wait', 'Candles to wait', 20, 3, 100]],
    rule: p => `Price breaks an old high, comes back to touch it within ${p.wait} candles, and closes above it again: buy. The mirror image is a sell.`,
    sig: (d, p) => {
      const a = atrA(d), out = Array(d.c.length).fill(0), k = p.swing; let hi = null, lo = null, up = null, dn = null;
      for (let i = k * 2; i < d.c.length; i++) {
        // A swing point only counts once k candles after it have closed
        const m = i - k; let isH = true, isL = true;
        for (let j = m - k; j <= i; j++) { if (d.h[j] > d.h[m]) isH = false; if (d.l[j] < d.l[m]) isL = false; }
        if (isH) hi = d.h[m]; if (isL) lo = d.l[m];
        if (a[i] == null) continue;
        if (up && (i - up.i > p.wait || d.c[i] < up.v - a[i])) up = null;
        if (dn && (i - dn.i > p.wait || d.c[i] > dn.v + a[i])) dn = null;
        if (up && i > up.i && d.l[i] <= up.v + .2 * a[i] && d.c[i] > up.v && d.c[i] > d.o[i]) { out[i] = 1; up = null; }
        else if (dn && i > dn.i && d.h[i] >= dn.v - .2 * a[i] && d.c[i] < dn.v && d.c[i] < d.o[i]) { out[i] = -1; dn = null; }
        if (hi != null && d.c[i] > hi) { up = { v: hi, i }; hi = null; }
        if (lo != null && d.c[i] < lo) { dn = { v: lo, i }; lo = null; }
      }
      return out;
    } },
  { id: 'breakout', name: 'Breakout', draw: 'breakout', stop: 1.5, target: 2, p: [['look', 'Candles to look back', 20, 5, 200]],
    rule: p => `Buys when price closes above the highest point of the last ${p.look} candles. Sells when it closes below the lowest.`,
    sig: (d, p) => d.c.map((c, i) => { if (i <= p.look) return 0; const H = highest(d.h, i, p.look), L = lowest(d.l, i, p.look); return c > H && d.c[i - 1] <= highest(d.h, i - 1, p.look) ? 1 : c < L && d.c[i - 1] >= lowest(d.l, i - 1, p.look) ? -1 : 0; }) },
  { id: 'bounce', name: 'Snap Back', draw: 'range', stop: 1.5, target: 1.5, p: [['len', 'RSI length', 14, 2, 50], ['edge', 'Oversold level', 30, 5, 45]],
    rule: p => `RSI measures how stretched price is. Buys when it climbs back above ${p.edge}. Sells when it falls back below ${100 - p.edge}.`,
    sig: (d, p) => { const r = rsiA(d.c, p.len), hi = 100 - p.edge; return d.c.map((_, i) => i && r[i - 1] != null ? (r[i] > p.edge && r[i - 1] <= p.edge ? 1 : r[i] < hi && r[i - 1] >= hi ? -1 : 0) : 0); } },
  { id: 'bands', name: 'Rubber Band', draw: 'tight', stop: 1.5, target: 1.5, p: [['len', 'Band length', 20, 5, 100], ['w', 'Band width', 2, 1, 4, .1]],
    rule: p => `Draws a band ${p.w} deviations around the ${p.len}-candle average. Buys when price dips out of the bottom and closes back inside. Sells at the top.`,
    sig: (d, p) => {
      const up = [], dn = [];
      d.c.forEach((_, i) => { if (i < p.len - 1) { up.push(null); dn.push(null); return; } let m = 0, s = 0; for (let j = i - p.len + 1; j <= i; j++) m += d.c[j] / p.len; for (let j = i - p.len + 1; j <= i; j++) s += (d.c[j] - m) ** 2 / p.len; s = Math.sqrt(s) * p.w; up.push(m + s); dn.push(m - s); });
      return d.c.map((c, i) => i && up[i - 1] != null ? (c > dn[i] && d.c[i - 1] <= dn[i - 1] ? 1 : c < up[i] && d.c[i - 1] >= up[i - 1] ? -1 : 0) : 0);
    } },
  { id: 'momentum', name: 'Momentum Shift', draw: 'diverge', stop: 1.5, target: 2, p: [['fast', 'Fast', 12, 2, 50], ['slow', 'Slow', 26, 5, 100], ['smooth', 'Smoothing', 9, 2, 50]],
    rule: () => 'Uses MACD, which compares two averages to see if a move is speeding up. Buys when it turns up. Sells when it turns down.',
    sig: (d, p) => { const f = emaA(d.c, p.fast), s = emaA(d.c, p.slow), n = Math.max(p.fast, p.slow) - 1, m = d.c.slice(n).map((_, i) => f[i + n] - s[i + n]), g = emaA(m, p.smooth), h = d.c.map((_, i) => i >= n && g[i - n] != null ? m[i - n] - g[i - n] : null); return h.map((v, i) => i && h[i - 1] != null ? (v > 0 && h[i - 1] <= 0 ? 1 : v < 0 && h[i - 1] >= 0 ? -1 : 0) : 0); } },
  { id: 'open', name: 'Opening Bell', draw: 'opening', stop: 1.5, target: 2, max: 900, p: [['mins', 'Opening minutes', 30, 15, 120, 15]],
    rule: p => `Marks the high and low of the first ${p.mins} minutes after 9:30 New York time. Trades the first close outside that box each day.`,
    sig: (d, p) => { let day = null, H, L, done; return d.c.map((c, i) => { const [m, dy] = nyMinutes(d.t[i]); if (m < 570 || m >= 960) return 0; if (dy !== day) { day = dy; H = -Infinity; L = Infinity; done = m > 570 + 15; } if (m < 570 + p.mins) { H = Math.max(H, d.h[i]); L = Math.min(L, d.l[i]); return 0; } if (done || H === -Infinity) return 0; if (c > H) { done = true; return 1; } if (c < L) { done = true; return -1; } return 0; }); } },
  { id: 'score', name: 'Scanner Bot', draw: 'volume', stop: 1.5, target: 2, p: [['edge', 'Score needed', .7, .3, 1, .05]],
    rule: p => `Trades our own market score on this one timeframe. Buys when the score reaches +${p.edge}. Sells at −${p.edge}.`,
    sig: (d, p) => { let was = 0; return d.c.map((_, i) => { if (i < 130) return 0; const a = i - 129, b = i + 1, r = rateTF({ h: d.h.slice(a, b), l: d.l.slice(a, b), c: d.c.slice(a, b) }), v = r ? r.score : 0, now = v >= p.edge ? 1 : v <= -p.edge ? -1 : 0, s = now && now !== was ? now : 0; was = now; return s; }); } },
];
export const botById = id => BOTS.find(b => b.id === id);
// ─── UPGRADED VERSIONS ───────────────────────────────────────
// Same entry method, better exits and filters, for daily candles on four markets.
// Each is the top scorer of about 500 versions on prices BEFORE 2019, then checked
// once on 2019 to 2026 (tools/tune-bots.mjs). seen: that later check. rnd: the
// average for random entries with the same exits, i.e. what the rising market gave away.
export const UP_MARKETS = ['XAUUSD', 'BTCUSD', 'SPX500', 'NAS100'];
export const UPGRADES = {
  trend: { cfg: { p: { fast: 9, slow: 21 }, trend: true, side: 'both', stop: 4, target: 0, trail: true, hold: 0 }, seen: { n: 103, avg: .40, good: 7, years: 8, rnd: .29 } },
  retest: { cfg: { p: { swing: 3, wait: 20 }, trend: false, side: 'buy', stop: 1.5, target: 4, trail: false, hold: 0 }, seen: { n: 145, avg: .64, good: 7, years: 8, rnd: .47 } },
  momentum: { cfg: { p: { fast: 24, slow: 52, smooth: 18 }, trend: true, side: 'both', stop: 2.5, target: 4, trail: false, hold: 0 }, seen: { n: 88, avg: .73, good: 7, years: 8, rnd: .52 } },
  score: { cfg: { p: { edge: .9 }, trend: false, side: 'buy', stop: 4, target: 0, trail: false, hold: 10 }, seen: { n: 186, avg: .13, good: 7, years: 8, rnd: .09 } },
};
// Tried the same way, but the best version did no better than random entries later on
export const NO_UPGRADE = ['breakout', 'bounce', 'bands'];
export const upgraded = (bot, k, tf) => tf === '1D' && UP_MARKETS.includes(k) ? UPGRADES[bot.id] : undefined;
export const defaults = (bot, k, tf) => { if (bot.cfg) return { ...bot.cfg }; const u = upgraded(bot, k, tf); return u ? { ...u.cfg, p: { ...u.cfg.p } } : { p: Object.fromEntries(bot.p.map(x => [x[0], x[2]])), stop: bot.stop, target: bot.target, trail: false, hold: 0, trend: false, side: 'both' }; };

/** The bot's signals after the shared filters: trend only, buys only, sells only. */
export function signals(d, bot, cfg) {
  let s = bot.sig(d, cfg.p);
  if (cfg.trend) { const e = emaA(d.c, 200); s = s.map((v, i) => v && e[i] != null && (v > 0 ? d.c[i] > e[i] : d.c[i] < e[i]) ? v : 0); }
  if (cfg.side !== 'both') s = s.map(v => (cfg.side === 'buy' ? v > 0 : v < 0) ? v : 0);
  return s;
}

// Your own bots can set the stop as a percent, or behind the last few candles
function stopDist(d, i, dir, entry, atr, cfg) {
  if (cfg.stopBy === 'pct') return entry * cfg.stop / 100;
  if (cfg.stopBy === 'swing') return Math.max(dir > 0 ? entry - lowest(d.l, i, Math.min(i, cfg.stop)) : highest(d.h, i, Math.min(i, cfg.stop)) - entry, atr * .25) + atr * .05;
  return atr * cfg.stop;
}

/** Trade every signal. cost is a percent of price per round trip. from: ignore signals before this time. */
export function run(d, bot, cfg, { cost = 0, from = 0, sig: ready, atr } = {}) {
  const s = ready || signals(d, bot, cfg), a = atr || atrA(d), out = bot.exit?.(d, cfg.p), trades = []; let pos = null;
  const close = (i, price, why, next) => {
    const r = (pos.dir * (price - pos.entry) - pos.entry * cost / 100) / pos.dist;
    trades.push({ ...pos, exit: price, xi: i, xt: d.t[i], why, r, next }); pos = null;
  };
  for (let i = 1; i < d.c.length; i++) {
    const sig = d.t[i - 1] >= from ? s[i - 1] : 0;
    if (pos && sig === -pos.dir) close(i, d.o[i], 'signal', d.t[i - 1]);
    if (pos && out && i > pos.i && out[i - 1] & (pos.dir > 0 ? 2 : 1)) close(i, d.o[i], 'signal', d.t[i - 1]);
    if (pos && cfg.hold && i - pos.i >= cfg.hold) close(i, d.o[i], 'time', d.t[i - 1]);
    if (!pos && sig && a[i - 1] > 0) {
      const entry = d.o[i], dist = stopDist(d, i, sig, entry, a[i - 1], cfg);
      pos = { dir: sig, i, t: d.t[i], entry, dist, sl: entry - sig * dist, tp: cfg.target ? entry + sig * dist * cfg.target : null };
    }
    if (!pos) continue;
    const L = pos.dir > 0;
    if (L ? d.l[i] <= pos.sl : d.h[i] >= pos.sl) close(i, L ? Math.min(pos.sl, d.o[i]) : Math.max(pos.sl, d.o[i]), 'stop', d.t[i]);
    else if (pos.tp != null && (L ? d.h[i] >= pos.tp : d.l[i] <= pos.tp)) close(i, pos.tp, 'target', d.t[i]);
    else if (cfg.trail) pos.sl = L ? Math.max(pos.sl, d.c[i] - pos.dist) : Math.min(pos.sl, d.c[i] + pos.dist);
  }
  if (pos) pos.r = (pos.dir * (d.c.at(-1) - pos.entry) - pos.entry * cost / 100) / pos.dist;
  return { trades, open: pos };
}

const sum = t => t.reduce((x, y) => x + y.r, 0);
/** risk: percent of the account put at risk on each trade. */
export function stats(trades, d, { start = 10000, risk = 1 } = {}) {
  let bal = start, peak = start, dd = 0, streak = 0, worst = 0; const curve = [start];
  for (const t of trades) { bal *= 1 + risk / 100 * t.r; curve.push(bal); peak = Math.max(peak, bal); dd = Math.max(dd, 1 - bal / peak); streak = t.r > 0 ? 0 : streak + 1; worst = Math.max(worst, streak); }
  const n = trades.length, win = trades.filter(t => t.r > 0), loss = trades.filter(t => t.r <= 0), avg = n ? sum(trades) / n : 0;
  const sd = n > 1 ? Math.sqrt(trades.reduce((x, t) => x + (t.r - avg) ** 2, 0) / (n - 1)) : 0;
  // The last 30% of the time is the check: did it keep working?
  const cut = d.t[Math.floor(d.t.length * .7)], late = trades.filter(t => t.t >= cut), early = trades.filter(t => t.t < cut);
  const s = { n, win: n ? win.length / n : 0, avg, total: sum(trades), avgWin: win.length ? sum(win) / win.length : 0, avgLoss: loss.length ? sum(loss) / loss.length : 0,
    pf: loss.length && sum(loss) ? sum(win) / -sum(loss) : null, bal, ret: (bal / start - 1) * 100, dd: dd * 100, streak: worst, curve, cut, early: early.length ? sum(early) : 0, late: late.length ? sum(late) : 0, nLate: late.length,
    luck: sd ? avg / (sd / Math.sqrt(n)) : 0, hold: (d.c.at(-1) / d.c[0] - 1) * 100 };
  s.grade = n < 30 ? 'few' : s.total <= 0 || s.ret <= 0 ? 'lost' : s.late <= 0 ? 'faded' : s.luck < 2 ? 'maybe' : 'held';
  return s;
}

/** Join candles into bigger ones on fixed clock edges, so 4-hour candles never shift. */
export function barStart(t, tf) {
  const d = t % 86400 === 82800 ? t + 3600 : t; // currency days are stamped 23:00 in summer
  if (tf === '1W') return (Math.floor((Math.floor(d / 86400) + 3) / 7) * 7 - 3) * 86400; // weeks start on Monday
  if (tf === '1MO') { const x = new Date(d * 1000); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) / 1000; }
  return Math.floor(t / 14400) * 14400;
}
export function rollup(d, secs) {
  const at = typeof secs === 'string' ? t => barStart(t, secs) : t => Math.floor(t / secs) * secs;
  const o = { t: [], o: [], h: [], l: [], c: [] };
  d.t.forEach((t, i) => {
    const b = at(t), n = o.t.length - 1;
    if (o.t[n] === b) { o.h[n] = Math.max(o.h[n], d.h[i]); o.l[n] = Math.min(o.l[n], d.l[i]); o.c[n] = d.c[i]; }
    else { o.t.push(b); o.o.push(d.o[i]); o.h.push(d.h[i]); o.l.push(d.l[i]); o.c.push(d.c[i]); }
  });
  return o;
}

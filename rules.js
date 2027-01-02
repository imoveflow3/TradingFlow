// Build-your-own bots: the building blocks, the plain-words reader, and the
// clean-up that every strategy goes through, whoever or whatever wrote it.
//
// Pure: no fetch, no DOM. Used by the chart page and by functions/api/strategy.js.
//
// Each rule answers one question per candle, using only that candle and earlier
// ones: 1 = true for a buy, 2 = true for a sell (the mirror image), 3 = both.
import { emaA, rsiA, atrA, botById, defaults, nyMinutes } from './bots.js';

const map = (d, f) => d.c.map((_, i) => i ? f(i) : 0);
const two = (buy, sell) => (buy ? 1 : 0) | (sell ? 2 : 0);
const max = (v, a, b) => { let m = -Infinity; for (let j = Math.max(0, a); j < b; j++) if (v[j] > m) m = v[j]; return m; };
const min = (v, a, b) => { let m = Infinity; for (let j = Math.max(0, a); j < b; j++) if (v[j] < m) m = v[j]; return m; };
const fromSig = s => s.map(v => v > 0 ? 1 : v < 0 ? 2 : 0);
const clock = h => `${h % 12 || 12}${h % 24 < 12 ? 'am' : 'pm'}`;
function bands(d, n, w) { return d.c.map((_, i) => { if (i < n - 1) return null; let m = 0, s = 0; for (let j = i - n + 1; j <= i; j++) m += d.c[j] / n; for (let j = i - n + 1; j <= i; j++) s += (d.c[j] - m) ** 2 / n; s = Math.sqrt(s) * w; return [m - s, m + s]; }); }
// The latest swing high and low that had been confirmed by candle i
function swings(d, k) {
  let H = null, L = null;
  return d.c.map((_, i) => { const m = i - k; if (m >= k) { let h = true, l = true; for (let j = m - k; j <= i; j++) { if (d.h[j] > d.h[m]) h = false; if (d.l[j] < d.l[m]) l = false; } if (h) H = { v: d.h[m], i: m }; if (l) L = { v: d.l[m], i: m }; } return [H, L]; });
}

// p: [key, label, default, min, max, step].  say(p, 1) is the buy side, say(p, -1) the sell side.
export const RULES = {
  cross: { name: 'Two averages cross', draw: 'trend', p: [['fast', 'Fast', 9, 2, 200], ['slow', 'Slow', 21, 3, 400]], say: (p, s) => `the ${p.fast} average crosses ${s > 0 ? 'above' : 'below'} the ${p.slow} average`,
    run: (d, p) => { const f = emaA(d.c, p.fast), s = emaA(d.c, p.slow); return map(d, i => f[i - 1] == null || s[i - 1] == null ? 0 : two(f[i] > s[i] && f[i - 1] <= s[i - 1], f[i] < s[i] && f[i - 1] >= s[i - 1])); } },
  above: { name: 'Price above an average', draw: 'trend', p: [['len', 'Average', 200, 2, 400]], say: (p, s) => `price is ${s > 0 ? 'above' : 'below'} the ${p.len} average`,
    run: (d, p) => { const e = emaA(d.c, p.len); return map(d, i => e[i] == null ? 0 : two(d.c[i] > e[i], d.c[i] < e[i])); } },
  stack: { name: 'Fast average above slow', draw: 'trend', p: [['fast', 'Fast', 20, 2, 200], ['slow', 'Slow', 50, 3, 400]], say: (p, s) => `the ${p.fast} average is ${s > 0 ? 'above' : 'below'} the ${p.slow} average`,
    run: (d, p) => { const f = emaA(d.c, p.fast), s = emaA(d.c, p.slow); return map(d, i => f[i] == null || s[i] == null ? 0 : two(f[i] > s[i], f[i] < s[i])); } },
  pullback: { name: 'Pullback to an average', draw: 'trend', p: [['len', 'Average', 20, 2, 400]], say: (p, s) => `price touches the ${p.len} average and closes back ${s > 0 ? 'above' : 'below'} it`,
    run: (d, p) => { const e = emaA(d.c, p.len); return map(d, i => e[i - 1] == null ? 0 : two(d.l[i] <= e[i] && d.c[i] > e[i] && d.c[i - 1] > e[i - 1], d.h[i] >= e[i] && d.c[i] < e[i] && d.c[i - 1] < e[i - 1])); } },
  breakout: { name: 'Breakout', draw: 'breakout', p: [['look', 'Candles back', 20, 2, 300]], say: (p, s) => `price closes ${s > 0 ? 'above the highest high' : 'below the lowest low'} of the last ${p.look} candles`,
    run: (d, p) => map(d, i => i < p.look ? 0 : two(d.c[i] > max(d.h, i - p.look, i), d.c[i] < min(d.l, i - p.look, i))) },
  retest: { name: 'Break and retest', draw: 'retest', p: [['swing', 'Swing size', 5, 2, 30], ['wait', 'Candles to wait', 20, 3, 100]], say: (p, s) => `price breaks ${s > 0 ? 'an old high' : 'an old low'}, comes back to it within ${p.wait} candles and holds`,
    run: (d, p) => fromSig(botById('retest').sig(d, p)) },
  floor: { name: 'Bounce off support', draw: 'range', p: [['look', 'Candles back', 50, 5, 300]], say: (p, s) => `price touches ${s > 0 ? 'support (the low' : 'resistance (the high'} of the last ${p.look} candles) and turns ${s > 0 ? 'up' : 'down'}`,
    run: (d, p) => { const a = atrA(d); return map(d, i => { if (i < p.look || a[i] == null) return 0; const L = min(d.l, i - p.look, i - 2), H = max(d.h, i - p.look, i - 2), z = a[i] * .3; return two(d.l[i] <= L + z && d.c[i] >= L && d.c[i] > d.o[i], d.h[i] >= H - z && d.c[i] <= H && d.c[i] < d.o[i]); }); } },
  sweep: { name: 'Stop hunt', draw: 'range', p: [['look', 'Candles back', 20, 3, 300]], say: (p, s) => `price pokes ${s > 0 ? 'under the low' : 'over the high'} of the last ${p.look} candles and closes back inside`,
    run: (d, p) => map(d, i => { if (i < p.look) return 0; const L = min(d.l, i - p.look, i), H = max(d.h, i - p.look, i); return two(d.l[i] < L && d.c[i] > L, d.h[i] > H && d.c[i] < H); }) },
  fvg: { name: 'Fair value gap', draw: 'retest', p: [['wait', 'Candles to wait', 20, 1, 100]], say: (p, s) => `price comes back into ${s > 0 ? 'an upward' : 'a downward'} gap (FVG) from the last ${p.wait} candles`,
    run: (d, p) => { const a = atrA(d); let up = null, dn = null; return map(d, i => { let r = 0; if (up && i > up.i && d.l[i] <= up.hi) { r |= d.c[i] >= up.lo ? 1 : 0; up = null; } if (dn && i > dn.i && d.h[i] >= dn.lo) { r |= d.c[i] <= dn.hi ? 2 : 0; dn = null; } if (up && i - up.i >= p.wait) up = null; if (dn && i - dn.i >= p.wait) dn = null; if (i > 1 && a[i] && d.l[i] - d.h[i - 2] > a[i] * .1) up = { lo: d.h[i - 2], hi: d.l[i], i }; if (i > 1 && a[i] && d.l[i - 2] - d.h[i] > a[i] * .1) dn = { lo: d.h[i], hi: d.l[i - 2], i }; return r; }); } },
  fib: { name: 'Fib pullback', draw: 'fib', p: [['from', 'From %', 50, 10, 90], ['to', 'To %', 62, 15, 100], ['swing', 'Swing size', 5, 2, 30]], say: (p, s) => `price gives back ${p.from}% to ${p.to}% of the last move ${s > 0 ? 'up' : 'down'}`,
    run: (d, p) => { const w = swings(d, p.swing); return map(d, i => { const [H, L] = w[i]; if (!H || !L || H.v <= L.v) return 0; const g = H.v - L.v; return H.i > L.i ? two(d.l[i] <= H.v - g * p.from / 100 && d.c[i] >= H.v - g * p.to / 100, false) : two(false, d.h[i] >= L.v + g * p.from / 100 && d.c[i] <= L.v + g * p.to / 100); }); } },
  rsi: { name: 'RSI oversold', draw: 'range', p: [['len', 'RSI length', 14, 2, 50], ['level', 'Oversold level', 30, 3, 50]], say: (p, s) => `RSI ${p.len} is ${s > 0 ? 'below ' + p.level : 'above ' + (100 - p.level)}`,
    run: (d, p) => { const r = rsiA(d.c, p.len); return map(d, i => r[i] == null ? 0 : two(r[i] < p.level, r[i] > 100 - p.level)); } },
  rsiTurn: { name: 'RSI turns back up', draw: 'range', p: [['len', 'RSI length', 14, 2, 50], ['level', 'Oversold level', 30, 3, 50]], say: (p, s) => `RSI ${p.len} crosses back ${s > 0 ? 'above ' + p.level : 'below ' + (100 - p.level)}`,
    run: (d, p) => { const r = rsiA(d.c, p.len), h = 100 - p.level; return map(d, i => r[i - 1] == null ? 0 : two(r[i] > p.level && r[i - 1] <= p.level, r[i] < h && r[i - 1] >= h)); } },
  rsiOver: { name: 'RSI shows strength', draw: 'volume', p: [['len', 'RSI length', 14, 2, 50], ['level', 'Above', 50, 40, 95]], say: (p, s) => `RSI ${p.len} is ${s > 0 ? 'above ' + p.level : 'below ' + (100 - p.level)}`,
    run: (d, p) => { const r = rsiA(d.c, p.len); return map(d, i => r[i] == null ? 0 : two(r[i] > p.level, r[i] < 100 - p.level)); } },
  macd: { name: 'MACD cross', draw: 'diverge', p: [['fast', 'Fast', 12, 2, 50], ['slow', 'Slow', 26, 5, 100], ['smooth', 'Smoothing', 9, 2, 50]], say: (p, s) => `MACD turns ${s > 0 ? 'up' : 'down'}`,
    run: (d, p) => fromSig(botById('momentum').sig(d, p)) },
  band: { name: 'Outside the Bollinger band', draw: 'tight', p: [['len', 'Length', 20, 5, 100], ['w', 'Width', 2, .5, 4, .1]], say: (p, s) => `price reaches the ${s > 0 ? 'lower' : 'upper'} Bollinger band (${p.len}, ${p.w})`,
    run: (d, p) => { const b = bands(d, p.len, p.w); return map(d, i => b[i] ? two(d.l[i] <= b[i][0], d.h[i] >= b[i][1]) : 0); } },
  bandBack: { name: 'Back inside the Bollinger band', draw: 'tight', p: [['len', 'Length', 20, 5, 100], ['w', 'Width', 2, .5, 4, .1]], say: (p, s) => `price was outside the ${s > 0 ? 'lower' : 'upper'} Bollinger band (${p.len}, ${p.w}) and closes back inside`,
    run: (d, p) => fromSig(botById('bands').sig(d, p)) },
  score: { name: 'TradingFlow score', draw: 'volume', p: [['edge', 'Score needed', .7, .3, 1, .05]], say: (p, s) => `the TradingFlow market score reaches ${s > 0 ? '+' : '−'}${p.edge}`,
    run: (d, p) => fromSig(botById('score').sig(d, p)) },
  engulf: { name: 'Engulfing candle', draw: 'retest', p: [], say: (p, s) => `a ${s > 0 ? 'bullish' : 'bearish'} engulfing candle closes`,
    run: d => map(d, i => { const [o, c, O, C] = [d.o[i], d.c[i], d.o[i - 1], d.c[i - 1]]; return two(C < O && c > o && c >= O && o <= C, C > O && c < o && c <= O && o >= C); }) },
  pin: { name: 'Hammer or pin bar', draw: 'retest', p: [], say: (p, s) => `a ${s > 0 ? 'hammer (long lower wick)' : 'shooting star (long upper wick)'} closes`,
    run: d => map(d, i => { const r = d.h[i] - d.l[i], b = Math.abs(d.c[i] - d.o[i]), lo = Math.min(d.c[i], d.o[i]) - d.l[i], hi = d.h[i] - Math.max(d.c[i], d.o[i]); return r > 0 && b < r * .4 ? two(lo > r * .55, hi > r * .55) : 0; }) },
  colour: { name: 'Candle closes your way', draw: 'volume', p: [], say: (p, s) => `the candle closes ${s > 0 ? 'green' : 'red'}`, run: d => map(d, i => two(d.c[i] > d.o[i], d.c[i] < d.o[i])) },
  big: { name: 'Big candle', draw: 'volume', p: [['mult', 'Times normal', 1.5, .5, 6, .1]], say: (p, s) => `a big ${s > 0 ? 'green' : 'red'} candle closes (${p.mult} times the usual size)`,
    run: (d, p) => { const a = atrA(d); return map(d, i => a[i - 1] == null ? 0 : two(d.c[i] - d.o[i] > a[i - 1] * p.mult, d.o[i] - d.c[i] > a[i - 1] * p.mult)); } },
  dip: { name: 'Several candles against you', draw: 'range', p: [['n', 'Candles', 3, 2, 10]], say: (p, s) => `${p.n} ${s > 0 ? 'red' : 'green'} candles in a row`,
    run: (d, p) => map(d, i => { let r = i >= p.n, g = r; for (let j = 0; j < p.n && (r || g); j++) { if (d.c[i - j] >= d.o[i - j]) r = false; if (d.c[i - j] <= d.o[i - j]) g = false; } return two(r, g); }) },
  run: { name: 'Several candles your way', draw: 'volume', p: [['n', 'Candles', 3, 2, 10]], say: (p, s) => `${p.n} ${s > 0 ? 'green' : 'red'} candles in a row`,
    run: (d, p) => RULES.dip.run(d, p).map(v => v === 1 ? 2 : v === 2 ? 1 : v) },
  opening: { name: 'Opening range break', draw: 'opening', max: 900, p: [['mins', 'Minutes', 30, 5, 120, 5]], say: (p, s) => `price closes ${s > 0 ? 'above' : 'below'} the first ${p.mins} minutes after the 9:30 New York open`,
    run: (d, p) => fromSig(botById('open').sig(d, p)) },
  hours: { name: 'Only at certain hours', draw: 'opening', max: 3600, p: [['from', 'From hour', 9, 0, 23], ['to', 'To hour', 12, 1, 24]], say: p => `it is between ${clock(p.from)} and ${clock(p.to)} New York time`,
    run: (d, p) => map(d, i => { const h = nyMinutes(d.t[i])[0] / 60; return (p.from < p.to ? h >= p.from && h < p.to : h >= p.from || h < p.to) ? 3 : 0; }) },
};

// True if it happened on this candle or up to ago - 1 candles before it
function mask(d, r) {
  const m = RULES[r.t].run(d, r); if (!(r.ago > 1)) return m;
  return m.map((_, i) => { let v = 0; for (let j = Math.max(0, i - r.ago + 1); j <= i; j++) v |= m[j]; return v; });
}
/** Every rule must be true. A signal fires on the candle where that first happens. */
export function ruleSignals(d, rules) {
  if (!rules.length) return d.c.map(() => 0);
  const ms = rules.map(r => mask(d, r)), all = d.c.map((_, i) => ms.reduce((v, m) => v & m[i], 3));
  return all.map((v, i) => { const n = i ? v & ~all[i - 1] : 0; return n === 1 ? 1 : n === 2 ? -1 : 0; });
}
/** 1: close a sell, 2: close a buy. Any one exit rule is enough. */
export const exitMask = (d, rules) => { const ms = rules.map(r => mask(d, r)); return d.c.map((_, i) => ms.reduce((v, m) => v | m[i], 0)); };

// ─── CLEAN-UP: nothing gets into a bot without passing through here ───────────
const num = (v, def, lo, hi, step = 1) => { v = typeof v === 'string' ? parseFloat(v) : v; if (typeof v !== 'number' || !isFinite(v)) v = def; v = Math.min(hi, Math.max(lo, v)); return step === 1 ? Math.round(v) : +v.toFixed(3); };
const text = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
export const STOPS = { atr: ['× ATR', 1.5, .3, 10, .1], pct: ['% of price', 1, .01, 50, .01], swing: ['candle low or high', 10, 1, 100, 1] };
function cleanRules(list, cap) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter(r => r && Object.hasOwn(RULES, r.t)).map(r => {
    const o = { t: r.t }, lv = parseFloat(r.level);
    // "Overbought at 70" and "oversold at 30" are the same rule seen from two sides
    if ((/^rsi(Turn)?$/.test(r.t) && lv > 50) || (r.t === 'rsiOver' && lv < 40)) r = { ...r, level: 100 - lv };
    for (const [k, , def, lo, hi, step] of RULES[r.t].p) o[k] = num(r[k], def, lo, hi, step);
    if (o.fast >= o.slow) [o.fast, o.slow] = o.fast === o.slow ? [o.fast, o.slow + 1] : [o.slow, o.fast];
    if (o.t === 'fib' && o.from >= o.to) [o.from, o.to] = [Math.max(10, o.to - 10), Math.max(o.from, o.to)];
    o.ago = num(r.ago, 1, 1, 50); return o;
  }).filter(r => { const k = JSON.stringify(r); return !seen.has(k) && seen.add(k); }).slice(0, cap);
}
export function clean(s) {
  s = s && typeof s === 'object' ? s : {}; const by = Object.hasOwn(STOPS, s.stopBy) ? s.stopBy : 'atr', [, def, lo, hi, step] = STOPS[by];
  const exit = cleanRules(s.exit, 3), hold = num(s.hold, 0, 0, 500), way = ['buy', 'sell'].includes(s.side) ? s.side : 'both';
  // A one-way bot with no way to take profit would only ever stop out
  let target = num(s.target, 2, 0, 20, .1); if (!target && way !== 'both' && !exit.length && !hold && s.trail !== true) target = 2;
  return { name: text(s.name, 40) || 'My bot', side: way, rules: cleanRules(s.rules, 6), exit,
    stopBy: by, stop: num(s.stop, def, lo, hi, step), target, trail: s.trail === true, hold };
}
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const phrase = (r, s) => RULES[r.t].say(r, s) + (r.ago > 1 ? ` (in the last ${r.ago} candles)` : '');
export function describe(s) {
  if (!s.rules.length) return 'No entry rule yet.';
  const d = s.side === 'sell' ? -1 : 1;
  return `${d > 0 ? 'Buys' : 'Sells'} when ${list(s.rules.map(r => phrase(r, d)))}.${s.side === 'both' ? ' Sells on the mirror image.' : ''}${s.exit.length ? ` Closes early when ${s.exit.map(r => phrase(r, -d)).join(' or ')}.` : ''}`;
}
// The four shelves on the Community page
export const STYLES = { trend: 'Trend', breakout: 'Breakout', dip: 'Dip and bounce', momentum: 'Momentum' };
const SHELF = { cross: 'trend', above: 'trend', stack: 'trend', breakout: 'breakout', retest: 'breakout', opening: 'breakout', rsiOver: 'momentum', macd: 'momentum', score: 'trend', colour: 'momentum', big: 'momentum', run: 'momentum' };
export function styleOf(s) { const lead = s.rules.find(r => !['hours', 'above', 'stack', 'colour'].includes(r.t)) || s.rules.find(r => r.t !== 'hours'); return lead ? SHELF[lead.t] || 'dip' : 'trend'; }
/** One of TradingFlow's own bots written as rules, so people can copy it and change it. */
const HOUSE = { trend: ['cross', p => p], retest: ['retest', p => p], breakout: ['breakout', p => p], bounce: ['rsiTurn', p => ({ len: p.len, level: p.edge })], bands: ['bandBack', p => p], momentum: ['macd', p => p], open: ['opening', p => p], score: ['score', p => p] };
export function houseSpec(id, k, tf) {
  const b = botById(id), h = HOUSE[id]; if (!b || !h) return null; const c = defaults(b, k, tf);
  return clean({ name: b.name, side: c.side, rules: [{ t: h[0], ...h[1](c.p) }, ...(c.trend ? [{ t: 'above', len: 200 }] : [])], stopBy: 'atr', stop: c.stop, target: c.target, trail: c.trail, hold: c.hold });
}
/** How a bot gets out, in plain words. Works for any cfg. */
export function describeExit(c) {
  const stop = c.stopBy === 'pct' ? `${c.stop}% away` : c.stopBy === 'swing' ? `behind the last ${c.stop > 1 ? c.stop + ' candles' : 'candle'}` : `${c.stop} times a normal candle away`;
  return `Stop ${stop}${c.trail ? ', and it follows price' : ''}. ${c.target ? `Target ${c.target} times the risk.` : 'No fixed target.'}${c.hold ? ` Closes after ${c.hold} candles.` : ''}`;
}
/** A saved strategy as a bot that signals(), run() and the backtest understand. */
export function makeBot(rec) {
  const s = clean(rec.spec), caps = [...s.rules, ...s.exit].map(r => RULES[r.t].max).filter(Boolean);
  return { id: rec.id, name: s.name, mine: rec, p: [], draw: RULES[s.rules[0]?.t]?.draw || 'trend', max: caps.length ? Math.min(...caps) : undefined, rule: () => describe(s),
    sig: (d, p) => ruleSignals(d, p.rules), exit: (d, p) => p.exit.length ? exitMask(d, p.exit) : null,
    cfg: { p: { rules: s.rules, exit: s.exit }, side: s.side, stopBy: s.stopBy, stop: s.stop, target: s.target, trail: s.trail, hold: s.hold, trend: false } };
}

// ─── READING PLAIN WORDS ─────────────────────────────────────
// Handles the usual ways people say these things. Anything it does not
// understand is handed back in missed, never quietly dropped.
const N = '(\\d+(?:\\.\\d+)?)', MA = '(?:-| )?(?:period |day |candle |bar )?(?:ema|sma|ma|moving average|average)s?', AV = `(?:the )?(?:${N}${MA}|(?:ema|sma|ma|moving average) ?\\(?${N}\\)?)`;
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const LAST = `(?:last|past|previous|prior) ${N} ?(?:candles?|bars?|days?|hours?|periods?)?`;
const READ = [ // [pattern, (match numbers, context) => rule]
  [`(?:${AV}|${N}) (?:crosses|crossing|cross|goes|moves) (?:back )?(?:up |down )?(?:above|over|below|under|through) (?:${AV}|(?:the )?${N}\\b)`, n => ({ t: 'cross', fast: n[0], slow: n[1] }), 2],
  [`(?:golden|death) cross`, () => ({ t: 'cross', fast: 50, slow: 200 })],
  [`${N} ?(?:/|and|&) ?${N}${MA} cross(?:over|es|ing)?`, n => ({ t: 'cross', fast: n[0], slow: n[1] }), 2],
  [`${AV} (?:is |stays |being )?(?:above|over|below|under) ${AV}`, n => ({ t: 'stack', fast: n[0], slow: n[1] }), 2],
  [`(?:pull(?:s|ing)?[ -]?backs?|dips?|retrac\\w+|comes? back|touch(?:es)?|bounc\\w+|taps?|retests?|rejects?)[^.,;]{0,22}? ${AV}`, n => ({ t: 'pullback', len: n[0] }), 1],
  [`(?:above|over|below|under) ${AV}`, n => ({ t: 'above', len: n[0] }), 1],
  [`macd[^.,;]{0,40}?(?:cross\\w*|turns?|flips?|up|down|positive|negative|bullish|bearish)|macd`, () => ({ t: 'macd' })],
  [`rsi ?(?:\\(?${N}\\)? )?[^.,;]{0,24}?(?:crosses|cross|comes?|goes|moves|climbs|turns)(?: back)?(?: up| down)? (above|over|below|under|from) ${N}`, (n, c, m) => { const up = /above|over/.test(m), v = n.at(-1); return c === 'exit' ? { t: 'rsi', level: up ? 100 - v : v } : up === (v < 50) ? { t: 'rsiTurn', level: up ? v : 100 - v } : { t: 'rsi', level: up ? 100 - v : v }; }],
  [`rsi ?(?:\\(?${N}\\)? )?[^.,;]{0,24}?(above|over|below|under|hits|reaches|at|less than|more than|greater than|<|>) ?${N}`, (n, c, m) => { const v = n.at(-1), up = /above|over|more|greater|>/.test(m) || (/hits|reaches|at/.test(m) && v > 50), len = n.length > 1 ? n[0] : 14; return !up ? { t: v > 50 ? 'rsiOver' : 'rsi', len, level: v > 50 ? 100 - v : v } : c === 'buy' ? { t: 'rsiOver', len, level: v } : { t: 'rsi', len, level: 100 - v }; }],
  [`(?:rsi )?(?:is |gets |goes )?(?:oversold|overbought)`, () => ({ t: 'rsi', level: 30 })],
  [`(?:break|retest)\\w*[^.;]{0,30}?(?:and|then|,|&)[^.;]{0,30}?(?:retest\\w*|comes? back|pulls? back|returns?)|retest\\w*`, () => ({ t: 'retest' })],
  [`opening range(?: break\\w*)?(?:[^.,;]{0,20}?${N} ?min\\w*)?|orb\\b|(?:first|opening) ${N} ?min\\w*(?: (?:range|candle|high|low|box))*`, n => ({ t: 'opening', mins: n[0] ?? 30 })],
  [`(?:sweeps?|swept|stop hunts?|liquidity (?:grab|sweep)s?|fake ?outs?|false break\\w*|takes? out)(?:[^.;]{0,30}?${LAST})?`, n => ({ t: 'sweep', look: n[0] ?? 20 })],
  [`(?:fair value gaps?|fvgs?|imbalances?)`, () => ({ t: 'fvg' })],
  [`(?:0?\\.)?${N} ?%? fib\\w*(?: (?:pullback|level|retrace\\w*))?|(?:fib\\w*[^.;]{0,14}?)(?:0?\\.|)${N} ?%?(?! ?(?:am|pm|ema|sma|ma|candle))(?: ?(?:to|-|and) ?(?:0?\\.|)${N} ?%?)?|fib\\w*(?: \\w+)?|golden pocket`, n => { const f = v => v < 1 ? v * 100 : v > 100 ? v / 10 : v, a = n[0] ? f(n[0]) : 50; return { t: 'fib', from: Math.round(a) - (n[1] ? 0 : n[0] ? 5 : 0), to: n[1] ? Math.round(f(n[1])) : n[0] ? Math.round(a) + 5 : 62 }; }],
  [`(?:break\\w*|clos\\w+|goes|moves)[^.;,]{0,34}?(?:highs?|lows?|highest|lowest)[^.;,]{0,14}? ${LAST}|${N}[ -](?:day|candle|bar|period|hour)s? (?:high|low)s?(?: break\\w*)?`, n => ({ t: 'breakout', look: n[0] })],
  [`(?:bounc\\w+|touch\\w*|hits?|reject\\w*|taps?|holds?|comes? (?:down |up )?to|at|near|off|from)[^.;,]{0,16}? (?:support|resistance|demand|supply)(?: zone| level| area)?`, () => ({ t: 'floor' })],
  [`break\\w*(?: out| ?outs?)?(?:[^.;,]{0,16}?(?:above|over|below|under|of|through))?(?: (?:the |a |an |old |last |previous |recent |swing |key )*(?:highs?|lows?|resistance|support|range|structure|level))?|new highs?|new lows?|\\bbos\\b`, () => ({ t: 'breakout' })],
  [`(?:upper |lower |bottom |top |outside )?(?:of )?(?:the )?(?:bollinger|bb)(?: bands?)?|(?:upper|lower|bottom|top) bands?`, () => ({ t: 'band' })],
  [`(?:bullish |bearish )?engulf\\w*(?: candles?| bars?)?`, () => ({ t: 'engulf' })],
  [`(?:bullish |bearish )?(?:pin ?bars?|hammers?|shooting stars?|(?:long |big )?(?:lower |upper )?(?:wicks?|rejection candles?)|dojis?)`, () => ({ t: 'pin' })],
  [`${N} (green|red|up|down|bullish|bearish) (?:candles?|bars?|days?)(?: in a row| straight)?`, (n, c, m) => ({ t: (/green|up|bullish/.test(m)) === (c !== 'sell') ? 'run' : 'dip', n: n[0] })],
  [`(?:big|strong|large|huge|displacement) (?:green |red |bullish |bearish |momentum )?(?:candles?|bars?|moves?)|displacement`, () => ({ t: 'big' })],
  [`(?:close\\w* )?(?:green|red|bullish|bearish)(?: candles?| bars?| close)?`, () => ({ t: 'colour' })],
  [`(?:up|down) ?trend|with the trend|trend is (?:up|down)|trending (?:up|down)`, () => ({ t: 'above', len: 200 })],
  [`(?:london)(?: session| open)?`, () => ({ t: 'hours', from: 3, to: 12 })],
  [`(?:new york|ny|us)(?: session| open| hours)`, () => ({ t: 'hours', from: 8, to: 17 })],
  [`(?:asian?|tokyo)(?: session| open)?`, () => ({ t: 'hours', from: 19, to: 4 })],
  [`(?:between|from) ${N}(?::\\d\\d)? ?(am|pm)? ?(?:to|and|-|until) ?${N}(?::\\d\\d)? ?(am|pm)`, (n, c, m) => { const z = [...m.matchAll(/(\d+)(?::\d\d)? ?(am|pm)?/g)], e = z.at(-1)[2], h = q => +q[1] % 12 + ((q[2] || e) === 'pm' ? 12 : 0); return { t: 'hours', from: h(z[0]), to: h(z.at(-1)) || 24 }; }],
];
const RX = READ.map(([src, make, need]) => [new RegExp(`(?:^|\\b|(?<=\\s))(?:${src})`, 'i'), make, need || 0]);
const UNKNOWN = /volume|vwap|order ?blocks?|order ?flow|trend ?lines?|diverg\w*|head and shoulders|wedges?|flags?|triangles?|double (?:top|bottom)s?|news|cpi|fomc|earnings|stochastics?|ichimoku|supertrend|correlat\w*|martingale|average down|grid|partials?|break ?even|scale (?:in|out)/gi;

const FILLER = new Set('buy buys sell sells long short longs shorts when then and the that this with want wait waits for bot trade trades trading enter entry entries exit exits out get close closes closed closing price prices market please only also both way ways during after before once let make take takes candle candles bar bars chart from into has have its are was will would like just first next above below over under stop loss target profit risk reward every time any key level levels zone area back prints print shows show see use using setup strategy goes going you your off'.split(' '));
/** Plain words in, { spec, notes, missed, sure } out. sure is false when a
 * good part of the text matched nothing, so the guess should not be trusted alone. px and pip size turn pips into a distance. */
export function readWords(raw, { px = 0, pip = 0 } = {}) {
  let t = ' ' + String(raw).toLowerCase().replace(/[’']/g, '').replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?= (?:green|red|up|down|bull|bear|candle|bar|time|to one))/g, w => WORDS[w]).replace(/\s+/g, ' ').slice(0, 2000) + ' ';
  const spec = { rules: [], exit: [] }, notes = [], missed = []; let spare = 0;
  const eat = (rx, f) => { const m = t.match(rx); if (!m) return false; f(m); t = t.slice(0, m.index) + ' ~ ' + t.slice(m.index + m[0].length); return true; };
  const n = v => parseFloat(v), dist = (v, u) => /%|percent/.test(u) ? v : px && pip ? v * (/point|\$|dollar/.test(u) ? 1 : pip) / px * 100 : 0;
  const U = '(%|percent|pips?|points?|dollars?)'; let sl = 0, tp = 0;

  // Money rules first, so their numbers are not mistaken for entry rules
  eat(/\b(?:risk|risking|r) ?(?:to|:|\/)? ?(?:reward|r)?(?: ratio)?(?: of)? ?(?:is )?1 ?(?:to|:|\/) ?(\d+(?:\.\d+)?)/, m => { spec.target = n(m[1]); }) || eat(/\b1 ?(?::|to) ?(\d+(?:\.\d+)?)(?: (?:risk|rr|r:r|reward)[\w ]{0,14})?/, m => { spec.target = n(m[1]); }) || eat(/\b(\d+(?:\.\d+)?) ?(?::|to) ?1\b(?: (?:reward|rr|risk)[\w ]{0,14})?/, m => { spec.target = n(m[1]); }) || eat(/\b(?:target|tp|take profits?|profits?)[^.;,~]{0,14}?(\d+(?:\.\d+)?) ?(?:r\b|x\b|times)[^.;,~]{0,16}/, m => { spec.target = n(m[1]); }) || eat(/\b(\d+(?:\.\d+)?) ?r\b(?: target| profit)?/, m => { spec.target = n(m[1]); });
  eat(/\b(?:trail(?:ing)?|move|moving)(?: (?:my|the|a))?(?: stop(?: ?loss)?)[^.;,~]{0,24}|\btrail\w*/, () => { spec.trail = true; });
  // "1% stop, 2% target" or "stop 1%, target 2%": whichever comes first sets the order
  const word = t.search(/\b(?:stop|sl|target|tp|take profit|profit)/), amt = t.search(new RegExp(`${N} ?${U}`)), numFirst = amt >= 0 && amt < word;
  const money = (w, f) => { const a = new RegExp(`\\b(?:${w})[^.;,~]{0,18}?${N} ?${U}`), b = new RegExp(`${N} ?${U} (?:${w})\\b`); eat(numFirst ? b : a, f) || eat(numFirst ? a : b, f); };
  money('stop(?: ?loss)?|sl', m => { sl = dist(n(m[1]), m[2]); });
  money('target|tp|take profits?|profits?', m => { tp = dist(n(m[1]), m[2]); });
  if (sl) { spec.stopBy = 'pct'; spec.stop = sl; if (tp) spec.target = tp / sl; }
  else if (tp) { spec.stopBy = 'pct'; spec.stop = tp / 2; spec.target = 2; notes.push('You gave a target but no stop, so the stop is half the distance of the target.'); }
  if (!sl) eat(/\b(?:stop(?: ?loss)?|sl)[^.;,~]{0,14}?(\d+(?:\.\d+)?) ?x? ?atr/, m => { spec.stopBy = 'atr'; spec.stop = n(m[1]); }) || eat(/\b(?:stop(?: ?loss)?|sl)[^.;~]{0,24}?(?:below|under|above|over|behind|at|past|beyond)[^.;,~]{0,34}?(?:lows?|highs?|swings?|wicks?|candles?|bars?|structure|support|resistance)(?: of the (?:candle|swing|entry))?/, m => { spec.stopBy = 'swing'; const c = m[0].match(/(\d+) ?(?:candles?|bars?|lows?|highs?|wicks?)/); spec.stop = c ? +c[1] : /candle|bar|wick/.test(m[0]) ? 1 : 10; });
  eat(/\b(?:close|exit|hold|sell|get out)[^.;,~]{0,20}?(?:after|for|within)[^.;,~]{0,8}? (\d+) ?(?:candles?|bars?|days?|hours?)/, m => { spec.hold = n(m[1]); });
  const only = t.match(/\b(?:only (?:take |do )?(buy|long|sell|short)s?|(buy|long|sell|short)s? only|(?:no|dont|never) (sell|short|buy|long)\w*)/);
  if (only) t = t.replace(only[0], ' ~ ');

  // Then split into what it buys on, sells on and exits on
  const parts = t.split(/(?=\b(?:buy|(?:im |get |i |then )?out (?:when|if|at|once)|go(?:es)? long|enter long|long(?!er| (?:lower|upper|wick|term|candle))|sell|go(?:es)? short|enter short|short(?! term)|exit|get out|take profit|target|tp|close (?:the|my|it|out|trade|position|when|if)))/);
  const says = { buy: false, sell: false }, got = { buy: [], sell: [], exit: [] };
  for (let part of parts) {
    const c = /^(?:exit|get out|(?:im |get |i |then )?out |take profit|target|tp|close )/.test(part) ? 'exit' : /^(?:sell|go(?:es)? short|enter short|short)/.test(part) ? 'sell' : 'buy';
    if (c === 'sell') says.sell = true; if (/^(?:buy|go|enter|long)/.test(part) && c === 'buy') says.buy = true;
    for (let guard = 0; guard < 12; guard++) {
      let best = null; for (const [rx, make, need] of RX) { const m = part.match(rx); if (m) { const nums = m.slice(1).filter(v => v != null && /^\d/.test(v)).map(n); if (nums.length >= need && (!best || m.index < best.m.index)) best = { m, make, nums }; } }
      if (!best) break;
      got[c].push(best.make(best.nums, c, best.m[0])); part = part.slice(0, best.m.index) + ' ~ ' + part.slice(best.m.index + best.m[0].length);
    }
    for (const m of part.matchAll(UNKNOWN)) missed.push(m[0]);
    spare += part.replace(UNKNOWN, ' ').split(/[^a-z]+/).filter(w => w.length > 2 && !FILLER.has(w)).length;
    if (!part.includes('~') && part.replace(/\b(?:i|want|it|to|the|a|bot|trade|please|buys?|sells?|when|and|then|if|my|on|in|only|or|also|both|ways?)\b|\W/g, '').length > 14) missed.push(part.trim().slice(0, 90));
  }
  if (got.buy.length) {
    spec.rules = got.buy; const kinds = new Set(got.buy.map(r => r.t));
    const odd = got.sell.filter(r => !kinds.has(r.t) && !(kinds.has('rsiTurn') && r.t === 'rsi'));
    if (odd.length && !got.exit.length && !/short/.test(raw.toLowerCase())) { spec.exit = odd; says.sell = false; } // "buy X, sell when Y" means get out
    else { spec.exit = got.exit; if (odd.length) notes.push('Your sell rules are different from your buy rules. This bot sells on the mirror image of the buy rules instead.'); }
  } else { spec.rules = got.sell; spec.exit = got.exit; }
  const o = only && (/^(?:no|dont|never)/.test(only[0]) ? (/buy|long/.test(only[3]) ? 'sell' : 'buy') : /buy|long/.test(only[1] || only[2]) ? 'buy' : 'sell');
  spec.side = o || (says.sell && !says.buy && !got.buy.length ? 'sell' : says.buy && !says.sell ? 'buy' : 'both');
  spec.rules = spec.rules.filter((r, i, a) => !a.slice(i + 1).some(q => q.t === r.t && (r.t !== 'above' || q.len === r.len))); // said twice: keep the last, but two different averages both count
  if (says.sell && got.buy.length && spec.side === 'both' && !/short/i.test(raw)) notes.push('It reads "sell" as opening a sell trade. If you only meant closing the buy, change Trades to Buys only.');
  if (spec.rules.length > 1) { const steps = /\bthen\b|after that|wait for|followed by|first/.test(raw.toLowerCase()), slow = new Set(['above', 'stack', 'hours', 'rsiOver']); spec.rules.slice(0, -1).forEach(r => { if (steps && !slow.has(r.t)) r.ago = 10; }); if (steps && spec.rules.some(r => r.ago)) notes.push('For steps that happen one after another, the earlier ones count for 10 candles.'); }
  if (spec.target == null && !spec.trail && !spec.exit.length && !spec.hold) notes.push('You gave no target, so it aims for twice what it risks.');
  if (spec.target == null && (spec.trail || spec.exit.length || spec.hold)) spec.target = 0;
  if (!spec.stopBy) notes.push('You gave no stop, so it uses 1.5 times the size of a normal candle.');
  return { sure: spare <= 2, spec: clean(spec), notes, missed: [...new Set(missed)].slice(0, 6) };
}

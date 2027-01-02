// Builds desk.json, the real numbers behind the home page. Run: node tools/desk-build.mjs
// 1. The four bots that passed our check, trading four markets from one $10,000 account since 2019.
//    Their settings were picked on prices before 2019. Which bots to keep was decided on the years
//    shown here, so the result flatters them, and the page says so.
// 2. Win rate and win size for every bot and market, winners and losers alike.
// 3. How far four markets move in each hour of the New York day.
import { writeFileSync } from 'node:fs';
import { loadCandles, DEEP_FOR } from '../functions/api/candles.js';
import { BOTS, UPGRADES, UP_MARKETS, defaults, run, stats } from '../bots.js';
import { symOf, cost0 } from '../botkit.js';

const FROM = Date.UTC(2019, 0, 1) / 1000, RISK = 1, START = 10000, sig = v => +v.toPrecision(5);
const need = async (k, iv) => { const { out, attempts } = await loadCandles(symOf(k), iv, DEEP_FOR[iv]); if (!out) throw new Error(k + ' ' + attempts); return out; };
const days = Object.fromEntries(await Promise.all(UP_MARKETS.map(async k => [k, await need(k, '1d')])));

const grid = [], tape = [];
for (const k of UP_MARKETS) for (const b of BOTS.filter(b => !b.max)) {
  const d = days[k], { trades } = run(d, b, defaults(b, k, '1D'), { cost: cost0(k), from: FROM }), s = stats(trades, d);
  grid.push({ k, b: b.id, n: s.n, win: +s.win.toFixed(3), w: +s.avgWin.toFixed(2), l: +-s.avgLoss.toFixed(2), avg: +s.avg.toFixed(2), dd: +s.dd.toFixed(1) });
  if (UPGRADES[b.id]) for (const t of trades) tape.push({ k, b: b.id, t: t.t, xt: t.xt, dir: t.dir, e: sig(t.entry), s: sig(t.entry - t.dir * t.dist), g: t.tp == null ? null : sig(t.tp), x: sig(t.exit), r: +t.r.toFixed(2), why: t.why });
}
// One account: each trade risks 1% of the balance on the day it opens
const steps = [...tape.map((t, i) => [t.t, 1, i]), ...tape.map((t, i) => [t.xt, 0, i])].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
let bal = START, peak = START, dd = 0, most = 0, on = 0; const stake = {};
const shut = i => { bal += stake[i] * tape[i].r; tape[i].usd = stake[i] * tape[i].r; tape[i].stake = stake[i]; tape[i].p = Math.round(stake[i] * tape[i].r); tape[i].bal = Math.round(bal); peak = Math.max(peak, bal); dd = Math.max(dd, 1 - bal / peak); on--; };
for (const [t, open, i] of steps) {
  if (open) { stake[i] = bal * RISK / 100; on++; most = Math.max(most, on); if (tape[i].xt === t) shut(i); }
  else if (stake[i] != null && tape[i].xt > tape[i].t) shut(i);
}
tape.sort((a, b) => a.xt - b.xt);
// The account every second day, open trades counted at that day's price, next to simply holding all four
const DAY = 86400, last = Math.max(...UP_MARKETS.map(k => days[k].t.at(-1))), px = (k, t) => { const d = days[k]; let i = px[k] ?? 0; while (i + 1 < d.t.length && d.t[i + 1] <= t) i++; px[k] = i; return d.c[i]; };
const eq = [], hold = [], base = {}; let top = START, drop = 0, htop = START, hdrop = 0, done = START, next = 0;
for (let t = FROM; t <= last; t += DAY) {
  const now = Object.fromEntries(UP_MARKETS.map(k => [k, px(k, t)])); for (const k of UP_MARKETS) base[k] ??= now[k];
  while (next < tape.length && tape[next].xt <= t) done += tape[next++].usd;
  let e = done; for (let i = next; i < tape.length; i++) { const x = tape[i]; if (x.t <= t) e += x.stake * x.dir * (now[x.k] - x.e) / Math.abs(x.e - x.s); }
  const h = START * UP_MARKETS.reduce((v, k) => v + now[k] / base[k], 0) / UP_MARKETS.length;
  top = Math.max(top, e); drop = Math.max(drop, 1 - e / top); htop = Math.max(htop, h); hdrop = Math.max(hdrop, 1 - h / htop);
  if ((t - FROM) / DAY % 2 === 0 || t + DAY > last) { eq.push(Math.round(e)); hold.push(Math.round(h)); }
}
let run0 = 0, streak = 0; for (const t of tape) { run0 = t.r > 0 ? 0 : run0 + 1; streak = Math.max(streak, run0); }
const wins = tape.filter(t => t.r > 0).length;

const HOURS = ['EURUSD', 'XAUUSD', 'NAS100', 'BTCUSD'], hours = {};
await Promise.all(HOURS.map(async k => {
  const d = await need(k, '60m'), sum = Array(24).fill(0), n = Array(24).fill(0), f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23', weekday: 'short' });
  d.t.forEach((t, i) => { const p = f.formatToParts(t * 1000), h = +p.find(x => x.type === 'hour').value; if (/Sat|Sun/.test(p.find(x => x.type === 'weekday').value)) return; sum[h] += (d.h[i] - d.l[i]) / d.c[i] * 100; n[h]++; });
  hours[k] = sum.map((v, h) => n[h] > 40 ? +(v / n[h]).toFixed(3) : 0);
}));

const candles = {};
for (const k of UP_MARKETS) { const d = days[k], i = Math.max(0, d.t.findIndex(t => t >= FROM) - 210); candles[k] = { t: d.t.slice(i).map(t => Math.round(t / 86400)), ...Object.fromEntries(['o', 'h', 'l', 'c'].map(f => [f, d[f].slice(i).map(sig)])) }; }
const at = Math.max(...Object.values(candles).map(c => c.t.at(-1)));
const out = { from: FROM, to: at * DAY, start: START, risk: RISK, bal: Math.round(bal), n: tape.length, wins, dd: +(drop * 100).toFixed(1), most, streak, eq, hold, holdDd: +(hdrop * 100).toFixed(1),
  tape: tape.map(x => [UP_MARKETS.indexOf(x.k), x.b, x.t / DAY, x.xt / DAY, x.dir, x.e, x.s, x.g, x.x, x.p, x.why.slice(0, 2)]), grid, hours, rnd: Object.fromEntries(Object.entries(UPGRADES).map(([id, u]) => [id, u.seen])), candles };
if (!(out.n > 200 && Object.keys(hours).length === 4 && out.bal > 0)) throw new Error('something is missing, keeping the old file');
writeFileSync(new URL('../desk.json', import.meta.url), JSON.stringify(out));
console.log({ bal: out.bal, n: out.n, wins, dd: out.dd, most, streak, hold: hold.at(-1), holdDd: out.holdDd });

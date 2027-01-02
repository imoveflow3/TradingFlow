// Real-time prices for gold, silver, oil, the S&P 500 and the Nasdaq 100.
// Yahoo hands these out 10 to 30 minutes late, so they come from Hyperliquid, which
// trades them around the clock and publishes every price as it happens (no key).
// Only the hours the real markets are open are kept, so a weekend looks like a weekend.
const API = 'https://api.hyperliquid.xyz/info';
export const HYPER = {
  'HL:GOLD': ['xyz:GOLD', 'GC=F', 17], 'HL:SILVER': ['xyz:SILVER', 'SI=F', 17], 'HL:CL': ['xyz:CL', 'CL=F', 17],
  'HL:SP500': ['xyz:SP500', 'ES=F', 16], 'HL:XYZ100': ['xyz:XYZ100', 'NQ=F', 16],
};
const IV = { '1m': ['1m', 60, 2], '5m': ['5m', 300, 6], '15m': ['15m', 900, 22], '60m': ['1h', 3600, 66] };
const DAY = 86400, HOUR = 3600;

// New York is 4 hours behind London time from the second Sunday of March to the first of November, else 5
function nyOffset(t) {
  const y = new Date(t * 1000).getUTCFullYear(), sun = (m, n) => { const d = new Date(Date.UTC(y, m, 1)).getUTCDay(); return Date.UTC(y, m, 1 + (7 - d) % 7 + (n - 1) * 7) / 1000; };
  return t >= sun(2, 2) + 7 * HOUR && t < sun(10, 1) + 6 * HOUR ? -4 * HOUR : -5 * HOUR;
}
function easter(y) {
  const a = y % 19, b = y / 100 | 0, c = y % 100, d = b >> 2, e = b % 4, g = (8 * b + 13) / 25 | 0, h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * m + 114;
  return Date.UTC(y, (n / 31 | 0) - 1, n % 31 + 1) / 1000;
}
/** The trading day a moment belongs to, as midnight UTC of its date, or 0 while the market is shut. A day runs 6 PM to 5 PM in New York. */
export function tradingDay(t) {
  const ny = t + nyOffset(t), hour = Math.floor(ny % DAY / HOUR); if (hour === 17) return 0;
  const day = Math.floor((ny + 6 * HOUR) / DAY) * DAY, d = new Date(day * 1000), wd = d.getUTCDay(), md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  return wd === 0 || wd === 6 || md === 101 || md === 1225 || day === easter(d.getUTCFullYear()) - 2 * DAY ? 0 : day;
}
const nyClock = (day, hour) => { const t = day + hour * HOUR; return t - nyOffset(t + 5 * HOUR); };
const prevDay = day => { do day -= DAY; while (!tradingDay(nyClock(day, 12))); return day; };
/** The trading day now, or the last one that finished. */
function today(now) { const d = tradingDay(now); if (d) return [d, true]; let x = Math.floor((now + nyOffset(now)) / DAY) * DAY + DAY; do x = prevDay(x); while (nyClock(x, 17) > now); return [x, false]; }

async function snap(coin, interval, from, to) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(6000),
    body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval, startTime: from * 1000, endTime: to * 1000 } }) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return (await r.json()).filter(k => tradingDay(k.t / 1000));
}

export async function hyperQuote(sym, now = Date.now() / 1000) {
  const [coin, , closes] = HYPER[sym], [day, open] = today(now), end = open ? now : nyClock(day, 17) - 1, last = nyClock(prevDay(day), closes);
  const [a, b] = await Promise.all([snap(coin, '1m', end - 1800, end), snap(coin, '15m', last - HOUR, last - 1)]);
  const k = a.at(-1); if (!k) throw new Error('no price');
  const price = +k.c, prev = b.length ? +b.at(-1).c : null;
  return { price, prevClose: prev, changePct: prev ? (price - prev) / prev * 100 : 0, volume: null, marketTime: Math.floor(Math.min(now, k.T / 1000)), open, source: 'hyperliquid' };
}

/** Candles in the same shape as the Yahoo ones. `older(symbol)` brings the years before Hyperliquid began. */
export async function hyperCandles(sym, interval, deep, older, now = Date.now() / 1000) {
  const [coin, fut] = HYPER[sym], daily = interval === '1d' || interval === '1wk', [iv, secs, days] = IV[daily ? '60m' : interval], [day, open] = today(now);
  let first = day; if (!daily && !deep) for (let i = 1; i < days; i++) first = prevDay(first);
  const end = open ? now : nyClock(day, 17) - 1, from = daily || deep ? end - 4990 * secs : nyClock(first - DAY, 18);
  const [raw, old] = await Promise.all([snap(coin, iv, from, end), daily || deep ? older(fut).catch(() => null) : null]);
  const o = { symbol: sym, price: null, t: [], o: [], h: [], l: [], c: [], source: 'hyperliquid' };
  const add = (t, a, b, c, d) => {
    const n = o.t.length - 1;
    if (o.t[n] === t) { o.h[n] = Math.max(o.h[n], b); o.l[n] = Math.min(o.l[n], c); o.c[n] = d; }
    else { o.t.push(t); o.o.push(a); o.h.push(b); o.l.push(c); o.c.push(d); }
  };
  for (const k of raw) { const t = k.t / 1000; add(daily ? tradingDay(t) : t, +k.o, +k.h, +k.l, +k.c); }
  if (daily && o.t.length > 1) for (const f of ['t', 'o', 'h', 'l', 'c']) o[f].shift(); // the oldest day is cut in half
  if (o.t.length < 10) throw new Error('thin');
  if (old) {
    // Futures sit a little above or below this price, so the old candles are moved by that gap, the usual way to join two contracts
    const at = new Map(o.t.map((t, i) => [t, o.c[i]])), key = t => daily ? Math.floor((t + nyOffset(t)) / DAY) * DAY : t, gaps = [];
    old.t.forEach((t, i) => { const c = at.get(key(t)); if (c) gaps.push(c / old.c[i]); });
    const g = gaps.sort((a, b) => a - b)[gaps.length >> 1], keep = []; // a candle with no height is a holiday, not a day of trading
    for (let i = 0; i < old.t.length && key(old.t[i]) < o.t[0]; i++) if (!daily || old.h[i] > old.l[i]) keep.push(i);
    if (g) { o.t = [...keep.map(i => key(old.t[i])), ...o.t]; for (const f of ['o', 'h', 'l', 'c']) o[f] = [...keep.map(i => +(old[f][i] * g).toPrecision(8)), ...o[f]]; }
  }
  o.price = o.c.at(-1);
  return o;
}

// TradingFlow scoring engine — the single copy of the math.
//
// Imported by home.js and lab.js (browser), tools/alert-scan.mjs (the scheduled alert
// job) and tools/backtest.mjs (Node). Keeping one copy is the point: a backtest
// that replays different code than the live scanner proves nothing.
//
// Everything here is pure. No fetch, no DOM, no globals.

// ─── TIMEFRAMES ──────────────────────────────────────────────
// Yahoo interval + weight (higher timeframe = heavier) + display label.
// `agg` aggregates N candles into one (4H is built from 1H).
export const TFS = [
  { id: '1wk', disp: '1W',  weight: 3.0, agg: 1 },
  { id: '1d',  disp: '1D',  weight: 2.5, agg: 1 },
  { id: '60m', disp: '4H',  weight: 2.0, agg: 4 },
  { id: '60m', disp: '1H',  weight: 1.5, agg: 1 },
  { id: '15m', disp: '15M', weight: 1.0, agg: 1 },
  { id: '5m',  disp: '5M',  weight: 0.7, agg: 1 },
  { id: '1m',  disp: '1M',  weight: 0.4, agg: 1 },
];

// ─── INDICATORS ──────────────────────────────────────────────
export function ema(arr, period) {
  if (arr.length < period) return null;
  const k = 2 / (period + 1);
  let e = arr.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < arr.length; i++) e = arr[i] * k + e * (1 - k);
  return e;
}

export function emaSeries(arr, period) {
  if (arr.length < period) return [];
  const k = 2 / (period + 1);
  const out = [];
  let e = arr.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out.push(e);
  for (let i = period; i < arr.length; i++) { e = arr[i] * k + e * (1 - k); out.push(e); }
  return out;
}

export function rsi(closes, period = 14) {
  if (closes.length < period + 1) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gains += d; else losses -= d;
  }
  let ag = gains / period, al = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    ag = (ag * (period - 1) + Math.max(d, 0)) / period;
    al = (al * (period - 1) + Math.max(-d, 0)) / period;
  }
  if (al === 0) return 100;
  return 100 - 100 / (1 + ag / al);
}

export function macdHist(closes) {
  if (closes.length < 35) return null;
  const f = emaSeries(closes, 12), s = emaSeries(closes, 26);
  const align = f.slice(f.length - s.length);
  const macd = align.map((v, i) => v - s[i]);
  if (macd.length < 9) return null;
  const sig = emaSeries(macd, 9);
  return macd[macd.length - 1] - sig[sig.length - 1];
}

export function atr(h, l, c, period = 14) {
  if (c.length < period + 1) return null;
  const trs = [];
  for (let i = 1; i < c.length; i++) {
    trs.push(Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])));
  }
  return trs.slice(-period).reduce((a, b) => a + b, 0) / period;
}

export function aggregate(d, n) {
  const out = { t: [], o: [], h: [], l: [], c: [] };
  for (let i = 0; i + n <= d.c.length; i += n) {
    out.t.push(d.t[i]);
    out.o.push(d.o[i]);
    out.c.push(d.c[i + n - 1]);
    out.h.push(Math.max(...d.h.slice(i, i + n)));
    out.l.push(Math.min(...d.l.slice(i, i + n)));
  }
  return out;
}

// ─── CHART STRUCTURE ─────────────────────────────────────────
// Swing pivots (fractal highs/lows): a bar higher/lower than k bars each side.
export function findPivots(h, l, k = 2) {
  const highs = [], lows = [];
  for (let i = k; i < h.length - k; i++) {
    let isH = true, isL = true;
    for (let j = 1; j <= k; j++) {
      if (h[i] < h[i - j] || h[i] < h[i + j]) isH = false;
      if (l[i] > l[i - j] || l[i] > l[i + j]) isL = false;
    }
    if (isH) highs.push({ i, p: h[i] });
    if (isL) lows.push({ i, p: l[i] });
  }
  return { highs, lows };
}

// Classify trend from the last swings: HH+HL = uptrend, LH+LL = downtrend.
export function readStructure(d) {
  const { highs, lows } = findPivots(d.h, d.l, 2);
  if (highs.length < 2 || lows.length < 2) return null;
  const h1 = highs[highs.length - 1].p, h2 = highs[highs.length - 2].p;
  const l1 = lows[lows.length - 1].p,  l2 = lows[lows.length - 2].p;
  const hh = h1 > h2, hl = l1 > l2, lh = h1 < h2, ll = l1 < l2;
  let trend, label;
  if (hh && hl)      { trend = 'up';    label = 'UPTREND (HH + HL)'; }
  else if (lh && ll) { trend = 'down';  label = 'DOWNTREND (LH + LL)'; }
  else if (hh && ll) { trend = 'range'; label = 'EXPANDING RANGE'; }
  else               { trend = 'range'; label = 'RANGE / CONSOLIDATION'; }

  // nearest support (pivot low below price) and resistance (pivot high above)
  const price = d.c[d.c.length - 1];
  let sup = null, res = null;
  for (const x of lows)  if (x.p < price && (sup == null || x.p > sup)) sup = x.p;
  for (const x of highs) if (x.p > price && (res == null || x.p < res)) res = x.p;

  return { trend, label, sup, res, lastHigh: h1, lastLow: l1 };
}

// Rate one timeframe: indicator votes + chart-structure vote.
export function rateTF(d) {
  const c = d.c;
  if (!c || c.length < 40) return null;
  const price = c[c.length - 1];
  const r = rsi(c);
  const e20 = ema(c, 20), e50 = ema(c, 50) ?? ema(c, Math.min(50, c.length - 1));
  const mh = macdHist(c);
  const st = readStructure(d);
  let votes = 0, total = 0;
  if (r != null)   { total++; if (r > 55) votes++; else if (r < 45) votes--; }
  if (e20 != null) { total++; if (price > e20) votes++; else votes--; }
  if (e20 != null && e50 != null) { total++; if (e20 > e50) votes++; else votes--; }
  if (mh != null)  { total++; if (mh > 0) votes++; else votes--; }
  if (st) { total += 1.5; if (st.trend === 'up') votes += 1.5; else if (st.trend === 'down') votes -= 1.5; }
  if (!total) return null;
  const score = votes / total;
  return { sig: score > 0.25 ? 'bull' : score < -0.25 ? 'bear' : 'neut', score, rsi: r, structure: st };
}

// ─── COMPOSITE + VERDICT ─────────────────────────────────────
// tfResults: [{ weight, rating }] — entries with a null rating are skipped.
export function compositeOf(tfResults) {
  let wsum = 0, sum = 0, used = 0;
  for (const r of tfResults) {
    if (!r.rating) continue;
    sum += r.rating.score * r.weight;
    wsum += r.weight;
    used++;
  }
  if (!used) return null;
  return { composite: sum / wsum, used };
}

export function verdictOf(composite) {
  return composite >= 0.5   ? 'STRONG BUY'  :
         composite >= 0.15  ? 'BUY'         :
         composite <= -0.5  ? 'STRONG SELL' :
         composite <= -0.15 ? 'SELL'        : 'NEUTRAL';
}

// ─── TRADE PLAN ──────────────────────────────────────────────
// `src` is the candle set the plan is measured on (1H, falling back to 1D).
// Returns null when there is not enough data or the verdict is neutral.
export function buildPlan(src, composite) {
  if (!src) return null;
  const a = atr(src.h, src.l, src.c);
  const entry = src.c[src.c.length - 1];
  const e20 = ema(src.c, 20);
  if (!a || !entry) return null;

  const long = composite > 0;
  const st = readStructure(src);
  let tp = long ? entry + 2 * a : entry - 2 * a;
  const sl = long ? entry - 1 * a : entry + 1 * a;
  let tpCapped = false;
  if (st) {
    if (long && st.res != null && st.res < tp && st.res > entry)  { tp = st.res; tpCapped = true; }
    if (!long && st.sup != null && st.sup > tp && st.sup < entry) { tp = st.sup; tpCapped = true; }
  }

  // WHEN TO GET IN: structure first, then EMA20 position.
  let entryMode, entryZoneLo = null, entryZoneHi = null;
  const dist = e20 != null ? Math.abs(entry - e20) : 0;
  const nearWall = st && (long
    ? (st.res != null && st.res - entry < 0.7 * a)
    : (st.sup != null && entry - st.sup < 0.7 * a));
  if (st && ((long && st.trend === 'down') || (!long && st.trend === 'up'))) {
    entryMode = 'structure'; // signal against chart structure — skip
  } else if (nearWall) {
    entryMode = 'wall';      // right against S/R — wait for break or pullback
  } else if (e20 == null || dist <= 0.35 * a) {
    entryMode = 'now';
  } else if (long ? entry > e20 : entry < e20) {
    entryMode = 'pullback';
    entryZoneLo = Math.min(e20, e20 + (long ? 0.25 : -0.25) * a);
    entryZoneHi = Math.max(e20, e20 + (long ? 0.25 : -0.25) * a);
    if (st && long && st.sup != null && Math.abs(st.sup - e20) < a) entryZoneLo = Math.min(entryZoneLo, st.sup);
    if (st && !long && st.res != null && Math.abs(st.res - e20) < a) entryZoneHi = Math.max(entryZoneHi, st.res);
  } else {
    entryMode = 'confirm';   // price on wrong side of EMA20 — wait for reclaim
  }

  // WHEN TO GET OUT (time estimate): TP distance vs average net bar drift.
  const tail = src.c.slice(-40);
  let drift = 0;
  for (let i = 1; i < tail.length; i++) drift += Math.abs(tail[i] - tail[i - 1]);
  drift = drift / (tail.length - 1) || a * 0.5;
  const barsToTp = (2 * a) / drift;
  const hrsLo = Math.max(2, Math.round(barsToTp * 0.8));
  const hrsHi = Math.max(hrsLo + 2, Math.round(barsToTp * 2));

  return {
    entry, tp, sl, atr: a, long,
    rr: ((Math.abs(tp - entry)) / (Math.abs(entry - sl) || 1)).toFixed(1) + ' : 1',
    entryMode, entryZoneLo, entryZoneHi, e20,
    etaLo: hrsLo, etaHi: hrsHi,
    st, tpCapped,
  };
}

// ─── POSITION SIZING ─────────────────────────────────────────
// Dollar value of a 1.00 price move, per contract, for CME futures.
// Source: each exchange's contract spec (point value = tick value / tick size).
export const FUT_POINT_VALUE = {
  'ES=F':  50,      'NQ=F':  20,     'YM=F':  5,      'RTY=F': 50,
  'CL=F':  1000,    'NG=F':  10000,  'GC=F':  100,    'SI=F':  5000,
  '6E=F':  125000,  '6B=F':  62500,  '6J=F':  12500000,
  '6A=F':  100000,  '6C=F':  100000, 'BTC=F': 5,
};

// Micro contract names and their divisor vs the full-size contract.
export const FUT_MICRO = {
  'ES=F':  { name: 'MES', div: 10 }, 'NQ=F': { name: 'MNQ', div: 10 },
  'YM=F':  { name: 'MYM', div: 10 }, 'RTY=F': { name: 'M2K', div: 10 },
  'CL=F':  { name: 'MCL', div: 10 }, 'NG=F': { name: 'MNG', div: 4 },
  'GC=F':  { name: 'MGC', div: 10 }, 'SI=F': { name: 'SIL', div: 5 },
  '6E=F':  { name: 'M6E', div: 10 }, '6B=F': { name: 'M6B', div: 10 },
  '6A=F':  { name: 'M6A', div: 10 }, 'BTC=F': { name: 'MBT', div: 10 },
};

const FX_LOT = 100000; // units of base currency in one standard lot

// Dollar value of a 1.00 price move for one unit of the instrument.
//
// `rates` supplies spot rates for currency conversion, keyed by Yahoo symbol
// (e.g. { 'USDJPY=X': 157.2, 'GBPUSD=X': 1.27 }). Returns null when a rate the
// conversion needs is missing — a wrong size is worse than no size.
export function unitValueUsd(sym, price, rates = {}) {
  if (FUT_POINT_VALUE[sym]) return { value: FUT_POINT_VALUE[sym], unit: 'contract' };
  if (sym === 'BTC-USD') return { value: 1, unit: 'BTC' };
  if (sym === '^GSPC' || sym === '^NDX') return null; // index, not directly tradeable

  const m = /^([A-Z]{3})([A-Z]{3})=X$/.exec(sym);
  if (!m) return null;
  const [, base, quote] = m;

  // Value of a 1.00 move = FX_LOT units of quote currency, converted to USD.
  let quoteToUsd;
  if (quote === 'USD') quoteToUsd = 1;
  else if (rates[quote + 'USD=X']) quoteToUsd = rates[quote + 'USD=X'];
  else if (rates['USD' + quote + '=X']) quoteToUsd = 1 / rates['USD' + quote + '=X'];
  else if (base === 'USD' && price) quoteToUsd = 1 / price; // USDJPY etc. — use own price
  else return null;

  return { value: FX_LOT * quoteToUsd, unit: 'lot' };
}

// Size a position so that a stop-out loses `riskUsd` and no more.
//
// Returns { size, unit, riskPerUnit, stopDist } or { error }. `size` is NOT
// rounded — futures round down to a whole contract, FX rounds to 0.01 lot.
export function positionSize({ sym, entry, sl, riskUsd, rates = {} }) {
  const stopDist = Math.abs(entry - sl);
  if (!(stopDist > 0)) return { error: 'stop distance is zero' };
  if (!(riskUsd > 0)) return { error: 'risk must be positive' };

  const uv = unitValueUsd(sym, entry, rates);
  if (!uv) {
    return { error: sym === '^GSPC' || sym === '^NDX'
      ? 'index is not tradeable — size the ES or NQ future instead'
      : 'no USD conversion rate available for this pair' };
  }

  const riskPerUnit = stopDist * uv.value;
  if (!(riskPerUnit > 0)) return { error: 'cannot value this instrument' };

  const raw = riskUsd / riskPerUnit;
  const micro = FUT_MICRO[sym];
  return {
    size: uv.unit === 'contract' ? Math.floor(raw) : Math.floor(raw * 100) / 100,
    rawSize: raw,
    unit: uv.unit,
    riskPerUnit,
    stopDist,
    // A whole full-size contract is often more than the risk allows; micros let
    // the same dollar risk map onto a tradeable size.
    micro: micro && raw < 1 ? { name: micro.name, size: Math.floor(raw * micro.div) } : null,
  };
}

// ─── DATA FRESHNESS ──────────────────────────────────────────
// How long a candle set is expected to stay current, per interval (ms).
export const INTERVAL_MS = {
  '1m': 60e3, '5m': 300e3, '15m': 900e3, '60m': 3600e3, '1d': 86400e3, '1wk': 604800e3,
};

// Age of the newest candle, and whether it is older than the interval allows.
// `graceFactor` of 2 means a 1m candle is "stale" once it is over 2 minutes old.
export function candleAge(d, interval, now = Date.now(), graceFactor = 2) {
  if (!d || !d.t || !d.t.length) return null;
  const last = d.t[d.t.length - 1] * 1000;
  const ageMs = now - last;
  const budget = (INTERVAL_MS[interval] || 60e3) * graceFactor;
  return { ageMs, stale: ageMs > budget, budgetMs: budget };
}

export function fmtAge(ms) {
  if (ms == null) return '—';
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return s + 's';
  const m = Math.round(s / 60);
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60);
  if (h < 48) return h + 'h ' + (m % 60) + 'm';
  return Math.floor(h / 24) + 'd';
}

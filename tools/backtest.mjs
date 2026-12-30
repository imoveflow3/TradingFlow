#!/usr/bin/env node
// Replay the live scoring engine over history and report whether it made money.
//
//   node tools/backtest.mjs                      # daily driver, 2y, all spot pairs
//   node tools/backtest.mjs --driver 60m         # 1H driver (Yahoo caps this at 3mo)
//   node tools/backtest.mjs --pairs EURUSD=X,GC=F
//   node tools/backtest.mjs --json out.json
//
// It imports engine.js — the same file the live site runs — so the numbers describe
// the live scanner, not a re-implementation of it.
//
// WHAT IT DOES NOT DO (read this before trusting a win rate):
//   • Yahoo only serves 3 months of 60m candles and 2 days of 1m, so a daily
//     driver can only use the 1W and 1D timeframes. The live scanner weights
//     seven. The composite here is a subset of the real one — stated per run.
//   • No spread, commission, slippage or overnight financing.
//   • Fills are assumed at the close of the signal bar, and TP/SL are checked
//     against each later bar's high/low. When a single bar spans both levels
//     the stop is taken first (the pessimistic assumption).
//   • Macro, event-risk and news inputs are not replayed, so the confidence
//     tier is not evaluated — only the technical composite.

import {
  TFS, rateTF, aggregate, compositeOf, verdictOf, buildPlan,
} from '../engine.js';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

const SPOT = [
  'EURUSD=X', 'GBPUSD=X', 'USDJPY=X', 'USDCHF=X', 'AUDUSD=X',
  'USDCAD=X', 'NZDUSD=X', 'EURGBP=X', 'EURJPY=X', 'GBPJPY=X',
  'GC=F', 'BTC-USD', '^GSPC', '^NDX',
];

// How much history Yahoo will serve per interval.
const RANGE_FOR = { '1m': '2d', '5m': '5d', '15m': '1mo', '60m': '3mo', '1d': '2y', '1wk': '10y' };
const BAR_MS = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '60m': 3600e3, '1d': 86400e3, '1wk': 604800e3 };

// ─── ARGS ────────────────────────────────────────────────────
const args = process.argv.slice(2);
const argv = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const DRIVER = argv('driver', '1d');
const PAIRS = argv('pairs', SPOT.join(',')).split(',').map(s => s.trim()).filter(Boolean);
const MAX_HOLD = parseInt(argv('max-hold', '20'), 10);   // driver bars before giving up
const WARMUP = parseInt(argv('warmup', '60'), 10);        // driver bars before first signal
const JSON_OUT = argv('json', null);
const ENTRY_ONLY_NOW = args.includes('--only-now');
// Exclude the "wall" mode (price pinned against support/resistance). The
// scanner tells you to wait on those, so counting them measures advice the
// site never gave.
const SKIP_WALL = args.includes('--tradeable');
// Test whether capping the target at the nearest swing level is what kills the
// payoff: with this flag the target stays at a full 2 ATR.
const NO_TP_CAP = args.includes('--no-tp-cap');

if (!BAR_MS[DRIVER]) {
  console.error('bad --driver ' + DRIVER + ' (use one of: ' + Object.keys(BAR_MS).join(', ') + ')');
  process.exit(1);
}

// Only timeframes at or above the driver can be replayed: a lower timeframe
// would need bars Yahoo no longer serves at that depth.
const CONTEXT_TFS = TFS.filter(tf => BAR_MS[tf.id] * tf.agg >= BAR_MS[DRIVER]);

// ─── DATA ────────────────────────────────────────────────────
async function fetchCandles(symbol, interval) {
  const url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(symbol)
    + '?interval=' + interval + '&range=' + RANGE_FOR[interval];
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(symbol + ' ' + interval + ': HTTP ' + res.status);
  const data = await res.json();
  const r = data?.chart?.result?.[0];
  const q = r?.indicators?.quote?.[0];
  if (!r || !q) throw new Error(symbol + ' ' + interval + ': no data');
  const out = { t: [], o: [], h: [], l: [], c: [] };
  const ts = r.timestamp || [];
  for (let i = 0; i < ts.length; i++) {
    if (q.close[i] == null || q.open[i] == null) continue;
    out.t.push(ts[i]); out.o.push(q.open[i]); out.h.push(q.high[i]);
    out.l.push(q.low[i]); out.c.push(q.close[i]);
  }
  return out;
}

// Bars of `d` that had closed by `tsSec`. Binary search on the timestamp array.
function sliceAsOf(d, tsSec) {
  let lo = 0, hi = d.t.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (d.t[mid] <= tsSec) lo = mid + 1; else hi = mid;
  }
  return { t: d.t.slice(0, lo), o: d.o.slice(0, lo), h: d.h.slice(0, lo), l: d.l.slice(0, lo), c: d.c.slice(0, lo) };
}

// ─── REPLAY ONE PAIR ─────────────────────────────────────────
async function backtestPair(sym) {
  // One fetch per distinct interval, reused for every bar.
  const needed = [...new Set([DRIVER, ...CONTEXT_TFS.map(tf => tf.id)])];
  const raw = {};
  for (const iv of needed) raw[iv] = await fetchCandles(sym, iv);

  const drv = raw[DRIVER];
  const trades = [];
  let skipped = 0;

  for (let i = WARMUP; i < drv.c.length - 1; i++) {
    const now = drv.t[i];

    // Score every replayable timeframe using only bars closed by `now`.
    const tfResults = [];
    for (const tf of CONTEXT_TFS) {
      let d = sliceAsOf(raw[tf.id], now);
      if (tf.agg > 1) d = aggregate(d, tf.agg);
      tfResults.push({ tf: tf.disp, weight: tf.weight, rating: d.c.length >= 40 ? rateTF(d) : null });
    }

    const comp = compositeOf(tfResults);
    if (!comp) continue;
    const verdict = verdictOf(comp.composite);
    if (verdict === 'NEUTRAL') continue;

    // The live site measures the plan on 1H, falling back to 1D. With a daily
    // driver the driver bars ARE the plan source — stated in the report.
    const planSrc = sliceAsOf(drv, now);
    const plan = buildPlan(planSrc, comp.composite);
    if (!plan) continue;

    if (NO_TP_CAP && plan.tpCapped) {
      plan.tp = plan.long ? plan.entry + 2 * plan.atr : plan.entry - 2 * plan.atr;
    }

    // The scanner tells you to wait on these; counting them as entries would
    // credit the engine with trades it told you not to take.
    if (ENTRY_ONLY_NOW && plan.entryMode !== 'now') { skipped++; continue; }
    if (plan.entryMode === 'structure') { skipped++; continue; }
    if (SKIP_WALL && plan.entryMode === 'wall') { skipped++; continue; }

    // Walk forward. Stop first when a bar spans both levels.
    let exit = null;
    for (let j = i + 1; j <= Math.min(i + MAX_HOLD, drv.c.length - 1); j++) {
      const hitSl = plan.long ? drv.l[j] <= plan.sl : drv.h[j] >= plan.sl;
      const hitTp = plan.long ? drv.h[j] >= plan.tp : drv.l[j] <= plan.tp;
      if (hitSl) { exit = { price: plan.sl, bars: j - i, reason: 'stop' }; break; }
      if (hitTp) { exit = { price: plan.tp, bars: j - i, reason: 'target' }; break; }
    }
    const lastJ = Math.min(i + MAX_HOLD, drv.c.length - 1);
    if (!exit) exit = { price: drv.c[lastJ], bars: lastJ - i, reason: 'timeout' };

    const riskPerUnit = Math.abs(plan.entry - plan.sl);
    const pnl = (plan.long ? exit.price - plan.entry : plan.entry - exit.price);
    trades.push({
      sym, t: now, verdict, composite: comp.composite, entryMode: plan.entryMode,
      entry: plan.entry, tp: plan.tp, sl: plan.sl,
      exit: exit.price, reason: exit.reason, bars: exit.bars,
      r: riskPerUnit ? pnl / riskPerUnit : 0,   // result in units of risk
      tfsUsed: comp.used,
    });
  }

  return { trades, skipped };
}

// ─── STATS ───────────────────────────────────────────────────
function stats(trades) {
  const n = trades.length;
  if (!n) return { n: 0 };
  const wins = trades.filter(t => t.r > 0);
  const losses = trades.filter(t => t.r <= 0);
  const sumR = trades.reduce((a, t) => a + t.r, 0);
  const grossWin = wins.reduce((a, t) => a + t.r, 0);
  const grossLoss = Math.abs(losses.reduce((a, t) => a + t.r, 0));

  // Worst peak-to-trough run of the cumulative R curve.
  let peak = 0, equity = 0, maxDd = 0;
  for (const t of trades) {
    equity += t.r;
    peak = Math.max(peak, equity);
    maxDd = Math.max(maxDd, peak - equity);
  }

  return {
    n,
    winRate: wins.length / n,
    expectancyR: sumR / n,
    totalR: sumR,
    profitFactor: grossLoss ? grossWin / grossLoss : (grossWin ? Infinity : 0),
    avgWinR: wins.length ? grossWin / wins.length : 0,
    avgLossR: losses.length ? -grossLoss / losses.length : 0,
    avgBars: trades.reduce((a, t) => a + t.bars, 0) / n,
    maxDrawdownR: maxDd,
    timeouts: trades.filter(t => t.reason === 'timeout').length,
  };
}

const pct = v => (v * 100).toFixed(1) + '%';
const r2 = v => (v >= 0 ? '+' : '') + v.toFixed(2) + 'R';

function printTable(title, groups) {
  console.log('\n' + title);
  console.log('  ' + 'group'.padEnd(16) + 'trades'.padStart(7) + 'win%'.padStart(8) +
    'expectancy'.padStart(12) + 'total'.padStart(10) + 'PF'.padStart(7) + 'avg bars'.padStart(10));
  console.log('  ' + '-'.repeat(70));
  for (const [key, ts] of groups) {
    const s = stats(ts);
    if (!s.n) continue;
    console.log('  ' + key.padEnd(16) +
      String(s.n).padStart(7) +
      pct(s.winRate).padStart(8) +
      r2(s.expectancyR).padStart(12) +
      r2(s.totalR).padStart(10) +
      (s.profitFactor === Infinity ? '∞' : s.profitFactor.toFixed(2)).padStart(7) +
      s.avgBars.toFixed(1).padStart(10));
  }
}

function groupBy(trades, keyFn) {
  const m = new Map();
  for (const t of trades) {
    const k = keyFn(t);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(t);
  }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}

// ─── RUN ─────────────────────────────────────────────────────
const all = [];
let totalSkipped = 0;

console.log('TradingFlow backtest');
console.log('  driver timeframe : ' + DRIVER + ' (range ' + RANGE_FOR[DRIVER] + ')');
console.log('  timeframes scored: ' + CONTEXT_TFS.map(tf => tf.disp).join(', ') +
  '  (live scanner uses all ' + TFS.length + ')');
console.log('  max hold         : ' + MAX_HOLD + ' bars');
console.log('  entries counted  : ' + (ENTRY_ONLY_NOW ? 'only "get in now"'
  : SKIP_WALL ? 'tradeable modes only (now, pullback, confirm)'
  : 'every mode except "against structure"'));
console.log('  target           : ' + (NO_TP_CAP ? '2 ATR, uncapped' : '2 ATR, capped at nearest swing level (live behaviour)'));
console.log('  costs modelled   : none (no spread, commission or slippage)');
console.log('');

for (const sym of PAIRS) {
  try {
    const { trades, skipped } = await backtestPair(sym);
    totalSkipped += skipped;
    all.push(...trades);
    const s = stats(trades);
    console.log('  ' + sym.padEnd(11) + (s.n ? s.n + ' trades, ' + pct(s.winRate) + ' win, ' + r2(s.expectancyR) + ' expectancy' : 'no trades'));
  } catch (e) {
    console.log('  ' + sym.padEnd(11) + 'FAILED — ' + e.message);
  }
}

if (!all.length) {
  console.log('\nNo trades generated. Nothing to report.');
  process.exit(0);
}

const overall = stats(all);
console.log('\n═══ OVERALL ═══');
console.log('  trades          : ' + overall.n + '  (' + totalSkipped + ' signals skipped as untradeable)');
console.log('  win rate        : ' + pct(overall.winRate));
console.log('  expectancy      : ' + r2(overall.expectancyR) + ' per trade');
console.log('  total           : ' + r2(overall.totalR));
console.log('  profit factor   : ' + (overall.profitFactor === Infinity ? '∞' : overall.profitFactor.toFixed(2)));
console.log('  avg win / loss  : ' + r2(overall.avgWinR) + ' / ' + r2(overall.avgLossR));
console.log('  max drawdown    : -' + overall.maxDrawdownR.toFixed(2) + 'R');
console.log('  timed out       : ' + overall.timeouts + ' of ' + overall.n +
  ' (' + pct(overall.timeouts / overall.n) + ') never reached target or stop');

printTable('BY VERDICT', groupBy(all, t => t.verdict));
printTable('BY ENTRY MODE', groupBy(all, t => t.entryMode));
printTable('BY INSTRUMENT', groupBy(all, t => t.sym));

// Does a stronger composite actually predict a better outcome? If these bands
// do not improve monotonically, the verdict thresholds are not earning their keep.
printTable('BY COMPOSITE STRENGTH', groupBy(all, t => {
  const a = Math.abs(t.composite);
  return a >= 0.7 ? '|c| 0.70+' : a >= 0.5 ? '|c| 0.50-0.70' : a >= 0.3 ? '|c| 0.30-0.50' : '|c| 0.15-0.30';
}).sort((x, y) => x[0].localeCompare(y[0])));

console.log('\nExpectancy is in units of risk (R): +0.5R means the average trade');
console.log('made half of what a stop-out would have lost. Anything at or below');
console.log('0.00R is a losing system once spread and commission are added.\n');

if (JSON_OUT) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(JSON_OUT, JSON.stringify({
    config: { driver: DRIVER, range: RANGE_FOR[DRIVER], tfs: CONTEXT_TFS.map(t => t.disp), maxHold: MAX_HOLD, onlyNow: ENTRY_ONLY_NOW },
    overall, trades: all,
  }, null, 2));
  console.log('Wrote ' + JSON_OUT + ' (' + all.length + ' trades).');
}

#!/usr/bin/env node
// Turn a backtest run into the small file the website reads.
//   node tools/backtest.mjs --json /tmp/bt.json && node tools/backtest-summary.mjs /tmp/bt.json
import { readFileSync, writeFileSync } from 'node:fs';

const bt = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const trades = bt.trades.slice().sort((a, b) => a.t - b.t);
const sum = a => a.reduce((x, y) => x + y, 0);
const stat = ts => ({ n: ts.length, win: +(ts.filter(t => t.r > 0).length / ts.length).toFixed(4),
  avgR: +(sum(ts.map(t => t.r)) / ts.length).toFixed(4) });
const group = key => {
  const m = {};
  for (const t of trades) (m[t[key]] ||= []).push(t);
  return Object.entries(m).map(([k, v]) => ({ key: k, ...stat(v) })).sort((a, b) => b.avgR - a.avgR);
};

let eq = 0, peak = 0, dd = 0;
const curve = trades.map(t => { eq += t.r; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); return +eq.toFixed(1); });
const step = Math.max(1, Math.floor(curve.length / 160));
const wins = trades.filter(t => t.r > 0), losses = trades.filter(t => t.r <= 0);

writeFileSync(new URL('../data/backtest.json', import.meta.url), JSON.stringify({
  ranAt: new Date().toISOString().slice(0, 10),
  from: new Date(trades[0].t * 1000).toISOString().slice(0, 10),
  to: new Date(trades.at(-1).t * 1000).toISOString().slice(0, 10),
  timeframes: bt.config.tfs, markets: new Set(trades.map(t => t.sym)).size,
  overall: { ...stat(trades), totalR: +eq.toFixed(1), maxDrawdownR: +dd.toFixed(1),
    avgWinR: +(sum(wins.map(t => t.r)) / wins.length).toFixed(2),
    avgLossR: +(sum(losses.map(t => t.r)) / losses.length).toFixed(2) },
  byMarket: group('sym'), byEntry: group('entryMode'),
  curve: curve.filter((_, i) => i % step === 0 || i === curve.length - 1),
}, null, 1) + '\n');
console.log('wrote data/backtest.json');

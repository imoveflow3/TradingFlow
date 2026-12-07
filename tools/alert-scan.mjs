#!/usr/bin/env node
// Run the scan without a browser and push a message when a setup fires.
//
//   node tools/alert-scan.mjs --dry-run              # print, send nothing
//   node tools/alert-scan.mjs                        # send via $TF_WEBHOOK_URL
//   node tools/alert-scan.mjs --market futures
//   node tools/alert-scan.mjs --modes pullback,confirm --min BUY
//
// Runs in GitHub Actions on a schedule (.github/workflows/alerts.yml) so the
// site is useful while the tab is closed. The compute is here rather than in a
// Cloudflare Function because scoring 14 instruments across 7 timeframes is far
// past the Workers CPU budget.
//
// The default mode filter (now, pullback, confirm — everything except "wall")
// is the one filter the backtest supports: those three modes are positive
// before costs, while "wall" is -0.05R over 9,620 replayed trades. The edge is
// thin (+0.06R) and costs are not modelled, so treat an alert as "go look at
// the chart", not "take this".

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { TFS, rateTF, aggregate, compositeOf, verdictOf, buildPlan, candleAge, fmtAge } from '../engine.js';
import { fetchCandles, SPOT_SYMS, FUT_SYMS } from './lib/yahoo.mjs';

const args = process.argv.slice(2);
const argv = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const DRY = args.includes('--dry-run');
const MARKET = argv('market', 'spot');
const MIN_VERDICT = argv('min', 'STRONG').toUpperCase();   // STRONG | BUY (= any directional)
const MODES = argv('modes', 'now,pullback,confirm').split(',').map(s => s.trim());
const STATE_FILE = argv('state', '.alert-state.json');
const MAX_STALE_MIN = parseInt(argv('max-stale', '90'), 10);

const PAIRS = MARKET === 'futures' ? FUT_SYMS : SPOT_SYMS;

// ─── SCAN ────────────────────────────────────────────────────
async function scanPair(pair) {
  const tfResults = [];
  let h1 = null, d1 = null, freshness = null;

  for (const tf of TFS) {
    let rating = null;
    try {
      let d = await fetchCandles(pair.sym, tf.id);
      if (tf.disp === '1H') { h1 = d; freshness = candleAge(d, tf.id); }
      if (tf.disp === '1D') d1 = d;
      if (tf.agg > 1) d = aggregate(d, tf.agg);
      rating = rateTF(d);
    } catch (e) { /* that timeframe drops out of the composite */ }
    tfResults.push({ tf: tf.disp, weight: tf.weight, rating });
  }

  const comp = compositeOf(tfResults);
  if (!comp) return null;
  const verdict = verdictOf(comp.composite);
  const plan = verdict === 'NEUTRAL' ? null : buildPlan(h1 || d1, comp.composite);
  return { pair, composite: comp.composite, used: comp.used, verdict, plan, freshness };
}

function qualifies(r) {
  if (!r || !r.plan) return { ok: false, why: 'no plan' };
  if (r.verdict === 'NEUTRAL') return { ok: false, why: 'neutral' };
  if (MIN_VERDICT === 'STRONG' && !r.verdict.startsWith('STRONG')) return { ok: false, why: 'not strong' };
  if (!MODES.includes(r.plan.entryMode)) return { ok: false, why: 'entry mode ' + r.plan.entryMode };
  // A setup measured on hours-old candles is not a setup.
  if (r.freshness && r.freshness.ageMs > MAX_STALE_MIN * 60e3) {
    return { ok: false, why: 'data ' + fmtAge(r.freshness.ageMs) + ' old' };
  }
  return { ok: true };
}

// ─── DEDUPE ──────────────────────────────────────────────────
// Without this, an unchanged setup alerts on every single run.
function loadState() {
  try { return existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {}; }
  catch (e) { return {}; }
}
function saveState(s) {
  try { writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)); }
  catch (e) { console.error('could not write ' + STATE_FILE + ': ' + e.message); }
}

const COOLDOWN_MS = parseInt(argv('cooldown', String(6 * 3600e3)), 10);

function isNew(state, r) {
  const key = r.pair.sym + '|' + r.verdict + '|' + r.plan.entryMode;
  const prev = state[key];
  if (prev && Date.now() - prev.ts < COOLDOWN_MS) return false;
  state[key] = { ts: Date.now(), entry: r.plan.entry };
  return true;
}

// ─── MESSAGE ─────────────────────────────────────────────────
const fmt = (v, d) => v == null ? '—' : v.toFixed(d);

function lineFor(r) {
  const p = r.plan, d = r.pair.dec;
  const timing = p.entryMode === 'now'      ? 'enter at market'
                : p.entryMode === 'pullback' ? 'wait for pullback into ' + fmt(p.entryZoneLo, d) + '–' + fmt(p.entryZoneHi, d)
                : p.entryMode === 'confirm'  ? 'wait for a 1H close back across the EMA20 (' + fmt(p.e20, d) + ')'
                : p.entryMode;
  return [
    r.pair.disp + '  ' + r.verdict + '  (composite ' + r.composite.toFixed(2) + ', ' + r.used + '/' + TFS.length + ' TFs)',
    '  entry ' + fmt(p.entry, d) + '   target ' + fmt(p.tp, d) + '   stop ' + fmt(p.sl, d) + '   R:R ' + p.rr,
    '  timing: ' + timing,
    '  structure: ' + (p.st ? p.st.label : 'unreadable') +
      (r.freshness ? '   data ' + fmtAge(r.freshness.ageMs) + ' old' : ''),
  ].join('\n');
}

function buildMessage(fired) {
  const head = 'TradingFlow — ' + fired.length + ' setup' + (fired.length === 1 ? '' : 's') +
    ' (' + MARKET + ', ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC)';
  const body = fired.map(lineFor).join('\n\n');
  const foot = 'Algorithmic technical signals, not financial advice. Verify on your own charts before risking money. ' +
    'https://tradingflow.pages.dev/scan.html';
  return head + '\n\n' + body + '\n\n' + foot;
}

// ─── DELIVERY ────────────────────────────────────────────────
// One generic webhook URL covers Discord, Slack and Telegram — each wants a
// different body shape, so pick it from the host.
async function send(text) {
  const url = process.env.TF_WEBHOOK_URL;
  if (!url) {
    // Not an error: the job is meant to run before the secret exists, logging
    // what it would have sent. Failing here would mark every run red.
    console.log('TF_WEBHOOK_URL is not set — logged above, nothing sent.');
    return 'unconfigured';
  }

  let body, target = url;
  if (url.includes('api.telegram.org')) {
    const chat = process.env.TF_TELEGRAM_CHAT_ID;
    if (!chat) { console.error('Telegram webhook needs TF_TELEGRAM_CHAT_ID.'); return false; }
    body = { chat_id: chat, text, disable_web_page_preview: true };
  } else if (url.includes('hooks.slack.com')) {
    body = { text };
  } else {
    // Discord and most generic receivers accept `content`.
    body = { content: text.slice(0, 1900) };
  }

  const res = await fetch(target, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error('webhook failed: HTTP ' + res.status + ' ' + (await res.text()).slice(0, 200));
    return false;
  }
  return true;
}

// ─── RUN ─────────────────────────────────────────────────────
console.log('Scanning ' + PAIRS.length + ' ' + MARKET + ' instruments across ' + TFS.length + ' timeframes…');
console.log('Filters: verdict ' + MIN_VERDICT + '+, entry mode in [' + MODES.join(', ') + '], data under ' + MAX_STALE_MIN + ' min old.\n');

const results = [];
for (const pair of PAIRS) {
  try {
    const r = await scanPair(pair);
    if (!r) { console.log('  ' + pair.disp.padEnd(9) + 'no data'); continue; }
    const q = qualifies(r);
    console.log('  ' + pair.disp.padEnd(9) + r.verdict.padEnd(12) +
      (r.plan ? r.plan.entryMode.padEnd(10) : '—'.padEnd(10)) +
      (q.ok ? 'FIRES' : 'skip (' + q.why + ')'));
    if (q.ok) results.push(r);
  } catch (e) {
    console.log('  ' + pair.disp.padEnd(9) + 'error — ' + e.message);
  }
}

const state = loadState();
const fired = results.filter(r => isNew(state, r));
const suppressed = results.length - fired.length;

console.log('\n' + results.length + ' qualifying, ' + fired.length + ' new, ' + suppressed + ' within cooldown.');

if (!fired.length) {
  if (!DRY) saveState(state);
  process.exit(0);
}

const msg = buildMessage(fired);
console.log('\n' + msg + '\n');

if (DRY) {
  console.log('--dry-run: nothing sent.');
  process.exit(0);
}

const ok = await send(msg);
if (ok === 'unconfigured') {
  // Do not record these as alerted: the first real run should still send them.
  process.exit(0);
}
if (ok) { saveState(state); console.log('Sent.'); }
process.exit(ok ? 0 : 1);

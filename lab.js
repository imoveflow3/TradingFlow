// The area under the chart: Bots, Create and Scan. Backtest opens from a bot.
// It also draws what practice bots are doing on the live chart.
// Scores come from engine.js (same as the home page), bots from bots.js.
import { TFS, aggregate, rateTF, compositeOf, verdictOf, buildPlan } from './engine.js';
import { BOTS, botById, defaults, upgraded, UPGRADES, UP_MARKETS, NO_UPGRADE, signals, run, stats } from './bots.js';
import { makeBot } from './rules.js';
import { mount as mountCreate, edit as editBot } from './create.js';
import { mount as mountEasy, begin, reopen, remix } from './easy.js';
import { START, LIST, nm, TF, cost0, dec, isFx, slow, bars, series, pool, money, signed, year, GRADE, curveSvg } from './botkit.js';
import { esc, fmt, pct, dirClass, lean } from './viz.js';
import { step, soon } from './sync.js';
import { MAX, runBot, newRun, settle, keep } from './practice.js';
import { TradeBoxes } from './boxes.js';

const $ = id => document.getElementById(id), lab = $('lab'), body = $('lab-body'), stage = $('lab-stage');
const wide = () => innerWidth > 1000;

// ─── MARKETS AND PRICES ──────────────────────────────────────
// currentPair, currentTF, YAHOO_SYM and updateChartPair belong to the chart page
// The home page scores the two indexes on the index itself, so this does too
const scoreSym = k => ({ SPX500: '^GSPC', NAS100: '^NDX' })[k] || YAHOO_SYM[k];


// ─── STATE ───────────────────────────────────────────────────
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } if (/^tf_(my_bots|practice_bots|lab_(cfg|cost|setup))$/.test(k)) soon(); };
let tab = 'bots', botId = 'trend', job = 0, last = null;
let cfgs = load('tf_lab_cfg', {});
// Bots people made themselves, saved here and in their account (sync.js)
let mine = load('tf_my_bots', []), made = mine.map(makeBot);
const ALL = () => [...made, ...BOTS];
const botOf = id => botById(id) || made.find(b => b.id === id) || BOTS[0];
function saveMine(rec) {
  rec = { ...rec, at: Date.now() / 1000 | 0 }; soon();
  const i = mine.findIndex(m => m.id === rec.id); if (i < 0 && mine.length >= 20) { showToast('You have 20 saved bots. Delete one under Bots first.', 'r'); return false; } if (i < 0) mine.unshift(rec); else mine[i] = rec; made = mine.map(makeBot);
  try { localStorage.setItem('tf_my_bots', JSON.stringify(mine)); } catch { try { localStorage.setItem('tf_my_bots', JSON.stringify(mine.map(({ pics, ...m }) => m))); showToast('Saved without its pictures. This browser is out of space.', 'r'); } catch { showToast('This browser would not save the bot.', 'r'); } }
  return true;
}
// The upgraded daily version keeps its own saved settings
const slot = (id, k = currentPair, tf = currentTF) => id + (upgraded(botOf(id), k, tf) ? ':up' : '');
const cfg = (id, k = currentPair, tf = currentTF) => { const d = defaults(botOf(id), k, tf), c = cfgs[slot(id, k, tf)] || {}; return { ...d, ...c, p: { ...d.p, ...c.p } }; };
const setup = () => ({ risk: 1, ...load('tf_lab_setup', {}) });
// How much of the account one trade risks: the bot's own setting, or the one everything shares
const riskOf = b => b?.mine?.risk ?? setup().risk;
const costOf = k => load('tf_lab_cost', {})[k] ?? cost0(k);
let practice = load('tf_practice_bots', []);

const when = (t, tf) => new Date(t * 1000).toLocaleString('en-US', slow(tf) ? { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' } : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const load1 = t => `<p class="lb-load"><i></i>${t}</p>`;
const fail = t => `<p class="lb-load">${t}</p>`;

// What "Read this chart" found opens right under the chart, above the bots
lab.before($('chart-scroll-content'));

// ─── SWITCHING TABS ──────────────────────────────────────────
const top = () => { scrollTo(0, 0); $('page-chart').scrollTop = 0; };
function open(t) {
  const same = tab === t; tab = t; save('tf_lab_open', t); body.dataset.tab = t;
  document.querySelectorAll('[data-lab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lab === (t === 'test' ? 'bots' : t)));
  document.body.classList.toggle('ez-on', t === 'make' && easy());
  if (t !== 'test') showStage(false); if (!same && (t === 'test' || (t === 'make' && easy()))) top(); // the trades are drawn on the chart, so show it
  wear(lab, currentPair);
  ({ scan, bots, test, make })[t]();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-lab]'); if (b) open(b.dataset.lab); });
addEventListener('tf-live', () => { if (!stage.hidden) showStage(false); });
function go(k, tf) {
  const sel = $('chartPairSelect');
  if (tf && tf !== currentTF) { currentTF = tf; document.querySelectorAll('.ct-tf').forEach(b => b.classList.toggle('active', b.dataset.tf === tf)); }
  sel.value = k; updateChartPair();
}
// Community sends people here with a bot already picked
function handoff() {
  const g = load('tf_lab_go', null); if (!g || !$('page-chart').classList.contains('active')) return false;
  localStorage.removeItem('tf_lab_go'); mine = load('tf_my_bots', []); made = mine.map(makeBot);
  if (g.bot) botId = g.bot; if (g.tab === 'make') maker(g.edit ? mine.find(m => m.id === g.edit) : g.draft || null, g.remix);
  if (g.show) { watching = g.show; hideBoxes = false; }
  tab = ''; save('tf_lab_open', g.tab); if (g.k) go(g.k, g.tf); else open(g.tab); return true;
}
// Another device changed something: use the new copy
addEventListener('tf-synced', () => {
  mine = load('tf_my_bots', []); made = mine.map(makeBot); practice = load('tf_practice_bots', []); cfgs = load('tf_lab_cfg', {});
  if (tab === 'bots') bots(); showBoxes();
});
// The home page asks how the practice bots did
window.labCatchUp = async () => { let open = 0; await pool([...practice], 3, async x => { const r = await catchUp(x); if (r?.open) open++; }); return { open }; };
// The chart page calls this whenever the market or timeframe changes
window.labMarket = () => {
  if ($('page-chart').classList.contains('active')) step('market');
  if (handoff()) return;
  if (!$('page-chart').classList.contains('active')) return;
  const t = load('tf_lab_open', 'bots'); open(['scan', 'bots', 'make', 'test'].includes(t) ? t : 'bots');
};

// ─── SCAN ────────────────────────────────────────────────────
const LABEL = { '1W': 'Week', '1D': 'Day', '4H': '4h', '1H': '1h', '15M': '15m', '5M': '5m', '1M': '1m' };
async function score(k) {
  const raw = {}, sym = scoreSym(k);
  await Promise.all([...new Set(TFS.map(t => t.id))].map(async id => { try { raw[id] = await bars(sym, id); } catch { /* one missing timeframe is fine */ } }));
  const results = TFS.map(t => ({ tf: t.disp, weight: t.weight, rating: raw[t.id] ? rateTF(t.agg > 1 ? aggregate(raw[t.id], t.agg) : raw[t.id]) : null })), comp = compositeOf(results);
  if (!comp) return null;
  const day = raw['1d'], src = raw['60m'] || day, v = verdictOf(comp.composite);
  return { k, results, lean: comp.composite, verdict: v, side: v === 'NEUTRAL' ? '' : comp.composite > 0 ? 'up' : 'down', plan: v === 'NEUTRAL' ? null : buildPlan(src, comp.composite), src };
}
// The other markets come from the saved board: one request, not six for each market
const board = () => fetch('/api/board').then(r => r.json()).then(b => (b.rows || []).filter(r => Date.now() - r.at < 1800e3).map(r => ({ ...r, side: r.verdict === 'NEUTRAL' ? '' : r.lean > 0 ? 'up' : 'down' })));
const words = r => !r.side ? 'No clear direction' : (r.verdict.includes('STRONG') ? 'Strongly ' : 'Leaning ') + r.side;
const gauge = v => `<span class="lb-lean"><i class="${v > .15 ? 'up' : v < -.15 ? 'down' : ''}" style="left:${50 + Math.min(0, v) * 50}%;width:${Math.max(2, Math.abs(v) * 50)}%"></i></span>`;
function advice(r) {
  const p = r.plan, f = v => fmt(v, dec(r.k)), side = p.long ? 'buy' : 'sell';
  return { structure: `Skip it for now. The 1-hour chart is still moving ${p.long ? 'down' : 'up'}, against this ${side}.`,
    wall: `Wait. Price is right ${p.long ? 'under a ceiling' : 'above a floor'} at ${f(p.long ? p.st.res : p.st.sup)}, where moves often stall.`,
    now: `Price is close to its average, so it has not run away yet.`,
    pullback: `Wait for price to come back to ${f(p.entryZoneLo)} – ${f(p.entryZoneHi)}. It has already moved a lot.`,
    confirm: `Wait. Price is on the wrong side of its 1-hour average (${f(p.e20)}).` }[p.entryMode];
}
async function freshSignals(k, tf) {
  const d = await series(k, tf, slow(tf)), secs = TF[tf][1], n = d.c.length, out = [];
  // Skip the candle still forming: its signal can vanish before it closes
  const end = d.t[n - 1] + secs > Date.now() / 1000 ? n - 1 : n;
  if (Date.now() / 1000 - d.t[n - 1] > secs * 3 + 1800) return out; // market is closed
  for (const b of ALL()) { if (b.max && secs > b.max) continue; const s = signals(d, b, cfg(b.id, k, tf)); for (let i = end - 1; i >= Math.max(0, end - 3); i--) if (s[i]) { out.push({ k, b, dir: s[i], ago: end - 1 - i }); break; } }
  return out;
}
let others = false, nums = false;
async function scan() {
  const id = ++job, k = currentPair, tf = currentTF, live = () => id === job;
  body.innerHTML = `<section id="lb-one">${load1('Checking seven timeframes')}</section>
    <section><details id="lb-more"${others ? ' open' : ''}><summary>Look at other markets</summary><h3>Bots with a new signal</h3><p class="lb-sub">Any market, in the last 3 finished ${TF[tf][2]} candles.</p><div id="lb-sig">${load1('Asking every bot')}</div>
    <h3>All markets, strongest first</h3><div id="lb-all">${load1('Scoring 14 markets')}</div></details></section>`;
  const one = score(k).then(r => {
    if (!live()) return;
    if (!r) { $('lb-one').innerHTML = fail(`Prices for ${esc(nm(k))} did not load. Try again in a minute.`); return; }
    const p = r.plan, f = v => fmt(v, dec(k)), agree = r.results.filter(x => x.rating && lean(x.rating.score) === (r.lean > 0 ? 'up' : 'down')).length, have = r.results.filter(x => x.rating).length;
    $('lb-one').innerHTML = `<div class="lb-top">${coins(k)}<div><b>${esc(nm(k))}</b><strong class="${r.side ? 'tf-' + r.side : ''}">${words(r)}</strong></div></div>
      ${gauge(r.lean)}<div class="lb-ends"><span>Down</span><span>${agree} of ${have} timeframes agree</span><span>Up</span></div>
      <p class="lb-say">${p ? advice(r) : 'The timeframes disagree, so there is no plan here. Waiting is a fine choice.'}</p>
      <details id="lb-nums"${nums ? ' open' : ''}><summary>See the numbers</summary><div class="lb-tfs">${r.results.map(x => { const v = x.rating?.score ?? 0, d = lean(v); return `<div class="${d}">${LABEL[x.tf]}<small>${d ? (d === 'up' ? 'Up' : 'Down') : x.rating ? 'Flat' : '–'}</small></div>`; }).join('')}</div>
        ${p ? `<dl class="lb-plan"><div><dt>Price</dt><dd>${f(p.entry)}</dd></div><div><dt>Target</dt><dd class="tf-up">${f(p.tp)}</dd></div><div><dt>Stop</dt><dd class="tf-down">${f(p.sl)}</dd></div></dl>${parseFloat(p.rr) < 1 ? `<p class="lb-warn">The target is closer than the stop, so this risks more than it can make.</p>` : ''}` : ''}</details>
      <p class="lb-note">This score has lost money in past tests. Use it to find charts to study. <a href="strategy.html#results">See the test</a></p>`;
  });
  const rows = [], sig = [];
  const draw = done => {
    if (!live()) return;
    rows.sort((a, b) => Math.abs(b.lean) - Math.abs(a.lean));
    if (rows.length) $('lb-all').innerHTML = rows.map(r => `<button class="lb-row" data-go="${r.k}"${r.k === k ? ' aria-current="true"' : ''} style="--m1:${window.money(r.k)[0]}">${coins(r.k)}<b>${esc(nm(r.k))}</b>${gauge(r.lean)}<em class="${r.side ? 'tf-' + r.side : ''}">${r.side ? (r.verdict.includes('STRONG') ? 'Strong ' : '') + r.side : 'Mixed'}</em></button>`).join('');
    else if (done) $('lb-all').innerHTML = fail('No live prices right now. Try again in a minute.');
    sig.sort((a, b) => a.ago - b.ago);
    if (sig.length) $('lb-sig').innerHTML = sig.slice(0, 10).map(s => `<button class="lb-row sg" data-test="${s.b.id}" data-k="${s.k}" style="--m1:${window.money(s.k)[0]}">${coins(s.k)}<span><b>${esc(nm(s.k))}</b><small>${esc(s.b.name)}, ${s.ago ? s.ago + (s.ago > 1 ? ' candles' : ' candle') + ' ago' : 'just now'}</small></span><em class="${s.dir > 0 ? 'tf-up' : 'tf-down'}">${s.dir > 0 ? 'Buy' : 'Sell'}</em></button>`).join('') + `<p class="lb-note">Tap one to see how that bot did on that market before you trust it.</p>`;
    else if (done) $('lb-sig').innerHTML = fail('No bot has a new signal on this timeframe.');
  };
  await one.catch(() => {});
  if (!live()) return;
  step('scan');
  if ($('lb-nums')) $('lb-nums').ontoggle = e => { nums = e.target.open; };
  // Fourteen markets is a lot to load, so wait until someone opens the list
  if (!$('lb-more').open) await new Promise(r => $('lb-more').addEventListener('toggle', r, { once: true }));
  if (!live()) return;
  others = true; $('lb-more').ontoggle = e => { others = e.target.open; };
  rows.push(...await board().catch(() => [])); draw(false); const have = new Set(rows.map(r => r.k));
  await pool(LIST, 4, async m => { if (!live()) return; const [r, s] = await Promise.all([have.has(m) ? null : fetch('/api/board?k=' + m).then(r => r.ok ? r.json() : null).catch(() => null), freshSignals(m, tf).catch(() => [])]); if (r?.k) rows.push({ ...r, side: r.verdict === 'NEUTRAL' ? '' : r.lean > 0 ? 'up' : 'down' }); sig.push(...s); draw(false); });
  draw(true);
}
body.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.go) go(d.go);
  else if (d.test) { botId = d.test; if (d.k && (d.k !== currentPair || (d.tf && d.tf !== currentTF))) { save('tf_lab_open', 'test'); top(); go(d.k, d.tf); } else { top(); open('test'); } }
  else if (d.start) startPractice(d.start);
  else if (d.show) { const x = practice.find(y => y.id === d.show); if (!x) return; watching = x.id; hideBoxes = false; showStage(false); top(); if (x.k !== currentPair || x.tf !== currentTF) go(x.k, x.tf); else showBoxes(true); }
  else if (d.edit != null) { maker(mine.find(m => m.id === d.edit)); open('make'); }
  else if (d.drop) { if (d.sure) { mine = mine.filter(m => m.id !== d.drop); made = mine.map(makeBot); save('tf_my_bots', mine); if (botId === d.drop) botId = 'trend'; bots(); } else { d.sure = 1; b.textContent = 'Tap again to delete'; setTimeout(() => { if (b.isConnected) { delete d.sure; b.textContent = 'Delete'; } }, 3000); } }
  else if (d.stop) { if (b.dataset.sure) { practice = practice.filter(x => x.id !== d.stop); save('tf_practice_bots', practice); bots(); showBoxes(); } else { b.dataset.sure = 1; b.textContent = 'Tap again to delete'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Stop'; } }, 3000); } }
});

// ─── BOTS ────────────────────────────────────────────────────
const fits = (b, tf = currentTF) => !b.max || TF[tf][1] <= b.max;
// Community counts how many people use each bot: one per account, never your own
async function countUse(b) {
  const id = b.mine ? b.mine.from : b.id, user = typeof _fbAuth !== 'undefined' && _fbAuth.currentUser; if (!id || !user) return;
  try { await fetch('/api/community', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken() }, body: JSON.stringify({ do: 'use', id }) }); } catch { /* the count can wait */ }
}
function startPractice(id) {
  if (practice.length >= MAX) { showToast('You can run 12 practice bots. Stop one first.', 'r'); return false; }
  const c = cfg(id);
  if (!fits(botOf(id))) { showToast(`${botOf(id).name} needs a shorter timeframe.`, 'r'); return false; }
  practice.unshift(newRun(botOf(id), currentPair, currentTF, { cfg: c, cost: costOf(currentPair), risk: riskOf(botOf(id)) }));
  step('practice'); countUse(botOf(id)); save('tf_practice_bots', practice); watching = practice[0].id; hideBoxes = false; showToast(`${botOf(id).name} is now practicing on ${nm(currentPair)}`, 'g'); open('bots'); top(); showBoxes(true); return true;
}
async function catchUp(x) {
  const got = await settle(x), cur = practice.find(y => y.id === x.id); if (!cur) return null;
  if (keep(cur, got)) save('tf_practice_bots', practice);
  return got;
}
// ─── PRACTICE BOTS, DRAWN ON THE LIVE CHART ──────────────────
// Green is where the bot takes profit, red is where it gives up. Faded boxes came before you started it.
let watching = null, hideBoxes = false, layer = null, onSeries = null, seen = 0, state = null;
const say = $('bot-watch');
async function showBoxes(fresh) {
  const id = ++seen, c = window.liveChart; if (!c || !c.series.data().length) return;
  if (onSeries !== c.series) { onSeries = c.series; state = null; layer = new TradeBoxes(v => fmt(v, dec(currentPair))); onSeries.attachPrimitive(layer); }
  const here = practice.filter(x => x.k === currentPair), x = here.find(y => y.id === watching) || here.find(y => y.tf === currentTF) || here[0];
  if (!x) { state = null; paintBoxes(); return; }
  const now = await catchUp(x).catch(() => null); if (id !== seen || onSeries !== window.liveChart?.series) return;
  if (!now) { state = { x, here, bad: true }; paintBoxes(); return; }
  const start = x.at - TF[x.tf][1], opt = { cost: x.cost }, real = run(now.d, runBot(x), x.cfg, { ...opt, from: start }), old = run(now.d, runBot(x), x.cfg, opt);
  const first = real.trades[0]?.t ?? real.open?.t ?? Infinity, before = old.trades.filter(t => t.t < Math.min(start, first) && t.xt <= first), still = !real.open && !real.trades.length && old.open && old.open.t < start ? old.open : null;
  state = { x, here, real, before, still }; paintBoxes();
  if (fresh && real.open) window.liveChart.chart.timeScale().scrollToRealTime();
}
const item = (t, more) => ({ dir: t.dir, entry: t.entry, stop: t.entry - t.dir * t.dist, target: t.tp, t: t.t, xt: t.xt, won: t.r > 0, note: t.r == null ? '' : signed(t.r) + 'R', ...more });
function paintBoxes() {
  if (!layer) return; const price = window._tfPrice || onSeries.data().at(-1)?.close, list = [], f = v => fmt(v, dec(currentPair)), R = t => t.dir * (price - t.entry) / t.dist;
  const read = window.readTrade; if (read) list.push({ ...read, now: price });
  if (state?.real && !hideBoxes) {
    state.before.forEach(t => list.push(item(t, { past: true }))); state.real.trades.forEach(t => list.push(item(t)));
    const o = state.real.open || state.still; if (o) list.push(item(o, { open: true, now: price, trail: o.sl, past: o === state.still }));
  }
  layer.set(list, { up: css('--up'), down: css('--down'), fg: css('--fg'), bg: css('--ink') });
  if (!state) { say.innerHTML = ''; return; }
  const { x, here, real, still } = state, name = y => esc(runBot(y).name) + (here.filter(z => runBot(z).name === runBot(y).name).length > 1 ? `, ${TF[y.tf][2]}` : ''), o = real?.open;
  const line = state.bad ? 'Prices did not load. Trying again soon.' : o ? `In a ${o.dir > 0 ? 'buy' : 'sell'} from ${f(o.entry)}, <b class="${R(o) >= 0 ? 'tf-up' : 'tf-down'}">${R(o) >= 0 ? 'winning' : 'losing'} right now (${signed(R(o))}R)</b>` : still ? 'Waiting for a new trade. The faded one started before you, so it does not count.' : 'Waiting for its next signal';
  const html = `${here.length > 1 ? `<select aria-label="Practice bot on the chart">${here.map(y => `<option value="${y.id}"${y === x ? ' selected' : ''}>${name(y)}</option>`).join('')}</select>` : `<b>${name(x)}</b>`}<span>${line}</span><button>${hideBoxes ? 'Show boxes' : 'Hide boxes'}</button>`;
  if (say.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') say.querySelector('span').innerHTML = line; else if (say.dataset.h !== html) { say.innerHTML = html; say.dataset.h = html; }
}
say.addEventListener('change', e => { watching = e.target.value; showBoxes(true); });
say.addEventListener('click', e => { if (e.target.tagName === 'BUTTON') { hideBoxes = !hideBoxes; paintBoxes(); } });
addEventListener('tf-candles', () => showBoxes()); addEventListener('tf-price', () => { if (layer && (state || window.readTrade)) paintBoxes(); });

async function bots() {
  const id = ++job, k = currentPair, tf = currentTF;
  body.innerHTML = `${practice.length ? `<section><h3>Your practice bots</h3><p class="lb-sub">Pretend money, real prices. They catch up on every trade they missed each time you open this, on any device you sign in on. <button class="lb-link" onclick="openNotifyPanel()">Get alerts</button> <a href="mybots.html">See them all in My Bots</a></p><div class="lb-grid">${practice.map(x => `<article class="lb-run" id="run-${x.id}" style="--m1:${(window.money(x.k) || ['#4fc3ff'])[0]}">${runCard(x)}</article>`).join('')}</div></section>` : ''}
    <section><h3>Your own bots</h3>${made.length ? '<div class="lb-grid">' + made.map(b => `<article class="lb-bot"><span class="lb-draw">${b.mine.pics?.[0] ? `<img src="${esc(b.mine.pics[0])}" alt="">` : setupSvg(b.draw)}</span><div><h4>${esc(b.name)}</h4><p>${esc(b.rule())}</p><div class="lb-acts">${fits(b) ? `<button class="lb-btn go" data-test="${b.id}">Backtest</button><button class="lb-btn" data-start="${b.id}">Practice</button>` : '<small>Needs a shorter timeframe.</small>'}<button class="lb-btn" data-edit="${b.id}">Edit</button>${b.mine.from ? '' : `<a class="lb-btn" href="community.html#share=${b.id}">Share</a>`}<button class="lb-btn" data-drop="${b.id}">Delete</button></div></div></article>`).join('') + '</div>' : '<p class="lb-sub">Four taps: a market, a picture of when to get in, how careful to be, and it is running.</p>'}<div class="lb-acts"><button class="lb-btn${made.length ? '' : ' go'}" data-edit="">Make your own bot</button><a class="lb-btn" href="community.html">Find bots people shared</a></div></section>
    <section><h3>Pick a bot</h3><p class="lb-sub">Each follows one fixed rule. Test it on past prices before you let it practice on ${esc(nm(k))}.</p>
    <div class="lb-grid">${BOTS.map(b => `<article class="lb-bot"><span class="lb-draw">${setupSvg(b.draw)}</span><div><h4>${b.name}${UPGRADES[b.id] ? '<span class="lb-up">Upgraded</span>' : ''}</h4><p>${b.rule(cfg(b.id).p)}</p><div class="lb-acts">${fits(b) ? `<button class="lb-btn go" data-test="${b.id}">Backtest</button><button class="lb-btn" data-start="${b.id}">Practice</button>` : `<small>Needs the 1, 5 or 15 minute chart.</small>`}</div></div></article>`).join('')}</div></section>`;
  await pool(practice, 3, async x => { const now = await catchUp(x).catch(() => null), el = $('run-' + x.id); if (id === job && el) el.innerHTML = runCard(practice.find(y => y.id === x.id) || x, now || 'err'); });
}
function runCard(x, now) {
  let bal = START; x.done.forEach(t => { bal *= 1 + x.risk / 100 * t.r; });
  const o = now && now.open, eq = o ? bal * (1 + x.risk / 100 * o.r) : bal, w = x.done.filter(t => t.r > 0).length, f = v => fmt(v, dec(x.k));
  return `<div class="lb-top">${coins(x.k)}<div><b>${esc(runBot(x).name)}</b><small>${esc(nm(x.k))}, ${TF[x.tf][2]}, since ${when(x.at)}</small></div><strong class="${eq > START + .5 ? 'tf-up' : eq < START - .5 ? 'tf-down' : ''}">${money(eq)}</strong></div>
    <p class="lb-state">${!now ? 'Catching up…' : now === 'err' ? 'Prices did not load. It will catch up next time.' : o ? `In a ${o.dir > 0 ? 'buy' : 'sell'} from ${f(o.entry)}, now ${signed(o.r)}R. ${o.tp == null ? '' : `Target ${f(o.tp)}. `}Stop ${f(o.sl)}.` : 'Waiting for its next signal.'} ${x.done.length ? `${x.done.length} finished, ${w} won.` : ''}</p>
    <div class="lb-acts"><button class="lb-btn go" data-show="${x.id}">See it on the chart</button>${botById(x.bot) || made.some(b => b.id === x.bot) ? `<button class="lb-btn" data-test="${x.bot}" data-k="${x.k}" data-tf="${x.tf}">Backtest</button>` : ''}<button class="lb-btn" data-stop="${x.id}">Stop</button></div>`;
}

// ─── CREATE ──────────────────────────────────────────────────
// Four taps first (easy.js). Describing it, pictures and every rule by hand are behind Advanced (create.js).
const easy = () => load('tf_make_how', 'easy') === 'easy';
const how = v => save('tf_make_how', v);
function maker(rec, mix) { if (mix) { remix(mix); how('easy'); } else if (!rec) { begin(); how('easy'); } else if (rec.easy) { reopen(rec); how('easy'); } else { editBot(rec); how('full'); } }
let trying = 0;
async function trial(b) {
  const me = ++trying, k = currentPair, tf = currentTF, d = await series(k, tf, true); if (me !== trying || tab !== 'make') return null;
  const r = run(d, b, defaults(b), { cost: costOf(k) }), s = stats(r.trades, d, { start: START, risk: riskOf(b) });
  last = { d, r, s, k, tf, b }; step('test'); drawStage(); return { ...s, from: d.t[0] };
}
const quiet = async (b, tf) => { const k = currentPair, d = await series(k, tf, true); await new Promise(f => setTimeout(f)); return { ...stats(run(d, b, defaults(b), { cost: costOf(k) }).trades, d, { start: START, risk: riskOf(b) }), from: d.t[0] }; };
const EASY = { quiet, market: () => ({ k: currentPair, tf: currentTF }), go, trial, fits, save: saveMine, practice: startPractice, hide: () => { trying++; showStage(false); },
  saved: () => { showToast('Saved. It is under Your own bots.', 'g'); open('bots'); }, rules: rec => { editBot(rec && { ...rec, easy: undefined }); how('full'); open('make'); } };
async function make() {
  if (easy()) { ++job; mountEasy(body, EASY); return; }
  const id = ++job, k = currentPair, tf = currentTF, px = await series(k, tf).then(d => d.c.at(-1)).catch(() => 0);
  if (id !== job) return;
  const pip = /JPY$/.test(k) ? .01 : k === 'XAUUSD' ? .1 : isFx(k) ? .0001 : 1;
  mountCreate(body, { easy: () => { how('easy'); open('make'); }, px, pip, draw: setupSvg, save: saveMine, test: i => { botId = i; open('test'); }, practice: startPractice,
    preview: async b => { if (!fits(b)) return `This needs ${b.max > 900 ? 'a chart of 1 hour or less' : 'the 1, 5 or 15 minute chart'}. Switch above the chart.`; const d = await series(k, tf, true), n = run(d, b, defaults(b)).trades.length; return `On ${nm(k)}, ${TF[tf][2]} candles, this would have made ${n} trade${n === 1 ? '' : 's'} since ${year(d.t[0])}.${n < 30 ? ' That is too few to judge. Loosen a rule or use a shorter timeframe.' : ''}`; } });
}

// ─── BACKTEST ────────────────────────────────────────────────
function test() {
  const b = botOf(botId), c = cfg(botId), k = currentPair;
  const num = (key, label, v, lo, hi, step, unit = '') => `<label>${label}<span><input type="number" inputmode="decimal" data-set="${key}" value="${v}" min="${lo}" max="${hi}" step="${step}">${unit}</span></label>`;
  body.innerHTML = `<section class="lb-pick"><button class="lb-link lb-back" data-lab="bots">‹ All bots</button><label class="lb-sel">Bot<select id="lb-bot">${ALL().map(x => `<option value="${x.id}"${x.id === botId ? ' selected' : ''}${fits(x) ? '' : ' disabled'}>${esc(x.name)}</option>`).join('')}</select></label>
      <p class="lb-sub" id="lb-rule">${esc(b.rule(c.p))}</p>${upNote(b)}
      <details${load('tf_lab_more', false) ? ' open' : ''}><summary>Change the settings</summary><div class="lb-set">
        ${b.mine ? '' : b.p.map(([key, label, , lo, hi, step]) => num('p.' + key, label, c.p[key], lo, hi, step || 1)).join('')}
        ${b.mine ? '' : num('stop', 'Stop size', c.stop, .3, 10, .1, '× ATR') + num('target', 'Target (0 is none)', c.target, 0, 20, .1, '× the risk') + num('hold', 'Close after (0 is never)', c.hold, 0, 500, 1, 'candles')}
        ${num('cost', 'Cost per trade', costOf(k), 0, 2, .005, '%')}${num('risk', 'Risk per trade', riskOf(b), .1, 10, .1, '%')}
        ${b.mine ? '' : `<label>Trades<span><select data-set="side"><option value="both">Buys and sells</option><option value="buy"${c.side === 'buy' ? ' selected' : ''}>Buys only</option><option value="sell"${c.side === 'sell' ? ' selected' : ''}>Sells only</option></select></span></label>
        <label class="lb-chk"><input type="checkbox" data-set="trail"${c.trail ? ' checked' : ''}> Move the stop along behind price</label>
        <label class="lb-chk"><input type="checkbox" data-set="trend"${c.trend ? ' checked' : ''}> Only trade with the 200-candle trend</label>`}</div>
        ${b.mine ? `<button class="lb-btn" data-edit="${b.id}">Edit the rules</button>` : ''}<p class="lb-note">ATR is how far this market usually moves in one candle. The cost is our estimate of spread and fees, so set it to what your broker charges.</p><button class="lb-btn" id="lb-reset">Reset settings</button></details></section>
    <div id="lb-out">${load1('Loading past prices')}</div>`;
  $('lb-bot').onchange = e => { botId = e.target.value; test(); };
  body.querySelector('details').ontoggle = e => save('tf_lab_more', e.target.open);
  $('lb-reset').onclick = () => { delete cfgs[slot(botId)]; save('tf_lab_cfg', cfgs); const m = load('tf_lab_cost', {}); delete m[k]; save('tf_lab_cost', m); save('tf_lab_setup', {}); test(); };
  body.querySelectorAll('[data-set]').forEach(el => { el.onchange = () => {
    const key = el.dataset.set, n = cfg(botId); let v = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : +el.value;
    if (el.type === 'number') { if (el.value === '' || !isFinite(v)) v = +el.defaultValue; v = Math.min(+el.max, Math.max(+el.min, v)); if (+el.step === 1) v = Math.round(v); el.value = v; }
    if (key === 'cost') save('tf_lab_cost', { ...load('tf_lab_cost', {}), [k]: v });
    else if (key === 'risk' && b.mine?.risk) { saveMine({ ...b.mine, risk: v }); b.mine.risk = v; }
    else if (key === 'risk') save('tf_lab_setup', { ...setup(), risk: v });
    else { if (key.startsWith('p.')) n.p[key.slice(2)] = v; else n[key] = v; cfgs[slot(botId)] = n; save('tf_lab_cfg', cfgs); $('lb-rule').textContent = b.rule(n.p); }
    result();
  }; });
  result();
}
function upNote(b) {
  if (b.mine) return '';
  const u = upgraded(b, currentPair, currentTF);
  if (u) { const s = u.seen; return `<div class="lb-upbox"><b>Upgraded version</b><p>${u.cfg.side === 'buy' ? 'It only takes buys. ' : ''}We tuned it on prices before 2019, then checked it on 2019 to 2026, which it had never seen. On gold, Bitcoin, S&P 500 and Nasdaq together it made ${signed(s.avg, 2)}R a trade over ${s.n} trades, and ${s.good} of ${s.years} years made money.</p><p>Random entries with the same exits made ${signed(s.rnd, 2)}R, so most of that came from these markets rising. If they stop rising, expect it to struggle. Overnight fees are not included.</p></div>`; }
  if (UPGRADES[b.id]) return `<div class="lb-upbox"><b>There is an upgraded version</b><p>It only held up on daily candles, on these four markets. Everywhere else this is the basic rule.</p><div class="lb-acts">${UP_MARKETS.map(k => `<button class="lb-btn" data-test="${b.id}" data-k="${k}" data-tf="1D">${esc(nm(k))}</button>`).join('')}</div></div>`;
  if (NO_UPGRADE.includes(b.id)) return `<div class="lb-upbox"><p>We tried hundreds of versions of this one. On years it had not seen, the best did no better than random entries, so it stays basic. Use it to learn, not to trade.</p></div>`;
  return `<div class="lb-upbox"><p>This one only has about 60 days of prices to test on. That is too little to tune it honestly.</p></div>`;
}
async function result() {
  const id = ++job, k = currentPair, tf = currentTF, b = botOf(botId), c = cfg(botId), risk = riskOf(b), out = $('lb-out'); stopPlay();
  if (!fits(b)) { showStage(false); out.innerHTML = fail(`${esc(b.name)} needs ${b.max > 900 ? 'a chart of 1 hour or less' : 'the 1, 5 or 15 minute chart'}. Switch above the chart.`); return; }
  let d; try { d = await series(k, tf, true); } catch { if (id === job) { showStage(false); out.innerHTML = fail(`Past prices for ${esc(nm(k))} did not load. Try again in a minute.`); } return; }
  if (id !== job) return;
  const r = run(d, b, c, { cost: costOf(k) }), s = stats(r.trades, d, { start: START, risk }), [title, why, tone] = GRADE[s.grade];
  last = { d, r, s, k, tf, b }; step('test');
  const cell = (l, v, cls = '') => `<div><dt>${l}</dt><dd class="${cls}">${v}</dd></div>`;
  out.innerHTML = `<section class="lb-res"><p class="lb-sub">${esc(nm(k))}, ${TF[tf][2]} candles, ${year(d.t[0], tf)} to ${year(d.t.at(-1), tf)}</p>
      <div class="lb-verdict ${tone}"><b>${title}</b><p>${why(s)}</p></div>
      ${s.n ? `<div class="lb-bal"><strong class="${s.bal >= START ? 'tf-up' : 'tf-down'}">${money(s.bal)}</strong><span>from ${money(START)} pretend money, risking ${risk}% a trade</span></div>${curveSvg(s)}<div class="lb-ends"><span>Start</span><span>Shaded: most recent 30%</span></div>
      <dl class="lb-stats">${cell('Trades', s.n)}${cell('Won', Math.round(s.win * 100) + '%')}${cell('Just holding', signed(s.hold, 0) + '%')}</dl>
      <details><summary>More numbers</summary><dl class="lb-stats">${cell('Average trade', signed(s.avg, 2) + 'R', s.avg > 0 ? 'tf-up' : 'tf-down')}${cell('Average win', signed(s.avgWin, 2) + 'R')}${cell('Average loss', signed(s.avgLoss, 2) + 'R')}${cell('Worst drop', '−' + s.dd.toFixed(0) + '%')}${cell('Losses in a row', s.streak)}${cell('Recent 30%', signed(s.late) + 'R', s.late > 0 ? 'tf-up' : 'tf-down')}</dl>
      <p class="lb-note">1R is the amount one trade risks. Trades open on the next candle after a signal, costs are taken out, and if a candle touches both the stop and the target we count the loss.</p></details>` : ''}
      <div class="lb-acts">${s.n ? '<button class="lb-btn go" id="lb-play">Watch it trade</button>' : ''}<button class="lb-btn" data-start="${b.id}">Practice live</button></div></section>
    <section><details><summary>Compare it</summary><div class="lb-acts"><button class="lb-btn" id="lb-vs">All bots on ${esc(nm(k))}</button><button class="lb-btn" id="lb-mk">${esc(b.name)} on 14 markets</button></div><div id="lb-cmp"></div></details></section>
    ${s.n ? `<section><details><summary>Last ${Math.min(30, s.n)} trades</summary>${r.trades.slice(-30).reverse().map(t => `<button class="lb-row tr" data-at="${t.i}"><b class="${t.dir > 0 ? 'tf-up' : 'tf-down'}">${t.dir > 0 ? 'Buy' : 'Sell'}</b><span>${when(t.t, tf)}<small>${fmt(t.entry, dec(k))} to ${fmt(t.exit, dec(k))}, ${t.why === 'stop' && t.r > 0 ? 'trailing stop' : { target: 'hit target', stop: 'hit stop', signal: 'signal flipped', time: 'time was up' }[t.why]}</small></span><em class="${t.r > 0 ? 'tf-up' : 'tf-down'}">${signed(t.r)}R</em></button>`).join('')}</details></section>` : ''}`;
  drawStage();
  if ($('lb-play')) $('lb-play').onclick = play;
  $('lb-vs').onclick = () => compare('bots'); $('lb-mk').onclick = () => compare('markets');
  out.querySelectorAll('[data-at]').forEach(x => { x.onclick = () => { stopPlay(); drawStage(+x.dataset.at); top(); }; });
}
async function compare(kind) {
  const el = $('lb-cmp'), k = currentPair, tf = currentTF, id = job, rows = [], risk = riskOf(botOf(botId)); el.innerHTML = load1(kind === 'bots' ? 'Testing every bot' : 'Testing 14 markets');
  const one = async (key, b) => { const d = await series(key, tf, true); await new Promise(r => setTimeout(r)); rows.push({ key, b, s: stats(run(d, b, cfg(b.id, key, tf), { cost: costOf(key) }).trades, d, { start: START, risk }) }); };
  if (kind === 'bots') await pool(ALL().filter(b => fits(b)), 1, b => one(k, b)); else await pool(LIST, 3, m => id === job ? one(m, botOf(botId)) : Promise.resolve());
  if (id !== job || !el.isConnected) return;
  if (!rows.length) { el.innerHTML = fail('Prices did not load. Try again in a minute.'); return; }
  rows.sort((a, b) => b.s.ret - a.s.ret); const won = rows.filter(r => r.s.ret > 0).length, held = rows.filter(r => r.s.grade === 'held').length;
  el.innerHTML = `<p class="lb-sub">${won} of ${rows.length} made money. ${held ? held + ' held up in both parts of the test.' : 'None clearly beat luck.'} The more you compare, the more likely the top one just got lucky.</p>` + rows.map(r => `<button class="lb-row cm" data-test="${r.b.id}" data-k="${r.key}" style="--m1:${window.money(r.key)?.[0] || '#4fc3ff'}">${kind === 'bots' ? '' : coins(r.key)}<span><b>${kind === 'bots' ? esc(r.b.name) : esc(nm(r.key))}</b><small>${r.s.n} trades, ${Math.round(r.s.win * 100)}% won. ${GRADE[r.s.grade][0]}</small></span><em class="${r.s.ret > 0 ? 'tf-up' : 'tf-down'}">${signed(r.s.ret, 0)}%</em></button>`).join('');
}

// ─── THE TRADES, DRAWN ON REAL CANDLES ───────────────────────
let chart = null, candle = null, past = null, timer = null;
const css = v => getComputedStyle(document.body).getPropertyValue(v).trim();
function showStage(on) { stopPlay(); stage.hidden = !on; document.body.classList.toggle('lab-stage-on', on); }
function drawStage(at) {
  if (!last || !last.r.trades.length || !window.LightweightCharts) { showStage(false); return; }
  showStage(true); const { d, r, k, tf, b } = last;
  if (chart) { chart.remove(); chart = null; }
  ({ chart, series: candle } = makeCandleChart($('lab-chart'), k, tf)); past = new TradeBoxes(v => fmt(v, dec(k))); candle.attachPrimitive(past);
  candle.setData(d.t.map((_, i) => bar(i))); candle.setMarkers(marks(r.trades)); boxes(r.trades);
  const n = wide() ? 130 : 60, mid = at ?? r.trades.at(-1).i, to = Math.min(d.c.length + 4, mid + Math.round(n * .6));
  chart.timeScale().setVisibleLogicalRange({ from: to - n, to });
  $('lab-cap').textContent = `${b.name} on ${nm(k)}: past trades`; $('lab-now').textContent = ''; $('lab-again').textContent = 'Watch it trade';
}
const bar = i => { const d = last.d; return { time: tfTime(i), open: d.o[i], high: d.h[i], low: d.l[i], close: d.c[i] }; };
const tfTime = i => last.d.t[i];
function marks(trades, upTo = Infinity) {
  const up = css('--up'), down = css('--down'), out = [];
  for (const t of trades) {
    if (t.i > upTo) break;
    out.push({ time: tfTime(t.i), position: t.dir > 0 ? 'belowBar' : 'aboveBar', shape: t.dir > 0 ? 'arrowUp' : 'arrowDown', color: css('--blue'), text: t.dir > 0 ? 'Buy' : 'Sell' });
    if (t.xi <= upTo) out.push({ time: tfTime(t.xi), position: t.dir > 0 ? 'aboveBar' : 'belowBar', shape: 'circle', color: t.r > 0 ? up : down, text: signed(t.r) + 'R' });
  }
  return out.sort((a, b) => a.time - b.time);
}
function boxes(trades) { past.set(trades.map(t => item(t, { note: '' })), { up: css('--up'), down: css('--down'), fg: css('--fg'), bg: css('--ink') }); }
function stopPlay() { if (timer) { clearInterval(timer); timer = null; const b = $('lab-again'); if (b) b.textContent = 'Watch it trade'; if ($('lb-play')) $('lb-play').textContent = 'Watch it trade'; } }
// Plays the last 20 trades one candle at a time
function play() {
  if (timer) { stopPlay(); return; }
  drawStage(); if (stage.hidden) return; top();
  const { d, r } = last, set = r.trades.slice(-20), risk = riskOf(last.b); let i = Math.max(1, set[0].i - 40), bal = START, seen = 0;
  const first = Math.max(0, i - 200); candle.setData(Array.from({ length: i - first }, (_, j) => bar(first + j))); candle.setMarkers([]); boxes([]);
  chart.timeScale().setVisibleLogicalRange({ from: i - first - (wide() ? 100 : 50), to: i - first + 6 });
  $('lab-again').textContent = 'Stop'; if ($('lb-play')) $('lb-play').textContent = 'Stop';
  const end = Math.min(d.c.length, set.at(-1).xi + 6), gap = Math.max(18, Math.min(90, 32000 / (end - i)));
  timer = setInterval(() => {
    if (document.hidden) return;
    // Hurry through quiet stretches where the bot is waiting
    const hold = set.find(t => t.i <= i && t.xi >= i), jump = hold ? 1 : 3;
    for (let q = 0; q < jump && i < end; q++, i++) {
      candle.update(bar(i));
      const t = set.find(t => t.i === i), on = set.filter(t => t.i <= i); if (on.length) past.set(on.map(t => item(t, t.xi > i ? { open: true, note: '', now: d.c[i] } : { note: '' })), past.ink); if (t) { candle.setMarkers(marks(set, i)); q = jump; }
      const x = set.filter(t => t.xi === i); if (x.length) { x.forEach(t => { bal *= 1 + risk / 100 * t.r; seen++; }); candle.setMarkers(marks(set, i)); $('lab-now').innerHTML = `<b class="${bal >= START ? 'tf-up' : 'tf-down'}">${money(bal)}</b> after ${seen} of ${set.length} trades`; }
    }
    if (i >= end) stopPlay();
  }, gap);
}
$('lab-again').onclick = play;
$('lab-live').onclick = () => showStage(false);
addEventListener('tf-candles', () => { if (!stage.hidden && !timer && chart) { const p = chartPaint(); chart.applyOptions(p.chart); candle.applyOptions(p.candles); boxes(last.r.trades); } });

// Keep running practice bots fresh while the page is open
setInterval(() => { if (!document.hidden && tab === 'bots' && $('page-chart').classList.contains('active')) practice.forEach(async x => { const now = await catchUp(x).catch(() => null), el = $('run-' + x.id); if (el && now && !el.querySelector('[data-sure]')) el.innerHTML = runCard(practice.find(y => y.id === x.id) || x, now); }); }, 60000);
let wasWide = wide();
addEventListener('resize', () => { if (wide() !== wasWide) { wasWide = wide(); if (!stage.hidden) drawStage(); } });
if ($('page-chart').classList.contains('active')) { window.labMarket(); showBoxes(); }

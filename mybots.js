// My Bots: every practice bot in one place. What each one is worth, the trades it is in
// right now, and what it did while you were away. All of it is worked out from real prices.
import { start, soon, step } from './sync.js';
import { mount } from './alerts.js';
import { BOTS, run, stats } from './bots.js';
import { makeBot } from './rules.js';
import { START, MARKETS, TF, GRADE, nm, dec, symOf, series, pool, money, year } from './botkit.js';
import { MAX, runs, runBot, savedCfg, savedCost, newRun, settle, keep, balance, rAt, curve } from './practice.js';
import { esc, fmt } from './viz.js';

const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion:reduce)').matches, dlg = $('mb-dlg');
firebase.initializeApp({ apiKey: 'AIzaSyCtbtIlVVR0gX-KORkdiR6xo4ea4ucVbw0', authDomain: 'tradingflow.pages.dev', projectId: 'tradingflow-ad756', appId: '1:198560326062:web:2fc6fa027140fc7451683f' });
const auth = firebase.auth(); let user = null;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); soon(); return true; } catch { return false; } };
const made = () => load('tf_my_bots', []), many = (n, a, b = a + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? a : b}`;
const diff = v => Math.abs(v) < .5 ? '$0' : (v > 0 ? '+' : '−') + money(Math.abs(v)), tone = v => v > .5 ? 'tf-up' : v < -.5 ? 'tf-down' : '';
let toastT; const toast = t => { const el = $('mb-toast'); (dlg.open ? dlg : document.body).append(el); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 4200); };
const ink = () => { const s = getComputedStyle(document.body), v = n => s.getPropertyValue('--' + n).trim(); return { up: v('up'), down: v('down'), fg: v('fg'), soft: v('soft'), line: v('line'), cyan: v('cyan'), panel: v('panel') }; };
function fit(cv) { const W = cv.clientWidth, H = cv.clientHeight, r = Math.min(devicePixelRatio || 1, 2), g = cv.getContext('2d'); if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); } g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); return [g, W, H]; }

// When the last visit ended. Coming back within half an hour counts as the same visit.
const seen = load('tf_mybots_seen', 0), since = (Date.now() - seen > 1800e3 ? seen : load('tf_mybots_since', 0)) / 1000;
const stamp = () => { try { localStorage.setItem('tf_mybots_seen', Date.now()); localStorage.setItem('tf_mybots_since', since * 1000); } catch { /* private window */ } };

// ─── WHAT TO SHOW ────────────────────────────────────────────
// With nothing running, four of TradingFlow's bots stand in, clearly marked as an example.
const AGO = 30 * 86400, EG = [['trend', 'XAUUSD'], ['retest', 'SPX500'], ['momentum', 'NAS100'], ['score', 'BTCUSD']].map(([id, k]) => {
  const at = Math.floor(Date.now() / 1000) - AGO, b = BOTS.find(x => x.id === id);
  return { id: 'eg-' + id, bot: id, cfg: savedCfg(b, k, '1H'), k, tf: '1H', cost: savedCost(k), risk: 1, at, from: at - 3600, done: [] };
});
let list = [], eg = false, now = new Map(), span = 0, who = '', more = 12, live = new Map(), job = 0;
function pick() { const mine = runs(); eg = !mine.length; list = eg ? EG : mine; $('mb-runs').classList.toggle('two', eg); }

async function catchUp() {
  const me = ++job;
  await pool(list, 4, async x => {
    let got = null; try { got = await settle(x); } catch { /* shown as not loaded */ }
    if (me !== job) return;
    if (got && eg) keep(x, got);
    // Another tab or device may have changed the list while this loaded, so save onto the newest copy
    else if (got) { const all = runs(), cur = all.find(y => y.id === x.id); if (!cur) return; if (keep(cur, got)) save('tf_practice_bots', all); Object.assign(x, cur); }
    now.set(x.id, got ? { ...got, pts: curve(x, got.d, got.open) } : { bad: true }); paint();
  });
  if (me === job) { paint(); quotes(); }
}
const price = x => live.get(symOf(x.k))?.price ?? now.get(x.id)?.price;
function worth(x) { const s = now.get(x.id), bal = balance(x); return s?.open && price(x) ? bal * (1 + x.risk / 100 * rAt(s.open, price(x), x.cost)) : bal; }

async function quotes() {
  const syms = [...new Set(list.map(x => symOf(x.k)))]; if (!syms.length) return;
  try { const j = await fetch('/api/quotes?symbols=' + syms.map(encodeURIComponent).join(',')).then(r => r.json()); for (const [s, q] of Object.entries(j.quotes || {})) if (q?.price) live.set(s, q); } catch { return; }
  deck(); rails(); list.forEach(x => { const el = $('bal-' + x.id); if (el) { const v = worth(x); el.textContent = money(v); el.className = tone(v - START); } });
}

// ─── EVERYTHING TOGETHER ─────────────────────────────────────
let line = null, hover = null;
function total() {
  const ready = list.map(x => now.get(x.id)?.pts).filter(Boolean); if (!ready.length) return null;
  const end = Date.now() / 1000, first = Math.min(...list.map(x => x.at)), from = span ? Math.max(first, end - span * 86400) : first, N = 300, at = ready.map(() => 0), out = [];
  for (let i = 0; i <= N; i++) { const t = from + (end - from) * i / N; let v = 0; ready.forEach((p, n) => { while (at[n] + 1 < p.length && p[at[n] + 1][0] <= t) at[n]++; v += p[at[n]][0] <= t ? p[at[n]][1] - START : 0; }); out.push([t, v]); }
  out.at(-1)[1] = list.reduce((v, x) => v + worth(x) - START, 0); return out;
}
function deck() {
  const net = list.reduce((v, x) => v + worth(x) - START, 0), done = list.flatMap(x => x.done.map(t => ({ ...t, x }))), won = done.filter(t => t.r > 0).length, loaded = list.every(x => now.has(x.id));
  $('mb-net').textContent = loaded ? diff(net) : '…'; $('mb-net').className = loaded ? tone(net) : '';
  $('mb-tot').textContent = loaded ? `${money(list.length * START + net)} in ${many(list.length, 'account')} of ${money(START)}` : 'Catching up on every trade';
  $('mb-count').textContent = eg ? '' : `${list.length} of ${MAX}`;
  const fresh = done.filter(t => t.xt > since), cash = fresh.reduce((v, t) => { const before = balance(t.x, t.x.done.filter(o => o.xt < t.xt)); return v + before * t.x.risk / 100 * t.r; }, 0), opened = list.filter(x => now.get(x.id)?.open?.t > since).length;
  $('mb-since-h').textContent = eg ? 'The last 30 days' : since ? 'Since you were last here' : 'So far';
  $('mb-since').innerHTML = !loaded ? 'Checking…' : fresh.length ? `${many(fresh.length, 'trade')} finished and ${fresh.filter(t => t.r > 0).length || 'none'} won, for <b class="${tone(cash)}">${diff(cash)}</b>.${opened ? ` ${many(opened, 'new trade')} opened.` : ''}` : opened ? `${many(opened, 'new trade')} opened. None have finished yet.` : 'No trade has opened or finished. Your bots are still watching.';
  const best = [...list].sort((a, b) => worth(b) - worth(a))[0], openN = list.filter(x => now.get(x.id)?.open).length;
  $('mb-stats').innerHTML = [['In a trade now', `${openN} of ${list.length}`], ['Trades finished', done.length], ['Trades won', done.length ? `${won} (${Math.round(won / done.length * 100)}%)` : 'None yet'], ['Best bot', best && worth(best) > START + .5 ? esc(runBot(best).name) : 'None ahead yet']].map(([l, v]) => `<div><dt>${l}</dt><dd>${loaded ? v : '…'}</dd></div>`).join('');
  line = total(); drawLine();
}
function drawLine() {
  const cv = $('mb-line'), [g, W, H] = fit(cv), C = ink(); if (!W) return; const right = 66, foot = 26, pw = W - right, ph = H - foot;
  g.font = '600 13px Archivo, system-ui, sans-serif'; g.textBaseline = 'middle'; if (!line) return;
  const v = line.map(p => p[1]); let hi = Math.max(...v, 0), lo = Math.min(...v, 0); const least = 40 * Math.max(1, list.length); if (hi - lo < least) { hi += least / 2; lo -= least / 2; } const pad = (hi - lo) * .1; hi += pad; lo -= pad;
  const t0 = line[0][0], t1 = line.at(-1)[0], X = t => (t - t0) / (t1 - t0 || 1) * (pw - 10) + 2, Y = q => (hi - q) / (hi - lo) * ph, z = Y(0), end = v.at(-1), col = end > .5 ? C.up : end < -.5 ? C.down : C.soft;
  const raw = (hi - lo) / 4, p10 = 10 ** Math.floor(Math.log10(raw)), tick = [1, 2, 5, 10].map(m => m * p10).find(q => q >= raw);
  for (let q = Math.ceil(lo / tick) * tick; q < hi; q += tick) { const y = Y(q); if (y < 10 || y > ph - 4) continue; g.globalAlpha = Math.abs(q) < tick / 9 ? .9 : .35; g.fillStyle = C.line; g.fillRect(0, y, pw, 1); g.globalAlpha = 1; if (Math.abs(y - Y(end)) < 20) continue; g.fillStyle = C.soft; g.textAlign = 'left'; g.fillText(Math.abs(q) < tick / 9 ? 'Even' : diff(q), pw + 10, y); }
  g.fillStyle = C.soft; g.textAlign = 'center'; const days = (t1 - t0) / 86400; for (let i = 1; i < (W < 560 ? 3 : 5); i++) { const t = t0 + (t1 - t0) * i / (W < 560 ? 3 : 5); g.fillText(new Date(t * 1000).toLocaleString('en-US', days > 2 ? { month: 'short', day: 'numeric' } : { hour: 'numeric', minute: '2-digit' }), X(t), H - foot / 2 + 2); }
  // Green above even, red below
  const path = () => { g.beginPath(); line.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); };
  for (const [c, y, h] of [[C.up, 0, z], [C.down, z, ph - z]]) { g.save(); g.beginPath(); g.rect(0, y, pw, h); g.clip(); path(); g.lineTo(X(t1), z); g.lineTo(X(t0), z); g.closePath(); g.globalAlpha = .17; g.fillStyle = c; g.fill(); g.globalAlpha = 1; path(); g.lineWidth = 2.5; g.lineJoin = 'round'; g.strokeStyle = c; g.stroke(); g.restore(); }
  g.fillStyle = col; g.beginPath(); g.arc(X(t1), Y(end), 5, 0, 7); g.fill();
  const tag = diff(end), tw = g.measureText(tag).width + 14; g.beginPath(); g.roundRect(pw + 3, Y(end) - 12, Math.min(tw, right - 4), 24, 5); g.fill(); g.fillStyle = document.body.classList.contains('light') ? '#fff' : '#04101f'; g.textAlign = 'left'; g.fillText(tag, pw + 10, Y(end) + 1);
  const tip = $('mb-tip'); tip.hidden = hover == null;
  if (hover != null) { const i = Math.round(Math.min(1, Math.max(0, hover / (pw - 10))) * (line.length - 1)), p = line[i]; g.globalAlpha = .6; g.fillStyle = C.fg; g.fillRect(X(p[0]), 0, 1, ph); g.globalAlpha = 1; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 5, 0, 7); g.fill(); tip.textContent = `${new Date(p[0] * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}: ${diff(p[1])}`; tip.style.left = Math.min(Math.max(4, X(p[0]) - tip.offsetWidth / 2), W - tip.offsetWidth - 4) + 'px'; }
  cv.setAttribute('aria-label', `Profit and loss of all bots together, from ${year(t0)} to now. It is ${diff(end)}.`);
}
$('mb-line').addEventListener('pointermove', e => { hover = e.offsetX; drawLine(); }); for (const t of ['pointerleave', 'pointercancel']) $('mb-line').addEventListener(t, () => { hover = null; drawLine(); });

// ─── TRADES RUNNING NOW ──────────────────────────────────────
// The stop is always on the left and the target on the right, whether it bought or sold.
function rails() {
  const on = list.filter(x => now.get(x.id)?.open), box = $('mb-open'), asleep = x => { const q = live.get(symOf(x.k)); return q.open === false || q.marketTime && Date.now() / 1000 - q.marketTime > 1800; }, got = on.filter(x => live.has(symOf(x.k))), off = got.filter(asleep).length;
  $('mb-live').textContent = !got.length ? '' : off === got.length ? 'These markets are closed, so prices are not moving.' : `Prices update every 10 seconds.${off ? ' Some of these markets are closed.' : ''}`;
  const key = on.map(x => x.id + now.get(x.id).open.t).join(); if (!list.every(x => now.has(x.id))) return;
  if (box.dataset.key !== key || !box.innerHTML) {
    box.dataset.key = key;
    box.innerHTML = on.map(x => { const o = now.get(x.id).open; return `<article class="mb-rail" id="rail-${x.id}" style="--m1:${hue(x)}"><div class="mb-rw">${coins(x.k)}<div><b>${esc(runBot(x).name)}</b><small>${o.dir > 0 ? 'Bought' : 'Sold'} ${esc(nm(x.k))} ${when(o.t, x.tf)}</small></div></div><div class="mb-track"><i class="lose"></i><i class="win"></i><u></u><em><span></span></em><small class="a"></small><small class="b"></small><small class="c"></small></div><div class="mb-pl"><b></b><small></small></div></article>`; }).join('') || `<p class="mb-none">No bot is in a trade right now. Each one waits for its own signal, and the trade shows up here the moment it opens.</p>`;
  }
  for (const x of on) {
    const o = now.get(x.id).open, p = price(x), el = $('rail-' + x.id), f = v => fmt(v, dec(x.k)), r = rAt(o, p, x.cost), go = v => o.dir * (v - o.entry) / o.dist;
    const lo = Math.min(-1, go(o.sl)), far = o.tp == null ? Math.max(2, go(p) * 1.2) : go(o.tp), at = v => Math.min(100, Math.max(0, (v - lo) / (far - lo) * 100)), stop = at(go(o.sl)), entry = at(0), spot = at(go(p));
    const [lose, win, mark, em, a, b, c] = el.querySelector('.mb-track').children;
    lose.style.cssText = `left:${Math.min(stop, entry)}%;width:${Math.abs(entry - stop)}%`; win.style.cssText = `left:${entry}%;width:${100 - entry}%`; mark.style.left = entry + '%'; em.style.left = spot + '%'; em.className = r >= 0 ? 'up' : 'down'; em.firstChild.textContent = f(p); em.firstChild.style.transform = `translateX(${spot < 12 ? 0 : spot > 88 ? -100 : -50}%)`;
    a.textContent = 'Stop ' + f(o.sl); a.style.left = stop + '%'; b.textContent = 'In at ' + f(o.entry); b.style.left = entry + '%'; b.hidden = (entry - stop) / 100 * el.querySelector('.mb-track').clientWidth < 165; c.textContent = o.tp == null ? 'No set target' : 'Target ' + f(o.tp);
    const cash = balance(x) * x.risk / 100 * r, [pl, sub] = el.querySelector('.mb-pl').children; pl.textContent = diff(cash); pl.className = tone(cash); sub.textContent = `risking ${money(balance(x) * x.risk / 100)}`;
  }
}
const hue = x => (window.money(x.k) || ['#4fc3ff'])[0];
const when = (t, tf, full) => { const d = new Date(t * 1000), h = (Date.now() / 1000 - t) / 3600; return /^1(D|W|MO)$/.test(tf) ? year(t, tf).replace(/, \d+$/, '') : h < 20 && !full ? 'at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };

// ─── EACH BOT ────────────────────────────────────────────────
function cards() {
  const box = $('mb-runs'), key = list.map(x => x.id).join();
  if (box.dataset.key !== key) { box.dataset.key = key; box.innerHTML = list.map(x => `<article class="mb-bot" id="run-${x.id}" style="--m1:${hue(x)}"><div class="mb-bh">${coins(x.k)}<div><h3>${esc(runBot(x).name)}</h3><small>${esc(nm(x.k))}, ${TF[x.tf][2]}, risks ${x.risk}%</small></div><strong id="bal-${x.id}"></strong></div><canvas role="img"></canvas><p></p><div class="lb-acts">${eg ? `<button class="lb-btn go" data-new="${x.bot}" data-k="${x.k}" data-tf="${x.tf}">Start this one</button>` : `<button class="lb-btn go" data-show="${x.id}">See the chart</button><button class="lb-btn" data-test="${x.id}">Backtest</button><button class="lb-btn" data-stop="${x.id}">Stop</button>`}</div></article>`).join('') + (eg ? '' : list.length < MAX ? '<button class="mb-plus" data-new><b>Start another bot</b><span>Pick a bot, a market and how much it risks.</span></button>' : ''); }
  for (const x of list) {
    const el = $('run-' + x.id), s = now.get(x.id), v = worth(x), won = x.done.filter(t => t.r > 0).length, b = $('bal-' + x.id); b.textContent = s ? money(v) : '…'; b.className = s ? tone(v - START) : '';
    el.querySelector('p').textContent = !s ? 'Catching up…' : s.bad ? 'Prices did not load. It will catch up by itself in a minute.' : `${s.open ? `In a ${s.open.dir > 0 ? 'buy' : 'sell'} now.` : 'Waiting for its next signal.'} ${x.done.length ? `${many(x.done.length, 'trade')} finished, ${won} won.` : 'No finished trades yet.'} Started ${year(x.at)}.`;
    if (s?.d) candles(el.querySelector('canvas'), x, s);
  }
}
// The last candles with the bot's own trades on them: green is the target side, red is the risk
function candles(cv, x, s) {
  const [g, W, H] = fit(cv), C = ink(), d = s.d, n = Math.min(d.t.length, W < 380 ? 44 : 60), a = d.t.length - n, step = W / (n + 2), X = i => (i - a + 1) * step; if (!W) return;
  const trades = [...x.done.filter(t => t.xt >= d.t[a]).map(t => ({ ...t, sl: null })), ...(s.open ? [{ ...s.open, live: 1 }] : [])];
  let hi = Math.max(...d.h.slice(a)), lo = Math.min(...d.l.slice(a)); const room = (hi - lo) * .3; if (s.open) { hi = Math.max(hi, Math.min(hi + room, Math.max(s.open.sl, s.open.tp ?? s.open.sl))); lo = Math.min(lo, Math.max(lo - room, Math.min(s.open.sl, s.open.tp ?? s.open.sl))); }
  const pad = (hi - lo) * .08, Y = v => (hi + pad - v) / (hi - lo + pad * 2) * H, at = t => { let i = d.t.length - 1; while (i > a && d.t[i] > t) i--; return i; };
  const begin = X(at(x.at)) - step / 2; if (x.at > d.t[a]) { g.globalAlpha = .5; g.strokeStyle = C.soft; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(begin, 0); g.lineTo(begin, H); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  for (const t of trades) {
    const x1 = X(at(t.t)) - step / 2, x2 = t.live ? W : X(at(t.xt)) + step / 2, box = (v, c, al) => { g.globalAlpha = al; g.fillStyle = c; g.fillRect(x1, Math.min(Y(t.entry), Y(v)), x2 - x1, Math.abs(Y(v) - Y(t.entry))); };
    if (t.live) { box(t.sl, C.down, .26); const goal = t.tp ?? d.c.at(-1); if (t.dir * (goal - t.entry) > 0) box(goal, C.up, .26); } else box(t.exit, t.r > 0 ? C.up : C.down, .24);
    g.globalAlpha = .9; g.fillStyle = C.fg; g.fillRect(x1, Y(t.entry) - .5, x2 - x1, 1); g.globalAlpha = 1;
  }
  for (let i = a; i < d.t.length; i++) { const o = d.o[i], c = d.c[i], q = X(i), bw = Math.max(1.5, step * .62); g.fillStyle = c >= o ? C.up : C.down; g.fillRect(q - .6, Y(d.h[i]), 1.2, Math.max(1, Y(d.l[i]) - Y(d.h[i]))); g.fillRect(q - bw / 2, Math.min(Y(o), Y(c)), bw, Math.max(1.2, Math.abs(Y(o) - Y(c)))); }
  cv.setAttribute('aria-label', `${nm(x.k)} ${TF[x.tf][2]} candles with this bot's trades marked`);
}

// ─── HISTORY ─────────────────────────────────────────────────
const WHY = { target: 'Hit its target', stop: 'Hit its stop', signal: 'The signal flipped', time: 'Time was up' };
function history() {
  const all = list.flatMap(x => { let v = START; return [...x.done].sort((a, b) => a.t - b.t).map(t => { const cash = v * x.risk / 100 * t.r; v += cash; return { ...t, x, cash }; }); }).sort((a, b) => b.xt - a.xt);
  if (who && !list.some(x => x.id === who)) who = ''; const rows = who ? all.filter(t => t.x.id === who) : all, sel = $('mb-who'), opts = `<option value="">All bots</option>${list.map(x => `<option value="${x.id}"${x.id === who ? ' selected' : ''}>${esc(runBot(x).name)}, ${esc(nm(x.k))}</option>`).join('')}`;
  if (sel.dataset.key !== opts) { sel.dataset.key = opts; sel.innerHTML = opts; } sel.hidden = !all.length;
  $('mb-hist').innerHTML = rows.length ? `<table class="mb-t"><thead><tr><th>Bot</th><th>Trade</th><th>In</th><th>Out</th><th>Why it closed</th><th class="n">Result</th></tr></thead><tbody>${rows.slice(0, more).map(t => `<tr><td><span>${coins(t.x.k)}<b>${esc(runBot(t.x).name)}</b></span></td><td>${t.dir > 0 ? 'Bought' : 'Sold'} ${esc(nm(t.x.k))}</td><td data-l="In">${fmt(t.entry, dec(t.x.k))}<small>${when(t.t, t.x.tf, 1)}</small></td><td data-l="Out">${fmt(t.exit, dec(t.x.k))}<small>${when(t.xt, t.x.tf, 1)}</small></td><td>${WHY[t.why] || ''}</td><td class="n ${tone(t.cash)}">${diff(t.cash)}</td></tr>`).join('')}</tbody></table>${rows.length > more ? `<button class="lb-btn mb-more" data-more>Show more</button>` : ''}` : '<p class="mb-none">Nothing has finished yet. Each trade lands here when it hits its target, its stop, or its time limit.</p>';
}

// ─── BOTS YOU MADE ───────────────────────────────────────────
function own() {
  const m = made(); $('mb-own').innerHTML = m.length ? m.map(r => { const b = makeBot(r); return `<article><span class="lb-draw">${setupSvg(b.draw)}</span><div><h3>${esc(b.name)}</h3><p>${esc(b.rule())}</p><div class="lb-acts"><button class="lb-btn go" data-new="${esc(r.id)}">Start practicing</button><button class="lb-btn" data-edit="${esc(r.id)}">Edit</button>${r.from ? '' : `<a class="lb-btn" href="community.html#share=${esc(r.id)}">${r.shared ? 'Shared' : 'Share'}</a>`}</div></div></article>`; }).join('') : '<p class="mb-none">Describe how you trade in plain words, or show it a picture of your setup, and it becomes a bot you can test and run.</p>';
}

// ─── START A BOT ─────────────────────────────────────────────
const fits = (b, tf) => !b.max || TF[tf][1] <= b.max;
function startForm(id = 'retest', k = 'XAUUSD', tf = '1D') {
  if (!user) { location.href = './?next=mybots'; return; }
  if (runs().length >= MAX) { toast(`You can run ${MAX} bots at once. Stop one first.`); return; }
  const all = [...made().map(makeBot), ...BOTS]; let b = all.find(x => x.id === id) || all[0]; if (!fits(b, tf)) tf = Object.keys(TF).filter(t => fits(b, t)).at(-1);
  const S = { k, tf, risk: load('tf_lab_setup', {}).risk || 1 }; let turn = 0;
  dlg.innerHTML = `<div class="mb-dh"><h2 id="mb-dt">Start a bot</h2><button data-x aria-label="Close">×</button></div>
    <fieldset class="mb-pick"><legend>Which bot</legend>${all.map(x => `<label><input type="radio" name="b" value="${esc(x.id)}"${x === b ? ' checked' : ''}><span class="lb-draw">${setupSvg(x.draw)}</span><b>${esc(x.name)}</b></label>`).join('')}</fieldset><p class="mb-rule" id="ms-rule"></p>
    <label class="mb-f">Market<select id="ms-k">${Object.entries(MARKETS).map(([g, ks]) => `<optgroup label="${g}">${ks.map(x => `<option value="${x}"${x === k ? ' selected' : ''}>${esc(nm(x))}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <div class="mb-f"><span id="ms-tl">Candle size</span><div class="mb-chips" role="group" aria-labelledby="ms-tl">${Object.entries(TF).map(([t, v]) => `<button data-t="${t}">${({ '1M': '1m', '5M': '5m', '15M': '15m', '1H': '1h', '4H': '4h', '1D': 'Day', '1W': 'Week', '1MO': 'Month' })[t]}</button>`).join('')}</div></div>
    <label class="mb-f">Risk on each trade<small id="ms-risk"></small><input type="range" id="ms-r" min="0.5" max="5" step="0.5" value="${S.risk}"></label>
    <div class="mb-past" id="ms-out" aria-live="polite"></div><div class="mb-go"><button class="tf-btn" id="ms-go">Start with ${money(START)} pretend money</button></div>`;
  const show = async () => {
    const me = ++turn; if (!fits(b, S.tf)) S.tf = Object.keys(TF).filter(t => fits(b, t)).at(-1);
    dlg.querySelectorAll('[data-t]').forEach(q => { q.disabled = !fits(b, q.dataset.t); q.setAttribute('aria-pressed', q.dataset.t === S.tf); });
    const c = savedCfg(b, S.k, S.tf); $('ms-rule').textContent = b.rule(c.p); $('ms-risk').textContent = `${S.risk}% of its money, so about ${money(START * S.risk / 100)} on the first trade`; const out = $('ms-out'); out.innerHTML = '<p class="lb-load"><i></i>Testing it on past prices</p>';
    try { const d = await series(S.k, S.tf, true), s = stats(run(d, b, c, { cost: savedCost(S.k) }).trades, d, { start: START, risk: S.risk }); if (me !== turn || !out.isConnected) return; const g = GRADE[s.grade]; out.innerHTML = `<b class="${g[2] === 'up' ? 'tf-up' : g[2] === 'down' ? 'tf-down' : ''}">${g[0]}</b><p>${s.n ? `On past prices since ${year(d.t[0])}, this made ${many(s.n, 'trade')} and turned ${money(START)} into ${money(s.bal)}. Its worst drop was ${Math.round(s.dd)}%.` : 'It found no trades on this market. Try another candle size.'}</p>`; }
    catch { if (me === turn) out.innerHTML = '<p>Past prices did not load. You can still start it.</p>'; }
  };
  dlg.onchange = e => { if (e.target.name === 'b') b = all.find(x => x.id === e.target.value); else if (e.target.id === 'ms-k') S.k = e.target.value; else if (e.target.id === 'ms-r') S.risk = +e.target.value; else return; show(); };
  $('ms-r').oninput = e => { $('ms-risk').textContent = `${e.target.value}% of its money, so about ${money(START * e.target.value / 100)} on the first trade`; };
  dlg.onclick = e => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientY < r.top) dlg.close(); return; } const q = e.target.closest('button'); if (!q) return; if (q.dataset.x != null) dlg.close(); else if (q.dataset.t) { S.tf = q.dataset.t; show(); }
    else if (q.id === 'ms-go') { q.disabled = true; const x = newRun(b, S.k, S.tf, { cfg: savedCfg(b, S.k, S.tf), cost: savedCost(S.k), risk: S.risk }); if (!save('tf_practice_bots', [x, ...runs()])) { q.disabled = false; toast('This browser would not save the bot.'); return; } step('practice'); count(b); dlg.close(); again(); toast(`${b.name} is now practicing on ${nm(S.k)}.`); $('mb-runs').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' }); } };
  dlg.showModal(); dlg.scrollTop = 0; dlg.querySelector('.mb-pick input:checked').closest('label').scrollIntoView({ block: 'nearest', inline: 'center' }); show();
}
// Community counts how many people use each bot: one per account, never your own
async function count(b) { const id = b.mine ? b.mine.from : b.id; if (id && user) fetch('/api/community', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken() }, body: JSON.stringify({ do: 'use', id }) }).catch(() => {}); }

// ─── BUTTONS AND START ───────────────────────────────────────
const toChart = g => { localStorage.setItem('tf_lab_go', JSON.stringify(g)); location.href = './#chart'; };
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || dlg.contains(b)) return; const d = b.dataset, x = list.find(y => y.id === (d.show || d.test || d.stop));
  if (d.new != null) startForm(d.new || undefined, d.k, d.tf);
  else if (d.make != null) toChart({ tab: 'make' });
  else if (d.edit) toChart({ tab: 'make', edit: d.edit });
  else if (d.show && x) toChart({ tab: 'bots', show: x.id, k: x.k, tf: x.tf });
  else if (d.test && x) { if (x.mine && !made().some(m => m.id === x.mine.id)) { toast('You deleted the original of this bot, so it cannot be backtested.'); return; } toChart({ tab: 'test', bot: x.bot, k: x.k, tf: x.tf }); }
  else if (d.stop && x) { if (!d.sure) { d.sure = 1; b.textContent = 'Tap again. Its trades go too'; setTimeout(() => { if (b.isConnected) { delete d.sure; b.textContent = 'Stop'; } }, 3500); return; } save('tf_practice_bots', runs().filter(y => y.id !== x.id)); toast(`${runBot(x).name} stopped.`); again(); }
  else if (d.span != null) { span = +d.span; document.querySelectorAll('[data-span]').forEach(q => q.setAttribute('aria-pressed', q === b)); deck(); }
  else if (d.more != null) { more += 24; history(); }
});
$('mb-who').onchange = e => { who = e.target.value; more = 12; history(); };
function paint() { deck(); rails(); cards(); history(); }
function again() {
  pick(); const box = $('mb-eg'); box.hidden = !eg; $('mb-own-s').hidden = !user && !made().length; $('mb-hist-s').hidden = false;
  $('mb-lede').textContent = eg ? 'Your bots trade on pretend money and real prices, even while this page is closed.' : 'Pretend money, real prices. They catch up on every trade they missed while you were away.';
  if (eg) box.innerHTML = `<div><b>This is an example</b><p>These are four of TradingFlow’s own bots as if you had started them 30 days ago, on real prices. Start one and your own show up here.</p></div>${user ? '<button class="tf-btn" data-new>Start your first bot</button>' : '<a class="tf-btn" href="./?next=mybots">Sign up free</a>'}<a class="mb-how" href="guide.html">New to this? Five short steps</a>`;
  paint(); own(); catchUp();
}
addEventListener('tf-synced', again); addEventListener('resize', () => { drawLine(); cards(); });
new MutationObserver(() => { drawLine(); cards(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
let known = false;
auth.onAuthStateChanged(u => { user = u; $('mb-join').hidden = !!u; if (u) localStorage.setItem('tf_user', 1); else localStorage.removeItem('tf_user'); known = true; again(); mount($('al-box')); });
start(auth); stamp();
setInterval(() => { if (!document.hidden) stamp(); }, 60000);
setInterval(() => { if (!document.hidden && known) catchUp(); }, 60000); setInterval(() => { if (!document.hidden && known) quotes(); }, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && known) catchUp(); });

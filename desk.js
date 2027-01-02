// The home page under the chase. Every number comes from desk.json (tools/desk-build.mjs),
// which is a test on real past prices, or is worked out here from the visitor's own words.
import { UP_MARKETS as KS, botById, run, stats } from './bots.js';
import { readWords, makeBot, describe, describeExit } from './rules.js';
import { GRADE, START, money, cost0, nm } from './botkit.js';
import { esc, fmt } from './viz.js';

const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const mix = (a, b, k) => a + (b - a) * k, lim = (v, a, b) => Math.min(b, Math.max(a, v));
const date = (d, o = { month: 'short', day: 'numeric', year: 'numeric' }) => new Date(d * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const UP = '#45e08a', DOWN = '#ff7086', FG = '#f1fbff', SOFT = '#a9c6dc', BOT = '#5ff0e0';
const FONT = '600 13px Archivo, system-ui, sans-serif', hue = k => window.money(k)[0];
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function fit(cv) {
  const W = cv.clientWidth, H = cv.clientHeight, r = Math.min(devicePixelRatio || 1, 2), g = cv.getContext('2d');
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); return [g, W, H];
}
// Last candle that starts on or before a day
function at(t, d) { let a = 0, b = t.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (t[m] <= d) a = m; else b = m - 1; } return a; }

// ─── THE REPLAY ──────────────────────────────────────────────
const WHY = { ta: 'hit its target', st: 'hit its stop', si: 'signal flipped', ti: 'time was up' };
function replay(D) {
  const first = D.from / 86400, last = D.to / 86400, tape = D.tape.map(([k, b, t, xt, dir, e, s, g, x, p, why]) => ({ k: KS[k], b, t, xt, dir, e, s, g, x, p, why }));
  const chart = $('d-chart'), curve = $('d-curve'), seek = $('d-seek'), play = $('d-play');
  let now = still ? last : first, k = 'NAS100', going = false, seen = false, wanted = !still, speed = 1, was = 0, range = null, told = '', frame = 0;
  seek.min = first; seek.max = last;

  const worth = list => { if (now >= last) return list.at(-1); const q = lim((now - first) / 2, 0, list.length - 1), i = Math.floor(q); return mix(list[i], list[Math.min(i + 1, list.length - 1)], q - i); };
  const shut = t => now >= t.xt + .9 || now >= last;
  const open = t => t.t <= now && !shut(t);

  function candles() {
    const [g, W, H] = fit(chart), c = D.candles[k], small = W < 620, right = small ? 58 : 74, foot = 26, pw = W - right, ph = H - foot;
    const i = at(c.t, now), f = i + 1 < c.t.length ? lim((now - c.t[i]) / (c.t[i + 1] - c.t[i]), 0, 1) : 1;
    const n = small ? 46 : 96, step = pw / (n + 7), from = Math.max(0, i - n - 1), X = j => pw - step * 6 - (i + f - j) * step;
    // The newest candle fills in as its day goes by
    const px = c.o[i] + (c.c[i] - c.o[i]) * f, top = Math.max(px, mix(c.o[i], c.h[i], Math.min(1, f * 1.5))), bot = Math.min(px, mix(c.o[i], c.l[i], Math.min(1, f * 1.5)));
    let hi = top, lo = bot; for (let j = from; j < i; j++) { hi = Math.max(hi, c.h[j]); lo = Math.min(lo, c.l[j]); }
    const near = tape.filter(t => t.k === k && t.t <= now && t.xt >= c.t[from]), room = (hi - lo) * .28;
    for (const t of near.filter(open)) { hi = Math.max(hi, Math.min(Math.max(t.s, t.g ?? t.s), hi + room)); lo = Math.min(lo, Math.max(Math.min(t.s, t.g ?? t.s), lo - room)); }
    const pad = (hi - lo) * .07; hi += pad; lo -= pad;
    const ease = Math.min(.6, .1 + speed * .06); // keeps the newest candle in view however fast it plays
    range = going && range?.k === k ? { k, hi: Math.max(top + pad, mix(range.hi, hi, ease)), lo: Math.min(bot - pad, mix(range.lo, lo, ease)) } : { k, hi, lo };
    const Y = v => (range.hi - v) / (range.hi - range.lo) * ph, dp = range.hi > 5000 ? 0 : 1;

    g.font = FONT; g.textBaseline = 'middle'; g.textAlign = 'left';
    const raw = (range.hi - range.lo) / 5, p10 = 10 ** Math.floor(Math.log10(raw)), tick = [1, 2, 5, 10].map(m => m * p10).find(v => v >= raw);
    for (let v = Math.ceil(range.lo / tick) * tick; v < range.hi; v += tick) { const y = Y(v); if (y < 10 || y > ph - 6) continue; g.fillStyle = 'rgba(150,205,240,.09)'; g.fillRect(0, y, pw, 1); if (Math.abs(y - Y(px)) < 21) continue; g.fillStyle = SOFT; g.fillText(fmt(v, tick < 1 ? 1 : 0), pw + 10, y); }
    g.save(); g.beginPath(); g.rect(0, 0, pw, H); g.clip();
    let seenMonth = '', lastX = -99; g.fillStyle = SOFT; g.textAlign = 'center';
    for (let j = from; j <= i; j++) { const m = date(c.t[j], { month: 'short' }), x = X(j); if (m !== seenMonth) { if (seenMonth && x - lastX > 62) { g.fillText(m === 'Jan' ? date(c.t[j], { year: 'numeric' }) : m, x, H - foot / 2 + 1); lastX = x; } seenMonth = m; } }
    g.beginPath(); g.rect(0, 0, pw, ph); g.clip();

    // Green is what the trade is after, red is what it risks
    for (const t of near) {
      const live = open(t), x1 = X(at(c.t, t.t)) - step / 2, x2 = live ? pw - step * 1.2 : X(at(c.t, t.xt)) + step / 2, a = live ? .2 : .06, goal = t.g ?? (live ? px : t.x);
      const box = (v1, v2, col) => { g.fillStyle = col; const y1 = Y(v1), y2 = Y(v2); g.fillRect(x1, Math.min(y1, y2), x2 - x1, Math.abs(y2 - y1)); };
      box(t.e, t.s, `rgba(255,112,134,${a})`); if (t.dir * (goal - t.e) > 0) box(t.e, goal, `rgba(69,224,138,${a})`);
      g.fillStyle = live ? 'rgba(241,251,255,.75)' : 'rgba(241,251,255,.22)'; g.fillRect(x1, Y(t.e) - .5, x2 - x1, 1);
    }
    const bw = Math.max(1.5, step * .64);
    for (let j = from; j <= i; j++) {
      const end = j === i, o = c.o[j], cl = end ? px : c.c[j], h = end ? top : c.h[j], l = end ? bot : c.l[j], x = X(j); g.fillStyle = cl >= o ? UP : DOWN;
      g.fillRect(x - .6, Y(h), 1.2, Math.max(1, Y(l) - Y(h))); g.fillRect(x - bw / 2, Math.min(Y(o), Y(cl)), bw, Math.max(1.2, Math.abs(Y(o) - Y(cl))));
    }
    // What each trade did, moved apart when two would overlap
    const taken = []; g.textAlign = 'left';
    const tag = (text, x, y, bg, ink) => { const w = g.measureText(text).width + 14; x = lim(x, 4, pw - w - 4); y = lim(y, 14, ph - 14); for (let s = 0; s < 8 && taken.some(r => x < r[0] + r[2] + 4 && x + w + 4 > r[0] && Math.abs(y - r[1]) < 24); s++) y += y > ph / 2 ? -24 : 24; taken.push([x, y, w]); g.fillStyle = bg; g.beginPath(); g.roundRect(x, y - 11, w, 22, 5); g.fill(); g.fillStyle = ink; g.fillText(text, x + 7, y + .5); };
    for (const t of near.filter(open)) tag(`${botById(t.b).name} ${t.dir > 0 ? 'bought' : 'sold'}`, X(at(c.t, t.t)) - step / 2, Y(t.e) + (t.dir > 0 ? 18 : -18), 'rgba(6,24,44,.92)', FG);
    for (const t of near.filter(t => !open(t)).slice(-5).reverse()) { const x = X(at(c.t, t.xt)); if (x > 0) tag((t.p >= 0 ? '+' : '') + money(t.p), x - 24, Y(t.x) + (t.dir * t.p > 0 ? -20 : 20), t.p >= 0 ? UP : DOWN, '#04101f'); }
    g.restore();
    const y = Y(px), up = px >= c.o[i]; g.fillStyle = up ? UP : DOWN; g.fillRect(0, y - .5, pw, 1); g.beginPath(); g.roundRect(pw + 2, y - 12, right - 4, 24, 5); g.fill(); g.fillStyle = '#04101f'; g.textAlign = 'left'; g.fillText(fmt(px, dp), pw + 9, y + .5);
  }

  let lines = null;
  function account() {
    const [g, W, H] = fit(curve), pad = 8, n = D.eq.length, top = Math.max(...D.eq, ...D.hold) * 1.05, X = i => pad + i / (n - 1) * (W - pad * 2), Y = v => 14 + (1 - v / top) * (H - 42);
    if (lines?.W !== W || lines.H !== H) { const path = list => { const p = new Path2D(); list.forEach((v, i) => p.lineTo(X(i), Y(v))); return p; }; lines = { W, H, bot: path(D.eq), hold: path(D.hold) }; }
    const x = lim(X((now - first) / 2), pad, W - pad); g.font = FONT; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round';
    for (let v = 20000; v < top; v += 20000) { g.fillStyle = 'rgba(150,205,240,.09)'; g.fillRect(pad, Y(v), W - pad * 2, 1); g.fillStyle = SOFT; g.fillText('$' + v / 1000 + 'k', pad + 2, Y(v) - 10); }
    for (let y = 2019; y <= 2100; y++) { const d = Date.UTC(y, 0, 1) / 864e5; if (d > last - 120) break; const lx = X((d - first) / 2); if (W < 620 && y % 2 === 0) continue; g.fillStyle = SOFT; g.textAlign = 'left'; g.fillText(y, lx, H - 11); }
    const both = (a, b) => { g.lineWidth = 2; g.strokeStyle = `rgba(169,198,220,${a})`; g.stroke(lines.hold); g.lineWidth = 2.6; g.strokeStyle = `rgba(95,240,224,${b})`; g.stroke(lines.bot); };
    both(.2, .24); g.save(); g.beginPath(); g.rect(0, 0, x, H); g.clip(); both(.75, 1); g.restore();
    g.fillStyle = 'rgba(241,251,255,.6)'; g.fillRect(x - .75, 6, 1.5, H - 30);
    for (const [list, col] of [[D.hold, SOFT], [D.eq, BOT]]) { g.fillStyle = '#04101f'; g.beginPath(); g.arc(x, Y(worth(list)), 7, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, Y(worth(list)), 5, 0, 7); g.fill(); }
  }

  function words() {
    const done = tape.filter(t => t.t <= now && shut(t)), on = tape.filter(open), v = worth(D.eq), key = [done.length, on.length, k].join();
    $('d-bal').textContent = money(v); $('d-hold').textContent = money(worth(D.hold)); $('d-date').textContent = date(now);
    if (document.activeElement !== seek || going) seek.value = now;
    if (key === told) return; told = key;
    seek.setAttribute('aria-valuetext', `${date(now)}, account ${money(v)}`);
    $('d-won').textContent = done.length ? `${done.filter(t => t.p > 0).length} of ${done.length}` : '0'; $('d-on').textContent = on.length;
    $('d-log').innerHTML = done.slice(-6).reverse().map(t => `<li>${coins(t.k)}<span><b>${esc(nm(t.k))}</b><small>${esc(botById(t.b).name)}, ${t.why === 'st' && t.p > 0 ? 'locked in a win' : WHY[t.why]}</small></span><em class="${t.p >= 0 ? 'tf-up' : 'tf-down'}">${t.p >= 0 ? '+' : ''}${money(t.p)}</em></li>`).join('') || '<li class="d-wait">Waiting for the first trade to close.</li>';
    document.querySelectorAll('#d-tabs button').forEach(b => { const o = on.filter(t => t.k === b.dataset.k).length; b.setAttribute('aria-pressed', b.dataset.k === k); b.querySelector('small').textContent = o ? many(o, 'open trade') : 'Waiting'; b.classList.toggle('on', !!o); });
  }
  const draw = () => { if (!chart.clientWidth) return; candles(); account(); words(); };
  const button = () => { play.textContent = going ? 'Pause' : now >= last ? 'Play again' : 'Play'; };
  function tick(t) {
    frame = 0; if (!going) return;
    now = Math.min(last, now + Math.min(t - was, 60) / 1000 * 13 * speed); was = t; draw();
    if (now >= last) { going = wanted = false; button(); return; } frame = requestAnimationFrame(tick);
  }
  function run1() { const go = wanted && seen && !document.hidden; if (go === going) return; going = go; button(); if (go) { was = performance.now(); frame ||= requestAnimationFrame(tick); } }

  $('d-tabs').innerHTML = ['NAS100', 'SPX500', 'XAUUSD', 'BTCUSD'].map(x => `<button type="button" data-k="${x}" style="--m1:${hue(x)}">${coins(x)}<span><b>${esc(nm(x))}</b><small></small></span></button>`).join('');
  $('d-tabs').onclick = e => { const b = e.target.closest('button'); if (b) { k = b.dataset.k; draw(); } };
  play.onclick = () => { if (now >= last) now = first; wanted = !going; run1(); draw(); };
  $('d-speed').onclick = e => { const b = e.target.closest('button'); if (!b) return; speed = +b.dataset.x; $('d-speed').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
  seek.oninput = () => { now = +seek.value; draw(); button(); };
  document.addEventListener('visibilitychange', run1);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run1(); }, { threshold: .15 }).observe($('d-term'));
  new ResizeObserver(draw).observe($('d-term')); button(); draw();
}

// ─── SAY IT, TEST IT ─────────────────────────────────────────
const SAY = [['Breakout', 'Buy when price breaks the 20 day high. Trail the stop.'], ['Pullback', 'Buy a pullback to the 20 EMA when price is above the 200 EMA. Target 3 to 1.'], ['Oversold', 'Buy when RSI drops below 30. Stop 2%, target 4%.'], ['Three red days', 'Buy after 3 red candles in an uptrend. Close after 5 days.']];
function say(D) {
  const box = $('y-text'), out = $('y-out'); let k = 'BTCUSD', made = null, res = {};
  const days = Object.fromEntries(KS.map(x => [x, { ...D.candles[x], t: D.candles[x].t.map(t => t * 86400) }]));
  function line(s, d) {
    const w = 640, h = 230, hi = Math.max(...s.curve), lo = Math.min(...s.curve), sp = hi - lo || 1, t0 = D.from, t1 = d.t.at(-1), X = t => ((t - t0) / (t1 - t0) * w).toFixed(1), Y = v => (10 + (hi - v) / sp * (h - 20)).toFixed(1);
    const pts = [[t0, START], ...s.trades.map((t, i) => [t.xt, s.curve[i + 1]]), [t1, s.bal]];
    return `<svg class="y-line ${s.bal >= START ? 'tf-up' : 'tf-down'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Account from ${money(START)} to ${money(s.bal)}"><line x1="0" x2="${w}" y1="${Y(START)}" y2="${Y(START)}"/><polyline pathLength="1" points="${pts.map(([t, v]) => X(t) + ',' + Y(v)).join(' ')}"/></svg>`;
  }
  function paint() {
    const s = res[k], [head, why] = GRADE[s.grade];
    out.innerHTML = `<div class="y-read"><h3>What the bot will do</h3><p>${esc(describe(made.spec))}</p><p>${esc(describeExit(made.bot.cfg))}</p>${made.missed.length ? `<p class="y-miss">It can’t test ${made.missed.map(m => `“${esc(m)}”`).join(', ')} yet, so this leaves that out.</p>` : ''}
        <button type="button" class="tf-btn" id="y-go">Open this bot on the chart</button></div>
      <div class="y-res"><div class="y-tabs" role="group" aria-label="Market">${['BTCUSD', 'XAUUSD', 'NAS100', 'SPX500'].map(x => `<button type="button" data-k="${x}" aria-pressed="${x === k}" style="--m1:${hue(x)}"><span>${coins(x)}${esc(nm(x))}</span><b class="${res[x].bal >= START ? 'tf-up' : 'tf-down'}">${money(res[x].bal)}</b></button>`).join('')}</div>
        ${s.n ? line(s, days[k]) : '<p class="y-none">It never found a trade on this market.</p>'}
        <p class="y-sum"><b>${s.n ? head : 'No trades'}.</b> ${s.n ? `${money(START)} became ${money(s.bal)} over ${many(s.n, 'trade')}. It won ${Math.round(s.win * 100)}% of them, and the worst drop was ${s.dd.toFixed(0)}%. ${esc(why(s))}` : 'Try a looser rule, or another market.'}</p></div>`;
    $('y-go').onclick = () => { localStorage.setItem('tf_lab_go', JSON.stringify({ tab: 'make', k, tf: '1D', draft: { text: box.value, spec: made.spec } })); tfRoute('chart'); };
    out.querySelector('.y-tabs').onclick = e => { const b = e.target.closest('button'); if (b) { k = b.dataset.k; paint(); out.querySelector(`[data-k="${k}"]`).focus(); } };
  }
  function go() {
    const text = box.value.trim(), w = readWords(text), err = $('y-err'); err.textContent = '';
    if (!w.spec.rules.length) { err.textContent = w.missed.length ? `This quick test can’t use “${w.missed[0]}” yet. Try a rule about price, averages or RSI.` : 'There is no buy or sell rule in that yet. Say when to get in, like “buy when price breaks the 20 day high”.'; return; }
    const bot = makeBot({ id: 'say', spec: w.spec }); made = { spec: w.spec, bot, missed: w.missed };
    for (const x of KS) { const d = days[x], { trades } = run(d, bot, bot.cfg, { cost: cost0(x), from: D.from }); res[x] = { ...stats(trades, d), trades }; }
    paint();
  }
  $('y-form').onsubmit = e => { e.preventDefault(); go(); };
  box.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } };
  $('y-try').innerHTML = SAY.map(([n], i) => `<button type="button" data-i="${i}">${n}</button>`).join('');
  $('y-try').onclick = e => { const b = e.target.closest('button'); if (b) { box.value = SAY[b.dataset.i][1]; go(); } };
  if (!box.value.trim()) box.value = SAY[0][1]; go();
}

// ─── WIN RATE AGAINST WIN SIZE ───────────────────────────────
function odds(D) {
  const W = innerWidth < 769 ? 400 : 700, H = W === 400 ? 380 : 440, L = 34, B = 44, x0 = .2, x1 = .8, top = 6.6, X = p => L + (p - x0) / (x1 - x0) * (W - L - 10), Y = v => 30 + (1 - v / top) * (H - B - 30);
  const even = Array.from({ length: 61 }, (_, i) => { const p = x0 + i * .01; return [X(p), Y((1 - p) / p)]; }), dots = D.grid.map(g => ({ ...g, x: g.win, y: g.w / g.l }));
  const curve = even.map(p => p.map(v => v.toFixed(1)).join(',')).join(' '), t = (x, y, s, c = '', a = 'start') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${s}</text>`;
  $('o-plot').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Each bot by how often it wins and how big its wins are">
    <polygon class="o-win" points="${curve} ${X(x1)},30 ${X(x0)},30"/><polygon class="o-lose" points="${curve} ${X(x1)},${Y(0)} ${X(x0)},${Y(0)}"/><polyline class="o-even" points="${curve}"/>
    ${[2, 4, 6].map(v => t(L - 8, Y(v) + 4, v + '×', '', 'end')).join('')}${[20, 40, 60, 80].map(v => t(X(v / 100), H - 24, v + '%', '', v === 80 ? 'end' : 'middle')).join('')}
    ${t(X(.5), H - 4, 'How often it wins', 'o-ax', 'middle')}${t(L, 15, 'Size of the average win, next to the average loss', 'o-ax')}
    ${t(X(.6), Y(3.1), 'Makes money', 'tf-up', 'middle')}${t(X(.27), Y(.55), 'Loses money', 'tf-down', 'middle')}
    ${dots.map((d, i) => `<circle class="${d.avg > 0 ? 'up' : 'down'}" cx="${X(d.x).toFixed(1)}" cy="${Y(d.y).toFixed(1)}" r="7"/><circle class="o-hit" data-i="${i}" cx="${X(d.x).toFixed(1)}" cy="${Y(d.y).toFixed(1)}" r="16"/>`).join('')}</svg>`;
  const many30 = dots.filter(d => d.n >= 30), good = many30.filter(d => d.avg > 0).sort((a, b) => a.win - b.win || b.avg - a.avg)[0], bad = many30.filter(d => d.avg < 0).sort((a, b) => b.win - a.win)[0];
  const name = d => `${botById(d.b).name} on ${nm(d.k)}`, p = v => Math.round(v * 100) + '%';
  $('o-good').innerHTML = `<b>${esc(name(good))}</b> won only ${p(good.win)} of its trades and made money, because its wins were ${good.y.toFixed(1)} times its losses.`;
  $('o-bad').innerHTML = `<b>${esc(name(bad))}</b> won more often, ${p(bad.win)}, and lost money. Its wins were only ${bad.y.toFixed(1)} times its losses.`;
  const pick = e => { const c = e.target.closest?.('.o-hit'); if (!c) return; const d = dots[c.dataset.i]; $('o-plot').querySelectorAll('.pick').forEach(x => x.classList.remove('pick')); c.previousElementSibling.classList.add('pick'); $('o-say').textContent = `${name(d)}: won ${p(d.win)} of ${d.n} trades, wins ${d.y.toFixed(1)} times the size of losses. It ${d.avg > 0 ? 'made' : 'lost'} money.`; };
  $('o-plot').onpointerover = pick; $('o-plot').onclick = pick;
}

// ─── A LOSING STREAK ─────────────────────────────────────────
function streak(D) {
  const n = D.streak, s = $('k-risk'), bars = $('k-bars'); $('k-n').textContent = n; bars.innerHTML = '<i></i>'.repeat(n + 1);
  const set = () => { const r = s.value / 100, left = (1 - r) ** n; [...bars.children].forEach((b, i) => b.style.setProperty('--h', ((1 - r) ** i).toFixed(4))); $('k-pct').textContent = s.value + '%'; $('k-left').textContent = money(START * left); $('k-back').textContent = '+' + Math.round((1 / left - 1) * 100).toLocaleString('en-US') + '%'; bars.setAttribute('aria-label', `${money(START)} falls to ${money(START * left)} after ${n} losses in a row`); };
  s.oninput = set; set();
}

// ─── RUSH HOURS ──────────────────────────────────────────────
const clock = h => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
function hours(D) {
  const list = Object.keys(D.hours).sort((a, b) => ['EURUSD', 'XAUUSD', 'NAS100', 'BTCUSD'].indexOf(a) - ['EURUSD', 'XAUUSD', 'NAS100', 'BTCUSD'].indexOf(b)), box = $('r-grid'), note = $('r-say');
  box.innerHTML = '<div class="r-row r-top" aria-hidden="true"><b></b>' + Array.from({ length: 24 }, (_, h) => `<span>${h % 6 ? '' : clock(h)}</span>`).join('') + '</div>' + list.map(k => { const v = D.hours[k], hi = Math.max(...v), lo = Math.min(...v.filter(Boolean)); return `<div class="r-row"><b>${coins(k)}${esc(nm(k))}</b>${v.map((x, h) => `<i data-h="${h}" data-k="${k}" style="--v:${x ? ((x - lo) / (hi - lo)).toFixed(2) : 0}"${x ? '' : ' class="shut"'}></i>`).join('')}</div>`; }).join('');
  const tell = (k, h) => { const v = D.hours[k][h]; return v ? `${nm(k)} usually moves ${v.toFixed(2)}% between ${clock(h)} and ${clock((h + 1) % 24)}.` : `${nm(k)} is closed from ${clock(h)} to ${clock((h + 1) % 24)}.`; };
  const live = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])), h = +p.hour, rest = p.weekday === 'Sat' || p.weekday === 'Sun' && h < 18 || p.weekday === 'Fri' && h >= 17;
    box.querySelectorAll('[data-h]').forEach(i => i.classList.toggle('now', +i.dataset.h === h)); note.textContent = `It’s ${clock(h)} in New York. ` + (rest ? 'The other markets are closed for the weekend, and Bitcoin never closes.' : tell('BTCUSD', h));
  };
  box.onpointerover = box.onclick = e => { const i = e.target.closest('[data-h]'); if (i) note.textContent = tell(i.dataset.k, +i.dataset.h); }; box.onpointerleave = live;
  live(); setInterval(live, 60000);
}

// Real candles along the bottom of the last screen
function floor(D) {
  const cv = $('e-floor'), c = D.candles.XAUUSD, draw = () => {
    if (!cv.clientWidth) return; const [g, W, H] = fit(cv), n = Math.round(W / 15), s = c.c.length - n, hi = Math.max(...c.h.slice(s)), lo = Math.min(...c.l.slice(s)), Y = v => 8 + (hi - v) / (hi - lo) * (H - 16);
    for (let i = 0; i < n; i++) { const j = s + i, x = (i + .5) * W / n; g.fillStyle = c.c[j] >= c.o[j] ? UP : DOWN; g.fillRect(x - .75, Y(c.h[j]), 1.5, Y(c.l[j]) - Y(c.h[j])); g.fillRect(x - 4.5, Math.min(Y(c.o[j]), Y(c.c[j])), 9, Math.max(1.5, Math.abs(Y(c.o[j]) - Y(c.c[j])))); }
  }; new ResizeObserver(draw).observe(cv);
}

function facts(D) {
  const lost = D.grid.filter(g => g.avg <= 0).length, luck = Object.keys(D.rnd).map(b => D.rnd[b].rnd / D.rnd[b].avg), rnd = Math.round(luck.reduce((a, b) => a + b) / luck.length * 10) * 10;
  $('d-h').textContent = `In testing, four bots turned $10,000 into ${money(D.bal)}`;
  $('d-sub').textContent = `Buying the same four markets and holding ended at ${money(D.hold.at(-1))}, and at one point it was down ${D.holdDd.toFixed(0)}%. The bots were never down more than ${D.dd.toFixed(0)}%. This is a test on past prices, not real money.`;
  $('d-how').innerHTML = [
    `Real daily prices from ${date(D.from / 86400)} to ${date(D.to / 86400)}, with trading costs taken out. Nobody traded this with real money.`,
    `Each trade risks 1% of the account. Up to ${D.most} were open at once, so a bad day could hit many of them together.`,
    `The settings were picked on prices from before 2019. We then kept the four bots, out of seven, that beat random trades on the years shown here. That makes this result look better than you should expect from now on.`,
    `These markets mostly went up. Random trades with the same exits made about ${rnd}% as much per trade.`,
    `Not every bot works. Across all seven on these markets, ${lost} of ${D.grid.length} tests lost money. Past results do not promise future ones.`].map(x => `<li>${x}</li>`).join('');
}

/** Load the numbers once the page is close to needing them, then start each part. */
export function startDesk() {
  // Watches every section, so a jump straight to the bottom of the page still loads it
  const near = new IntersectionObserver(async (list, o) => {
    if (!list.some(e => e.isIntersecting)) return; o.disconnect();
    try {
      const r = await fetch('desk.json'); if (!r.ok) throw Error('desk ' + r.status); const D = await r.json();
      await document.fonts?.load(FONT).catch(() => {});
      for (const part of [facts, replay, say, odds, streak, hours, floor]) try { part(D); } catch (err) { console.warn('home', part.name, err.message); }
    } catch (err) { console.warn(err.message); $('d-log').innerHTML = '<li class="d-wait">The replay did not load. Refresh to try again.</li>'; }
  }, { rootMargin: '900px 0px' });
  document.querySelectorAll('#page-home main>section:not(.s-top):not(.u-tick)').forEach(x => near.observe(x));
}

// Bot Battles: a weekly race on the Community page. Every bot starts with the same pretend
// money and trades the same five markets on real prices, from Sunday 6 PM to Friday 5 PM
// New York time. Nothing is typed in or stored: the whole race is worked out from the prices.
import { BOTS, defaults, run } from './bots.js';
import { makeBot } from './rules.js';
import { START, TF, nm, cost0, series, pool, money } from './botkit.js';
import { esc } from './viz.js';

const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const COURSE = ['XAUUSD', 'BTCUSD', 'SPX500', 'NAS100', 'EURUSD'], RISK = START / 100, HOUR = 3600, LONG = 119; // hours in a race
const diff = v => Math.abs(v) < .5 ? '$0' : (v > 0 ? '+' : '−') + money(Math.abs(v)), tone = v => v > .5 ? 'tf-up' : v < -.5 ? 'tf-down' : '';

// ─── THE WEEK ────────────────────────────────────────────────
const ny = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', weekday: 'short', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(t * 1000).map(x => [x.type, x.value])); return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), s: +p.hour * 3600 + +p.minute * 60 + +p.second }; };
/** When the race that is on, or the last one that was, began: the latest Sunday 6 PM in New York. */
export function weekStart(t) {
  const n = ny(t); let d = n.day; if (!d && n.s < 18 * HOUR) d = 7;
  let s = Math.floor(t) - n.s - d * 86400 + 18 * HOUR; // clocks may have changed since, so check the hour
  const off = ny(s); s += 18 * HOUR - off.s + (off.day === 6 ? 86400 : off.day === 1 ? -86400 : 0); return s;
}

// ─── ONE BOT'S RACE ──────────────────────────────────────────
const cutAt = (d, end) => { let n = d.t.length; while (n && d.t[n - 1] >= end) n--; return n === d.t.length ? d : { t: d.t.slice(0, n), o: d.o.slice(0, n), h: d.h.slice(0, n), l: d.l.slice(0, n), c: d.c.slice(0, n), v: d.v?.slice(0, n) }; };
/** Each trade risks $100, so the order they close in makes no difference. */
export function race(bot, prices, from, end) {
  const tf = bot.max && bot.max < HOUR ? '15M' : '1H', secs = TF[tf][1], hours = Math.max(1, Math.min(LONG, Math.ceil((end - from) / HOUR))), worth = Array(hours + 1).fill(START), trades = [];
  let ready = 0;
  for (const k of COURSE) {
    const all = prices[k + tf]; if (!all) continue; const d = cutAt(all, end); if (!(d.t[60] < from)) continue; ready++;
    const r = run(d, bot, defaults(bot, k, tf), { cost: cost0(k), from: from - secs });
    for (const t of [...r.trades, ...(r.open ? [{ ...r.open, live: 1 }] : [])]) {
      trades.push({ k, t: t.t, xt: t.xt, dir: t.dir, r: t.r, live: t.live, why: t.why });
      let i = t.i; for (let h = 1; h <= hours; h++) {
        const at = h === hours ? end : from + h * HOUR; if (at <= t.t) continue;
        if (h === hours || !t.live && at >= t.xt + secs) { worth[h] += RISK * t.r; continue; }
        while (i + 1 < d.t.length && d.t[i + 1] + secs <= at) i++;
        worth[h] += RISK * (t.dir * (d.c[i] - t.entry) - t.entry * cost0(k) / 100) / t.dist;
      }
    }
  }
  return ready === COURSE.length ? { worth, trades: trades.sort((a, b) => b.t - a.t), end: worth.at(-1) } : null;
}

// ─── THE PAGE ────────────────────────────────────────────────
/** entries(): who races. open(id): shows one bot. enter(): the share form. */
export function mountBattle(box, { entries, open, enter }) {
  let cars = [], from = 0, end = 0, live = false, head = 0, going = false, held = '', all = false, prices = null, last = 0, job = 0;
  box.innerHTML = `<div class="bt-top"><div><h2 id="bt-h">Bot Battles</h2><p>Every bot starts the week with ${money(START)} of pretend money and trades the same five markets on real prices. Most money on Friday wins.</p></div><div class="bt-clock" id="bt-clock"></div></div>
    <div class="bt-term"><div class="bt-main"><div class="bt-map"><canvas id="bt-map" role="img"></canvas></div><div class="bt-bar"><button class="tf-btn" id="bt-play">Play the week</button><b id="bt-when"></b><input type="range" id="bt-seek" min="0" max="1" step="0.1" value="0" aria-label="Moment in the week"></div></div>
      <div class="bt-side"><ol id="bt-list"><li class="bt-wait"><p class="lb-load"><i></i>Racing every bot over this week’s prices</p></li></ol><button class="lb-btn" id="bt-all" hidden></button></div></div>
    <div class="bt-pick" id="bt-pick" hidden></div>
    <div class="bt-low"><div><h3>Past winners</h3><ol class="bt-past" id="bt-past"></ol></div><div class="bt-join"><h3>Put your bot in</h3><p>Share a bot and it races from the next Sunday. A bot changed mid-week sits out until then, so nobody can tune one to prices that already happened.</p><button class="lb-btn go" id="bt-enter">Enter a bot</button></div></div>`;
  const cv = $('bt-map'), seek = $('bt-seek'), play = $('bt-play');
  const ink = () => { const s = getComputedStyle(document.body), v = n => s.getPropertyValue('--' + n).trim(); return { up: v('up'), down: v('down'), fg: v('fg'), soft: v('soft'), line: v('line'), panel: v('panel'), medal: document.body.classList.contains('light') ? ['#a87400', '#5b6b80', '#a4572a'] : ['#ffd262', '#d5e3ee', '#f0a070'] }; };
  const at = (c, h) => { const i = Math.min(Math.floor(h), c.worth.length - 1), j = Math.min(i + 1, c.worth.length - 1); return c.worth[i] + (c.worth[j] - c.worth[i]) * (h - i); };
  const order = h => [...cars].sort((a, b) => at(b, h) - at(a, h) || a.n - b.n);
  const long = () => cars[0].worth.length - 1, clock = h => new Date((h >= long() ? end : from + h * HOUR) * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'long', hour: 'numeric', ...(h >= long() && live ? { minute: '2-digit' } : {}) });

  function rows() {
    const rank = order(head), show = all ? rank.length : 8, list = $('bt-list');
    rank.forEach((c, i) => {
      const el = c.el, v = at(c, head) - START; el.style.transform = `translateY(${i * 56}px)`; el.hidden = i >= show; el.classList.toggle('on', c.id === held);
      const [num, , name, sum] = el.firstChild.children; num.textContent = i + 1; num.className = 'bt-n' + (i < 3 && v > .5 ? ' m' + i : ''); sum.textContent = diff(v); sum.className = tone(v); name.lastChild.textContent = c.trades.length ? c.by : c.by + ', no trades yet';
      el.firstChild.setAttribute('aria-label', `${c.name} is number ${i + 1}, ${diff(v)}`);
    });
    list.style.height = Math.min(show, rank.length) * 56 + 'px'; const b = $('bt-all'); b.hidden = rank.length <= 8; b.textContent = all ? 'Show the top 8' : `Show all ${rank.length} bots`;
  }
  let band = null;
  function draw() {
    const W = cv.clientWidth, H = cv.clientHeight, q = Math.min(devicePixelRatio || 1, 2), g = cv.getContext('2d'); if (!W || !cars.length) return;
    if (cv.width !== Math.round(W * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(W * q); cv.height = Math.round(H * q); } g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H);
    const C = ink(), small = W < 560, right = small ? 104 : 172, foot = 28, left = 8, pw = W - right, ph = H - foot, X = h => left + h / LONG * (pw - left), rank = order(head), n = Math.floor(head);
    let hi = 0, lo = 0; for (const c of cars) for (let i = 0; i <= Math.min(n + 1, c.worth.length - 1); i++) { const v = c.worth[i] - START; if (v > hi) hi = v; if (v < lo) lo = v; } if (hi - lo < 300) { hi += 150; lo -= 150; }
    const pad = (hi - lo) * .07; hi += pad; lo -= pad; band = going && band ? { hi: band.hi + (hi - band.hi) * .14, lo: band.lo + (lo - band.lo) * .14 } : { hi, lo };
    const Y = v => (band.hi - v) / (band.hi - band.lo) * ph; g.font = '600 13px Archivo, system-ui, sans-serif'; g.textBaseline = 'middle';
    // One stripe per trading day
    for (let d = 0; d < 5; d++) { const a = d ? d * 24 : 0, b = Math.min(LONG, (d + 1) * 24); if (d % 2) { g.globalAlpha = .16; g.fillStyle = C.line; g.fillRect(X(a), 0, X(b) - X(a), ph); } g.globalAlpha = 1; g.fillStyle = C.soft; g.textAlign = 'center'; g.fillText((small ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])[d], (X(a) + X(b)) / 2, H - foot / 2 + 1); }
    const marks = [], raw = (band.hi - band.lo) / 4, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * p10).find(v => v >= raw);
    for (let v = Math.ceil(band.lo / step) * step; v < band.hi; v += step) { const y = Y(v), zero = Math.abs(v) < step / 9; if (y < 16 || y > ph - 4) continue; g.globalAlpha = zero ? .8 : .3; g.fillStyle = zero ? C.soft : C.line; g.fillRect(left, y - .5, pw - left, 1); g.globalAlpha = 1; marks.push([money(START + v), y - 10]); }
    const top = rank.slice(0, 3).filter(c => at(c, head) > START + .5), path = c => { g.beginPath(); g.moveTo(X(0), Y(0)); for (let i = 1; i <= n; i++) g.lineTo(X(i), Y(c.worth[i] - START)); g.lineTo(X(head), Y(at(c, head) - START)); g.stroke(); };
    g.lineJoin = 'round'; g.strokeStyle = C.soft; g.lineWidth = 1.4; g.globalAlpha = held ? .2 : .36; for (const c of rank) if (!top.includes(c) && c.id !== held) path(c);
    const names = []; for (const [i, c] of [...top.entries()].reverse()) { if (c.id === held) continue; g.globalAlpha = held ? .5 : 1; g.strokeStyle = C.medal[i]; g.lineWidth = i ? 2.2 : 3.4; path(c); names.push([c, C.medal[i], g.globalAlpha]); }
    const mine = cars.find(c => c.id === held); if (mine) { g.globalAlpha = 1; g.strokeStyle = C.fg; g.lineWidth = 3.6; path(mine); names.push([mine, C.fg, 1]); }
    // Names ride at the front of each line, moved apart when they would touch
    const taken = []; for (const [c, col, a] of names.reverse()) { const v = at(c, head) - START, y0 = Y(v), x = X(head); g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(x, y0, 5, 0, 7); g.fill(); let y = Math.min(ph - 10, Math.max(10, y0)); for (let s = 0; s < 12 && taken.some(t => Math.abs(t - y) < 19); s++) y = y0 + (s % 2 ? 1 : -1) * 19 * Math.ceil((s + 1) / 2); taken.push(y); g.textAlign = 'left'; let name = c.name; const room = W - x - 14; while (name.length > 3 && g.measureText(name).width > room) name = name.slice(0, -2).trimEnd() + '…'; g.fillText(name, x + 11, y); }
    g.globalAlpha = 1; g.textAlign = 'left'; g.lineWidth = 5; g.strokeStyle = C.panel; g.fillStyle = C.soft; for (const [t, y] of marks) { g.strokeText(t, left + 4, y); g.fillText(t, left + 4, y); }
    $('bt-when').textContent = (head >= long() ? live ? 'Now, ' : 'Final, ' : '') + clock(head); seek.value = head; seek.setAttribute('aria-valuetext', clock(head));
    cv.setAttribute('aria-label', `Race chart. ${rank.slice(0, 3).map((c, i) => `${i + 1}: ${c.name}, ${diff(at(c, head) - START)}`).join('. ')}`);
  }
  let was = 0; function tick(t) { if (!going) return; const dt = Math.min(60, t - was); was = t; head = Math.min(long(), head + dt / 1000 * LONG / 14); draw(); rows(); if (head >= long()) { going = false; play.textContent = 'Play it again'; } else requestAnimationFrame(tick); }
  const pause = () => { going = false; play.textContent = 'Play the week'; };
  play.onclick = () => { if (!cars.length) return; if (going) { pause(); return; } if (head >= long()) { head = 0; band = null; } going = true; play.textContent = 'Pause'; was = performance.now(); requestAnimationFrame(tick); };
  seek.oninput = () => { if (!cars.length) return; pause(); head = Math.min(long(), +seek.value); draw(); rows(); };

  // What one bot did, and a way to use it
  function detail() {
    const c = cars.find(x => x.id === held), el = $('bt-pick'); el.hidden = !c; if (!c) return; const won = c.trades.filter(t => !t.live && t.r > 0).length, shut = c.trades.filter(t => !t.live).length;
    el.innerHTML = `<div class="bt-ph"><div><h3>${esc(c.name)}</h3><p>${c.trades.length ? `${shut} finished, ${won} won${c.trades.length > shut ? `, ${c.trades.length - shut} ${live ? 'still open' : 'open at the end'}` : ''}.` : 'It has not found a trade this week.'}</p></div>${c.priv ? `<a class="lb-btn" href="community.html#share=${esc(c.id)}">Share it</a>` : `<button class="lb-btn go" data-bt-see="${esc(c.id)}">See this bot</button>`}<button class="lb-btn" data-bt-x>Close</button></div>
      <div class="bt-mk">${COURSE.map(k => { const t = c.trades.filter(x => x.k === k), v = t.reduce((a, x) => a + x.r * RISK, 0); return `<div style="--m1:${(window.money(k) || ['#4fc3ff'])[0]}">${coins(k)}<b>${esc(nm(k))}</b><span class="${tone(v)}">${t.length ? diff(v) : 'No trades'}</span><small>${t.length ? `${t.length} trade${t.length === 1 ? '' : 's'}` : ''}</small></div>`; }).join('')}</div>`;
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.car) { held = held === b.dataset.car ? '' : b.dataset.car; draw(); rows(); detail(); }
    else if (b.dataset.btSee) open(b.dataset.btSee);
    else if (b.dataset.btX != null) { held = ''; draw(); rows(); detail(); }
    else if (b.id === 'bt-all') { all = !all; rows(); }
    else if (b.id === 'bt-enter') enter();
  });

  const left = s => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${Math.max(1, m)}m`; };
  function countdown() { const t = Date.now() / 1000, next = weekStart(from + 8 * 86400), over = t >= from + LONG * HOUR; $('bt-clock').innerHTML = over ? `<span>Next race starts in</span><b>${left(next - t)}</b>` : `<span>This race ends in</span><b>${left(from + LONG * HOUR - t)}</b>`; }

  async function load(fresh) {
    const me = ++job, t = Date.now() / 1000; from = weekStart(t); end = Math.min(t, from + LONG * HOUR); live = end < from + LONG * HOUR; countdown(); last = Date.now();
    const who = await entries(); const racers = who.map((r, n) => ({ ...r, n, bot: r.spec ? makeBot({ id: r.id, spec: r.spec }) : BOTS.find(b => b.id === r.id) })).filter(r => r.bot);
    const need = COURSE.flatMap(k => racers.some(r => r.bot.max && r.bot.max < HOUR) ? [[k, '1H'], [k, '15M']] : [[k, '1H']]), got = {};
    await pool(need, 5, async ([k, tf]) => { got[k + tf] = await series(k, tf, tf === '15M' && !fresh); }); if (me !== job) return;
    prices = { ...prices, ...got };
    const mid = racers.filter(r => r.site || r.priv || r.updated < from), made = []; for (const r of mid) { const x = race(r.bot, prices, from, end); if (x) made.push({ ...r, ...x }); await new Promise(f => setTimeout(f)); if (me !== job) return; }
    if (!made.length) { $('bt-list').innerHTML = '<li class="bt-wait"><p class="lb-load">This week’s prices did not load. It tries again in a minute.</p></li>'; return; }
    const done = !cars.length || head >= long(), had = new Map(cars.map(c => [c.id, c.el])), list = $('bt-list'); if (!cars.length) list.innerHTML = '';
    cars = made; for (const c of cars) { c.el = had.get(c.id) || Object.assign(document.createElement('li'), { innerHTML: `<button data-car="${esc(c.id)}"><span class="bt-n"></span><span class="lb-draw">${setupSvg(c.bot.draw)}</span><span class="bt-who"><b>${esc(c.name)}</b><small></small></span><strong></strong></button>` }); had.delete(c.id); if (!c.el.isConnected) list.append(c.el); } had.forEach(el => el.remove());
    seek.max = long(); if (done && !going) head = long();
    draw(); rows(); detail(); if (!fresh) past(racers.filter(r => !r.priv), me);
  }
  // The same race run again over earlier weeks
  async function past(racers, me) {
    const out = []; let s = from; for (let w = 0; w < 4; w++) { s = weekStart(s - 3 * 86400); let best = null; for (const r of racers) { if (!r.site && !(r.updated < s)) continue; const x = race(r.bot, prices, s, s + LONG * HOUR); if (x && x.trades.length && (!best || x.end > best.end)) best = { ...r, ...x }; await new Promise(f => setTimeout(f)); if (me !== job) return; } if (best) out.push([s, best]); }
    $('bt-past').innerHTML = out.map(([t, c]) => `<li><span class="lb-draw">${setupSvg(c.bot.draw)}</span><div><b>${esc(c.name)}</b><small>Week of ${new Date((t + 86400) * 1000).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' })}</small></div><strong class="${tone(c.end - START)}">${diff(c.end - START)}</strong></li>`).join('') || '<li><small>The first winner shows up here on Friday.</small></li>';
  }
  new ResizeObserver(draw).observe(cv); new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  setInterval(() => { if (document.hidden || !from) return; countdown(); if ((live || !cars.length || Date.now() / 1000 > weekStart(from + 8 * 86400)) && !going && Date.now() - last > 55e3) load(cars.length > 0 && weekStart(Date.now() / 1000) === from); }, 20000);
  return { load: () => load(false), show: id => { held = id; draw(); rows(); detail(); } };
}

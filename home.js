// Fills the home page with live numbers. /api/board works the lean out with the
// scanner's own maths (engine.js), so home and the scanner never disagree.
import { STOCKS, scoreStock } from './stocks.js';
import { candles, sparkline, equity, fmt, pct, dirClass, esc } from './viz.js';
import { startScene, startHero } from './home-scene.js';

const $ = id => document.getElementById(id);
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };

// sym: price feed, key: chart page, short: wall label, name: in a sentence
const MARKETS = [
  ['EURUSD=X', 'EURUSD', 'EUR/USD', 'Euro / US dollar', 5],
  ['GBPUSD=X', 'GBPUSD', 'GBP/USD', 'Pound / US dollar', 5],
  ['AUDUSD=X', 'AUDUSD', 'AUD/USD', 'Australian / US dollar', 5],
  ['NZDUSD=X', 'NZDUSD', 'NZD/USD', 'New Zealand / US dollar', 5],
  ['USDJPY=X', 'USDJPY', 'USD/JPY', 'US dollar / yen', 3],
  ['USDCHF=X', 'USDCHF', 'USD/CHF', 'US dollar / Swiss franc', 5],
  ['USDCAD=X', 'USDCAD', 'USD/CAD', 'US / Canadian dollar', 5],
  ['EURGBP=X', 'EURGBP', 'EUR/GBP', 'Euro / pound', 5],
  ['EURJPY=X', 'EURJPY', 'EUR/JPY', 'Euro / yen', 3],
  ['GBPJPY=X', 'GBPJPY', 'GBP/JPY', 'Pound / yen', 3],
  ['GC=F', 'XAUUSD', 'Gold', 'Gold futures', 2],
  ['BTC-USD', 'BTCUSD', 'Bitcoin', 'Bitcoin', 0],
  ['^GSPC', 'SPX500', 'S&P 500', 'S&P 500', 2],
  ['^NDX', 'NAS100', 'Nasdaq', 'Nasdaq 100', 2],
].map(([sym, key, short, name, dec]) => ({ sym, key, short, name, dec }));
const LABEL = { '1W': 'Week', '1D': 'Day', '4H': '4h', '1H': '1h', '15M': '15m', '5M': '5m', '1M': '1m' };

const found = {}, quotes = {};
let picked = null, chosen = false, teaser = false;

const STALE = 6 * 60e3, byKey = Object.fromEntries(MARKETS.map(m => [m.key, m]));
const take = r => { const m = byKey[r?.k]; if (!m) return; found[m.key] = { ...r, m }; paint(m); };
// Visitors get Bitcoin in full and only the names of the rest. The server decides that, not this page.
function tease() { teaser = true; document.body.classList.add('tease'); $('u-join').hidden = false; $('fl-cols').append(...[...$('fl-cols').children].sort((a, b) => (b.dataset.k === 'BTCUSD') - (a.dataset.k === 'BTCUSD'))); }
const one = m => get('/api/board?k=' + m.key).then(take);

const side = r => r.verdict === 'NEUTRAL' ? '' : r.lean > 0 ? 'up' : 'down';
const words = r => !side(r) ? 'No clear direction' : (r.verdict.includes('STRONG') ? 'Strongly ' : 'Leaning ') + side(r);

function buildWall() {
  $('fl-cols').innerHTML = MARKETS.map(m => `<button class="fl-m" data-k="${m.key}" aria-pressed="false" aria-label="${esc(m.name)}, checking" style="--m1:${money(m.key)[0]}">${coins(m.key)}<b>${esc(m.short)}</b><span><i></i></span><small>…</small></button>`).join('');
  $('fl-cols').onclick = e => {
    const b = e.target.closest('.fl-m');
    if (b && found[b.dataset.k]?.locked) { tfPay.join('chart'); return; }
    if (!b || !found[b.dataset.k]) return;
    chosen = true; show(b.dataset.k);
    const box = $('fl-stage').parentElement;
    if (box.getBoundingClientRect().bottom < 200) box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
}

function paint(m) {
  const b = document.querySelector(`.fl-m[data-k="${m.key}"]`), r = found[m.key], q = quotes[m.sym], small = b.querySelector('small');
  if (r?.locked) { b.classList.add('lock'); small.textContent = 'Locked'; small.className = ''; b.setAttribute('aria-label', m.name + ', members only'); return; }
  small.textContent = q ? pct(q.changePct) : '–';
  small.className = q ? dirClass(q.changePct) : '';
  if (!r) return;
  b.style.setProperty('--a', (50 + Math.min(0, r.lean) * 50).toFixed(1));
  b.style.setProperty('--b', (50 + Math.max(0, r.lean) * 50).toFixed(1));
  b.classList.remove('up', 'down');
  if (side(r)) b.classList.add(side(r));
  b.setAttribute('aria-label', `${m.name}: ${words(r).toLowerCase()}${q ? ', ' + pct(q.changePct) + ' today' : ''}`);
}

function show(key) {
  picked = key;
  document.querySelectorAll('.fl-m').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === key));
  const r = found[key], m = r.m, q = quotes[m.sym], s = side(r);
  wear($('u-deck'), m.key);
  $('fl-stage').innerHTML = `<div class="u-pick"><b>${coins(m.key)}${esc(m.name)}${q ? ` ${fmt(q.price, m.dec)}` : ''}</b><strong class="${s ? 'tf-' + s : ''}">${words(r)}</strong></div>
    ${candles(r.hour, { ...(innerWidth < 769 ? { w: 420, h: 270, bars: 36 } : { w: 760, h: 470, bars: 64 }), dec: m.dec, label: `${m.name} ${r.hourly ? 'hourly' : 'daily'} chart` })}
    <div class="u-tfs">${r.results.map(x => { const v = x.rating?.score ?? 0, d = v > 0 ? 'up' : v < 0 ? 'down' : ''; return `<div class="${d}">${LABEL[x.tf]}<small>${d ? d[0].toUpperCase() + d.slice(1) : x.rating ? 'Flat' : '–'}</small></div>`; }).join('')}</div>`;
  $('u-open').href = './#chart=' + m.key;
}

function summary() {
  const all = Object.values(found).filter(r => !r.locked);
  if (teaser && all.length) { $('fl-sum').textContent = 'Bitcoin is open to everyone. Members see all 14 markets.'; show('BTCUSD'); return; }
  if (!all.length) { $('fl-sum').textContent = 'Live prices did not load. Refresh to try again.'; $('fl-stage').innerHTML = '<p class="u-load">No live prices right now. Refresh to try again.</p>'; return; }
  const up = all.filter(r => side(r) === 'up').length, down = all.filter(r => side(r) === 'down').length, calm = all.length - up - down;
  const top = all.reduce((a, b) => Math.abs(b.lean) > Math.abs(a.lean) ? b : a);
  const parts = [[down, 'down'], [up, 'up']].sort((a, b) => b[0] - a[0]).map(([n, w]) => `${n} lean${n === 1 ? 's' : ''} ${w}`);
  $('fl-sum').textContent = `Of ${all.length} markets, ${parts.join(', ')}${calm ? ` and ${calm} can’t decide` : ''}. ` + (side(top) ? `${top.m.name} has the clearest direction: ${side(top)}.` : 'Nothing has a clear direction.');
  show(chosen && found[picked] ? picked : top.m.key);
}

async function prices() {
  try {
    const first = !Object.keys(quotes).length;
    Object.assign(quotes, (await get('/api/quotes?symbols=' + encodeURIComponent(MARKETS.map(m => m.sym).join(',')))).quotes);
    MARKETS.forEach(paint);
    if (first && picked) show(picked); // the chart can arrive before its price
    rangeLabels();
    $('u-tick').innerHTML = ['BTCUSD', 'XAUUSD', 'SPX500', 'NAS100', 'EURUSD', 'USDJPY'].map(k => { const m = MARKETS.find(x => x.key === k), q = quotes[m.sym]; return q ? `<a href="./#chart=${k}" style="--m1:${money(k)[0]}"><span>${coins(k)}${esc(m.name)}</span><b>${fmt(q.price, m.dec)}</b><em class="${dirClass(q.changePct)}">${pct(q.changePct)}</em></a>` : ''; }).join('');
  } catch { /* the lean still shows without today's change */ }
}

// One request brings every market. Only the ones that have aged are asked for again.
async function wall() {
  const { rows, teaser: part } = await get('/api/board').catch(() => ({ rows: [] }));
  if (part && !teaser) tease();
  rows.forEach(take);
  // A market the server has not worked out yet is still locked for visitors
  if (teaser) MARKETS.forEach(m => { if (m.key !== 'BTCUSD' && !found[m.key]) take({ k: m.key, locked: true, day: [] }); });
  if (rows.length) { summary(); ranges(); ride(); }
  const old = MARKETS.filter(m => !found[m.key]?.locked && !(Date.now() - found[m.key]?.at < STALE)), was = Object.keys(found).length;
  await Promise.all(Array.from({ length: 4 }, async () => { for (let m; (m = old.shift());) await one(m).catch(() => {}); }));
  if (!rows.length || Object.keys(found).length > was) ranges();
  summary(); ride();
}

async function stocks() {
  try {
    const { series } = await get('/api/closes?symbols=' + ['SPY', ...STOCKS.map(s => s[0])].join(','));
    const spy = series.SPY, spy3m = (spy.c.at(-1) / spy.c.at(-64) - 1) * 100;
    const rows = STOCKS.filter(s => series[s[0]] && spy.t - series[s[0]].t < 5 * 86400).map(s => scoreStock(s, series[s[0]], spy3m)).sort((a, b) => b.n - a.n || b.m3 - a.m3).slice(0, 5);
    $('h-stocks').innerHTML = rows.map(r => `<a class="u-row st" href="picks.html"><div><b>${esc(r.name.replace(/,? (Inc\.?|Holdings|Co\.|Corp\.?|Corporation|Ltd\.?)$/, ''))}</b><small>${r.t}, ${r.n}/7 checks</small></div>${sparkline(r.c.slice(-64), { label: r.t + ', last three months' })}<em class="${dirClass(r.m3)}">${(r.m3 >= 0 ? '+' : '−') + Math.abs(r.m3).toFixed(1)}%</em></a>`).join('') + '<p class="u-next"><small>Change over the last three months.</small></p>';
  } catch (e) { if (/ 402$/.test(e.message)) return; $('h-stocks').innerHTML = '<p class="tf-err">Stock prices did not load. Refresh to try again.</p>'; }
}

const MONEY = { USD: 'the US dollar', EUR: 'the euro', GBP: 'the pound', JPY: 'the yen', CHF: 'the Swiss franc', CAD: 'the Canadian dollar', AUD: 'the Australian dollar', NZD: 'the New Zealand dollar', CNY: 'the Chinese yuan' };
let nextAt = 0;
function countdown() {
  const el = $('fl-count'); if (!el) return;
  const min = Math.max(0, Math.ceil((nextAt - Date.now()) / 60000)), d = Math.floor(min / 1440), h = Math.floor(min / 60) % 24, u = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  el.textContent = !min ? 'Out now' : 'In ' + (d ? `${u(d, 'day')} ${u(h, 'hour')}` : h ? `${u(h, 'hour')} ${min % 60} min` : u(min, 'minute'));
}
async function calendar() {
  try {
    const { events } = await get('/api/calendar').catch(() => get('data/calendar.json'));
    const next = events.map(e => ({ ...e, t: Date.parse(e.date) })).filter(e => e.t > Date.now() && e.impact !== 'Holiday');
    const rank = { High: 0, Medium: 1 }, by = e => rank[e.impact] ?? 2;
    const [big, ...rest] = next.sort((a, b) => by(a) - by(b) || a.t - b.t).slice(0, 5);
    if (!big) { $('h-cal').innerHTML = `<p class="u-load">Nothing big is left on this week’s calendar.</p>`; return; }
    const when = t => new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    const moves = e => MONEY[e.country] ? 'Can move ' + MONEY[e.country] : esc(e.country);
    nextAt = big.t;
    $('h-cal').innerHTML = `<div class="u-count u-num" id="fl-count"></div><p class="u-next"><b>${esc(big.title)}</b>, ${when(big.t)} your time. ${moves(big)}.</p>
      ${rest.sort((a, b) => a.t - b.t).map(e => `<a class="u-row" href="news.html"><div><b>${esc(e.title)}</b><small>${moves(e)}</small></div><em>${when(e.t)}</em></a>`).join('')}`;
    countdown();
  } catch (e) { if (/ 402$/.test(e.message)) return; $('h-cal').innerHTML = `<p class="u-load">The calendar did not load. Refresh to try again.</p>`; }
}

async function test() {
  try {
    const b = await get('data/backtest.json'), o = b.overall, win = Math.round(o.win * 100), lost = o.avgR < 0;
    $('h-test-head').textContent = lost ? `It won ${win}% of the time and still lost money` : `It won ${win}% of the time and made money`;
    $('h-verdict').textContent = `We replayed the score’s trade plan on ${o.n.toLocaleString()} past setups. ` + (lost ? `The losses were bigger than the wins, so it ended ${Math.abs(Math.round(b.curve.at(-1)))}R down (1R is what one trade risks). Use the scanner to see where a market is leaning, not as a signal to copy.` : 'Past results do not promise future ones.');
    $('h-curve').innerHTML = equity(b.curve, innerWidth < 769 ? { w: 420, h: 240 } : { w: 700, h: 220 });
  } catch { $('h-verdict').textContent = 'The test results did not load.'; }
}

document.querySelectorAll('[data-draw]').forEach(e => { e.innerHTML = window.setupSvg(e.dataset.draw); });

// The mountains, far to near: six months of daily closes for three markets
const RANGES = ['NAS100', 'XAUUSD', 'BTCUSD'].map(k => MARKETS.find(m => m.key === k));
const plain = { EURUSD: 'Euro', GBPUSD: 'Pound' };
$('s-mks').innerHTML = [...RANGES].reverse().map(m => `<div class="s-mk" data-k="${m.key}" style="--m1:${money(m.key)[0]}"><h2>${esc(plain[m.key] || m.short)}</h2><p></p></div>`).join('');
const fly = startScene($('s-track')), hero = startHero($('s-open'));
function rangeLabels() {
  for (const m of RANGES) {
    const q = quotes[m.sym], el = document.querySelector(`.s-mk[data-k="${m.key}"] p`);
    if (q) el.innerHTML = `<b>${fmt(q.price, m.dec)}</b><em class="${dirClass(q.changePct)}">${pct(q.changePct)} today</em>`;
  }
  const q = quotes['^NDX'];
  if (q) $('s-fin').textContent = `This is the Nasdaq over the last six months, now at ${fmt(q.price, 2)}.`;
}
let flying = false;
function ranges() {
  if (flying) return;
  const rows = RANGES.map(m => { const c = found[m.key]?.day || [], lo = Math.min(...c), hi = Math.max(...c); return c.length > 20 ? { v: c.map(v => (v - lo) / (hi - lo || 1)), lo, hi, fmt: v => fmt(v, m.dec) } : null; });
  // The flight names each range, so it only runs when all three are real
  if (rows.every(Boolean)) { flying = true; fly(rows); $('s-track').classList.remove('flat'); }
  else if (Object.keys(found).length > 10 || !Object.keys(found).length) { $('s-track').classList.add('flat'); fly(rows.filter(Boolean)); }
}
// The trade he is riding, on the real candles. The marker moves with him, so a level fills in here as he drops through it on the hill
// Returns the function that moves the marker to a candle
function tradeCard(el, t, m, when) {
  const name = esc(plain[m.key] || m.short), note = 'The robot is a cartoon: most bots lost money in our tests.';
  if (!t) { el.innerHTML = `<p>The hill is ${name}’s real price drop, ${when}. ${note}</p>`; return () => {}; }
  const last = t.tps.length, rows = [{ v: t.stop, name: 'SL' }, { ...t.entry, name: 'Entry' }, ...t.tps.map((q, k) => ({ ...q, name: `TP ${k + 1}`, tp: true }))];
  el.innerHTML = `<div class="c-say"><b>${name}, hourly</b><span>${when}</span><strong></strong></div><canvas role="img" aria-label="${name} fell from ${fmt(t.entry.v, m.dec)} to ${fmt(t.tps.at(-1).v, m.dec)}, ${when}. A short from the top reached ${last} take-profit level${last > 1 ? 's' : ''} before its stop at ${fmt(t.stop, m.dec)}."></canvas><p>Example short, marked on real prices afterward. ${note}</p>`;
  const cv = el.querySelector('canvas'), x = cv.getContext('2d'), say = el.querySelector('strong'), { o, h, l, c: cl } = t.cut, hi = Math.max(...h, t.stop), lo = Math.min(...l), UP = '#20c98a', DN = '#ff5470'; let w = 0, hh = 0, back = null, front = null, spots = [];
  const paint = (g, bright) => { const Y = v => 5 + (hi - v) / (hi - lo) * (hh - 10), side = g.side, step = (w - side) / t.n; g.x.globalAlpha = bright ? 1 : .34; for (let i = 0; i < t.n; i++) { const px = (i + .5) * step, a = Y(o[i]), b = Y(cl[i]); g.x.fillStyle = cl[i] >= o[i] ? UP : DN; g.x.fillRect(px - .5, Y(h[i]), 1, Y(l[i]) - Y(h[i])); g.x.fillRect(px - step * .33, Math.min(a, b), step * .66, Math.max(1, Math.abs(a - b))); } };
  const size = () => {
    const k = Math.min(3, devicePixelRatio || 1); w = cv.clientWidth; hh = cv.clientHeight; if (!w) return; cv.width = w * k; cv.height = hh * k; x.setTransform(k, 0, 0, k, 0, 0); x.font = '600 12px Archivo, system-ui, sans-serif'; const side = Math.ceil(Math.max(...rows.map(r => x.measureText(`${r.name}  ${fmt(r.v, m.dec)}`).width))) + 32;
    [back, front] = [0, 1].map(b => { const q = document.createElement('canvas'); q.width = cv.width; q.height = cv.height; const g = { x: q.getContext('2d'), side }; g.x.setTransform(k, 0, 0, k, 0, 0); paint(g, b); q.side = side; return q; });
    const Y = v => 5 + (hi - v) / (hi - lo) * (hh - 10); let y = 7; spots = rows.map(r => ({ ...r, y: Y(r.v), at: y = Math.max(y, Y(r.v)) + 0 })); for (let i = 1; i < spots.length; i++) spots[i].at = Math.max(spots[i].at, spots[i - 1].at + 14); for (let i = spots.length - 1, end = hh - 7; i >= 0; i--, end -= 14) spots[i].at = Math.min(spots[i].at, end);
  };
  let told = null; const draw = at => {
    if (!w) return; const side = back.side, step = (w - side) / t.n, X = i => (i + .5) * step, f = Math.min(t.n - 1, Math.max(0, at - .5)), px = X(f), j = Math.floor(f), Y = v => 5 + (hi - v) / (hi - lo) * (hh - 10), py = Y(cl[j] + ((cl[j + 1] ?? cl[j]) - cl[j]) * (f - j)), e = t.entry.i, end = X(t.tps.at(-1).i), open = f >= e; x.clearRect(0, 0, w, hh);
    x.fillStyle = 'rgba(255,84,112,.13)'; x.fillRect(X(e), spots[0].y, end - X(e), spots[1].y - spots[0].y); x.fillStyle = 'rgba(32,201,138,.13)'; x.fillRect(X(e), spots[1].y, end - X(e), spots.at(-1).y - spots[1].y); if (open) { x.fillStyle = 'rgba(32,201,138,.2)'; x.fillRect(X(e), spots[1].y, Math.min(px, end) - X(e), spots.at(-1).y - spots[1].y); }
    x.drawImage(back, 0, 0, w, hh); x.save(); x.beginPath(); x.rect(0, 0, px, hh); x.clip(); x.drawImage(front, 0, 0, w, hh); x.restore();
    let now = open ? 'Short open' : 'Waiting for entry', won = false; x.textBaseline = 'middle'; x.font = '600 12px Archivo, system-ui, sans-serif';
    for (const r of spots) {
      const hit = r.tp && f >= r.i; if (hit) { now = `${r.name} hit`; won = true; } x.strokeStyle = hit ? '#2bffa6' : r.name === 'SL' ? 'rgba(255,120,140,.8)' : 'rgba(230,246,255,.7)'; x.lineWidth = hit ? 2 : 1; x.setLineDash(hit || r.name === 'Entry' ? [] : [4, 3]); x.beginPath(); x.moveTo(X(e), r.y); x.lineTo(w - side + 2, r.y); x.lineTo(w - side + 9, r.at); x.stroke(); x.setLineDash([]);
      x.fillStyle = hit ? '#fff' : '#c5d9e8'; x.fillText(`${r.name}  ${fmt(r.v, m.dec)}`, w - side + 14, r.at + .5); if (hit) { x.strokeStyle = '#2bffa6'; x.lineWidth = 2; x.beginPath(); x.moveTo(w - 13, r.at); x.lineTo(w - 9, r.at + 4); x.lineTo(w - 2, r.at - 4); x.stroke(); }
    }
    x.fillStyle = '#fff'; x.strokeStyle = '#06182c'; x.lineWidth = 2; x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); x.stroke();
    if (now !== told) { told = now; say.textContent = now; say.classList.toggle('won', won); }
  };
  let at = 0; new ResizeObserver(() => { size(); draw(at); }).observe(cv); size(); draw(at); return q => draw(at = q);
}
// The chase: a robot snowboarding down the cleanest real drop on the board, and the first thing on the page.
// A still (chase.webp) is there at once and a clip of it (chase.mp4, started in index.html) plays within moments. The live one is built meanwhile and takes over.
const here = !!$('s-open').clientWidth, lite = navigator.connection?.saveData, fetchChase = () => Promise.all([import('./chase.js'), fetch('crew.bin?v=3').then(r => { if (!r.ok) throw Error('crew ' + r.status); return r.arrayBuffer(); })]);
if (lite) $('s-cap').hidden = true;
let parts = here && !lite ? fetchChase() : null, riding = false, waiting = null; parts?.catch(() => {});
async function ride() {
  const rows = Object.values(found).filter(r => r.hourly !== false && r.hour?.o).map(r => ({ k: r.m.key, hour: r.hour }));
  if (riding || !rows.length || lite) return;
  // On another page of the site: wait until they come home
  if (!$('s-open').clientWidth) { waiting ||= new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); waiting = null; ride(); } }); waiting.observe($('s-open')); return; }
  riding = true; const box = document.querySelector('.s-chase'); let tell = null;
  try {
    const [{ startChase, steepest, trade, dress }, clothes] = await (parts ||= fetchChase());
    const drop = steepest(rows); if (!drop) { riding = false; return; }
    const day = t => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), m = byKey[drop.k], hour = rows.find(r => r.k === drop.k).hour;
    tell = tradeCard($('s-cap'), trade(hour, drop), m, `${day(drop.from)} to ${day(drop.to)}`);
    dress(clothes); const c = await startChase(box); await c.course(hour, drop); c.each = tell; if (matchMedia('(prefers-reduced-motion:reduce)').matches) tell(Infinity); hero(c); requestAnimationFrame(() => { box.classList.add('on'); setTimeout(() => { const v = box.querySelector('video'); if (v) { v.pause(); URL.revokeObjectURL(v.src); v.remove(); } }, 600); });
  } catch (e) { console.warn('chase', e.message); tell?.(Infinity); box.querySelector('canvas')?.remove(); }
}
buildWall(); prices(); wall(); stocks(); calendar(); test();
const live = () => !document.hidden && $('page-home').classList.contains('active');
setInterval(() => { if (live()) prices(); countdown(); }, 60000);
setInterval(() => { if (live()) wall(); }, 300000);

// Fills the home page with live numbers. The lean uses the scanner's own maths
// (engine.js), so home and the scanner never disagree about the rules.
import { TFS, aggregate, rateTF, compositeOf, verdictOf } from './engine.js';
import { STOCKS, scoreStock } from './stocks.js';
import { candles, sparkline, equity, fmt, pct, dirClass, esc } from './viz.js';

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
const LABEL = { '1W': 'Week', '1D': 'Day', '4H': '4 hour', '1H': '1 hour', '15M': '15 min', '5M': '5 min', '1M': '1 min' };

const found = {}, quotes = {};
let picked = null, chosen = false;

async function check(m) {
  const raw = {};
  await Promise.all([...new Set(TFS.map(t => t.id))].map(async id => {
    try { raw[id] = await get(`/api/candles?symbol=${encodeURIComponent(m.sym)}&interval=${id}`); } catch { /* one missing timeframe is fine */ }
  }));
  const results = TFS.map(t => ({ tf: t.disp, weight: t.weight, rating: raw[t.id] ? rateTF(t.agg > 1 ? aggregate(raw[t.id], t.agg) : raw[t.id]) : null }));
  const comp = compositeOf(results), hour = raw['60m'] || raw['1d'];
  if (!comp || !hour) return null;
  return { m, results, lean: comp.composite, verdict: verdictOf(comp.composite), hour, hourly: !!raw['60m'] };
}

const side = r => r.verdict === 'NEUTRAL' ? '' : r.lean > 0 ? 'up' : 'down';
const words = r => !side(r) ? 'No clear direction' : (r.verdict.includes('STRONG') ? 'Strongly ' : 'Leaning ') + side(r);

function buildWall() {
  $('fl-cols').innerHTML = MARKETS.map(m => `<button class="fl-m" data-k="${m.key}" aria-pressed="false" aria-label="${esc(m.name)}, checking"><span class="fl-t"><u></u><i></i></span><b>${esc(m.short)}</b><small>…</small></button>`).join('');
  $('fl-cols').onclick = e => {
    const b = e.target.closest('.fl-m');
    if (!b || !found[b.dataset.k]) return;
    chosen = true; show(b.dataset.k);
    const box = $('fl-stage'), top = box.getBoundingClientRect().top;
    if (top > innerHeight * .55 || top < 0) box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: innerWidth < 769 ? 'start' : 'end' });
  };
}

function paint(m) {
  const b = document.querySelector(`.fl-m[data-k="${m.key}"]`), r = found[m.key], q = quotes[m.sym], small = b.querySelector('small');
  small.textContent = q ? pct(q.changePct) : '–';
  small.className = q ? dirClass(q.changePct) : '';
  if (!r) return;
  const at = v => 50 + v * 48, s = r.results.filter(x => x.rating).map(x => x.rating.score);
  for (const [k, v] of [['--a', Math.min(0, r.lean)], ['--b', Math.max(0, r.lean)], ['--lo', Math.min(...s)], ['--hi', Math.max(...s)]]) b.style.setProperty(k, at(v).toFixed(1));
  b.classList.remove('up', 'down');
  if (side(r)) b.classList.add(side(r));
  b.setAttribute('aria-label', `${m.name}: ${words(r).toLowerCase()}${q ? ', ' + pct(q.changePct) + ' today' : ''}`);
}

function show(key) {
  picked = key;
  document.querySelectorAll('.fl-m').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === key));
  const r = found[key], m = r.m, q = quotes[m.sym], s = side(r), seen = r.results.filter(x => x.rating);
  const agree = seen.filter(x => Math.sign(x.rating.score) === Math.sign(r.lean)).length;
  const phone = innerWidth < 769;
  $('fl-stage').innerHTML = `<div class="fl-in"><div>${candles(r.hour, { ...(phone ? { w: 420, h: 280, bars: 36 } : { w: 860, h: 400, bars: 72 }), dec: m.dec, label: `${m.name} ${r.hourly ? 'hourly' : 'daily'} chart` })}
      <p class="fl-cap">Each candle is one ${r.hourly ? 'hour' : 'day'}.${q ? ` Price now ${fmt(q.price, m.dec)}.` : ''}</p></div>
    <div><h2>${esc(m.name)}</h2><p class="fl-lean ${s ? 'tf-' + s : ''}">${words(r)}</p>
      <p class="fl-why">${s ? `${agree} of its ${seen.length} timeframes point ${s}.` : 'Its timeframes disagree, so there is nothing clear to follow.'}</p>
      <div class="fl-tf">${r.results.map(x => { const v = x.rating?.score ?? 0, d = v > 0 ? 'up' : v < 0 ? 'down' : ''; return `<div class="${d}">${LABEL[x.tf]}<span><i style="width:${(Math.abs(v) * 50).toFixed(1)}%"></i></span><em>${d ? d[0].toUpperCase() + d.slice(1) : x.rating ? 'Flat' : '–'}</em></div>`; }).join('')}</div>
      <a class="tf-btn" href="./#chart=${m.key}">Open the ${esc(m.short)} chart</a></div></div>`;
  $('fl-stage').removeAttribute('aria-busy');
}

function summary() {
  const all = Object.values(found);
  if (!all.length) { $('fl-sum').textContent = 'Live prices did not load. Refresh to try again.'; $('fl-stage').innerHTML = '<div class="fl-in"><p class="fl-wait">No live prices right now. Refresh to try again.</p></div>'; return; }
  const up = all.filter(r => side(r) === 'up').length, down = all.filter(r => side(r) === 'down').length, calm = all.length - up - down;
  const top = all.reduce((a, b) => Math.abs(b.lean) > Math.abs(a.lean) ? b : a);
  const parts = [[down, 'down'], [up, 'up']].sort((a, b) => b[0] - a[0]).map(([n, w]) => `${n} lean${n === 1 ? 's' : ''} ${w}`);
  $('fl-sum').textContent = `Of ${all.length} markets, ${parts.join(', ')}${calm ? ` and ${calm} can’t decide` : ''}. ` + (side(top) ? `${top.m.name} has the clearest direction: ${side(top)}.` : 'Nothing has a clear direction.');
  show(chosen && found[picked] ? picked : top.m.key);
}

async function prices() {
  try {
    Object.assign(quotes, (await get('/api/quotes?symbols=' + encodeURIComponent(MARKETS.map(m => m.sym).join(',')))).quotes);
    MARKETS.forEach(paint);
  } catch { /* the lean still shows without today's change */ }
}

async function wall() {
  const queue = [...MARKETS];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let m; (m = queue.shift());) {
      const r = await check(m).catch(() => null);
      if (r) { found[m.key] = r; paint(m); }
    }
  }));
  summary();
}

async function stocks() {
  try {
    const { series } = await get('/api/closes?symbols=' + ['SPY', ...STOCKS.map(s => s[0])].join(','));
    const spy = series.SPY, spy3m = (spy.c.at(-1) / spy.c.at(-64) - 1) * 100;
    const [top, ...rest] = STOCKS.filter(s => series[s[0]] && spy.t - series[s[0]].t < 5 * 86400).map(s => scoreStock(s, series[s[0]], spy3m)).sort((a, b) => b.n - a.n || b.m3 - a.m3).slice(0, 5);
    const line = (r, o) => sparkline(r.c.slice(-64), { label: r.t + ', last three months', ...o });
    $('h-stocks').innerHTML = `<div class="fl-st"><a class="fl-lead" href="picks.html"><div><b>${esc(top.name)}</b><em class="${dirClass(top.m3)}">${pct(top.m3)}</em></div><p>${top.t}, last three months. Passes ${top.n} of our 7 trend checks.</p>${line(top, { w: 600, h: 240, area: true })}</a>
      <div>${rest.map(r => `<a class="h-row" href="picks.html"><div><b>${esc(r.name)}</b><span>${r.t}, ${r.n} of 7 checks</span></div>${line(r)}<em class="${dirClass(r.m3)}">${pct(r.m3)}</em></a>`).join('')}<a class="h-more" href="picks.html">See every stock</a></div></div>`;
  } catch { $('h-stocks').innerHTML = '<p class="tf-err">Stock prices did not load. Refresh to try again.</p>'; }
}

const MONEY = { USD: 'the US dollar', EUR: 'the euro', GBP: 'the pound', JPY: 'the yen', CHF: 'the Swiss franc', CAD: 'the Canadian dollar', AUD: 'the Australian dollar', NZD: 'the New Zealand dollar', CNY: 'the Chinese yuan' };
let nextAt = 0;
function countdown() {
  const el = $('fl-count'); if (!el) return;
  const min = Math.max(0, Math.ceil((nextAt - Date.now()) / 60000)), d = Math.floor(min / 1440), h = Math.floor(min / 60) % 24, u = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  el.textContent = !min ? 'Out now' : 'In ' + (d ? `${u(d, 'day')} ${u(h, 'hour')}` : h ? `${u(h, 'hour')} ${min % 60} min` : u(min, 'minute'));
}
async function calendar() {
  const more = '<a class="h-more" href="news.html">See the news and full calendar</a>';
  try {
    const { events } = await get('/api/calendar').catch(() => get('data/calendar.json'));
    const next = events.map(e => ({ ...e, t: Date.parse(e.date) })).filter(e => e.t > Date.now() && e.impact !== 'Holiday');
    const rank = { High: 0, Medium: 1 }, by = e => rank[e.impact] ?? 2;
    const [big, ...rest] = next.sort((a, b) => by(a) - by(b) || a.t - b.t).slice(0, 5);
    if (!big) { $('h-cal').innerHTML = `<h2 class="fl-h2">Nothing big is left on this week’s calendar</h2>${more}`; return; }
    const when = t => new Date(t).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
    const moves = e => MONEY[e.country] ? 'Can move ' + MONEY[e.country] : esc(e.country);
    nextAt = big.t;
    $('h-cal').innerHTML = `<div class="fl-big"><div><p>The next news that could move prices</p><h2 class="fl-h2">${esc(big.title)}</h2></div><div><div class="fl-count" id="fl-count"></div><p>${when(big.t)} your time. ${moves(big)}.</p></div></div>
      <div class="fl-evs">${rest.sort((a, b) => a.t - b.t).map(e => `<div><span>${when(e.t)}</span><b>${esc(e.title)}</b><span>${moves(e)}</span></div>`).join('')}</div>${more}`;
    countdown();
  } catch { $('h-cal').innerHTML = `<h2 class="fl-h2">The calendar did not load</h2>${more}`; }
}

async function test() {
  try {
    const b = await get('data/backtest.json'), o = b.overall, win = Math.round(o.win * 100), lost = o.avgR < 0;
    $('h-test-head').textContent = lost ? `It won ${win}% of the time and still lost money` : `It won ${win}% of the time and made money`;
    $('h-verdict').textContent = `We replayed the scanner’s trade plan on ${o.n.toLocaleString()} past setups. ` + (lost ? `The losses were bigger than the wins, so it ended ${Math.abs(Math.round(b.curve.at(-1)))}R down (1R is what one trade risks). Use the scanner to see where a market is leaning, not as a signal to copy.` : 'Past results do not promise future ones.');
    $('h-curve').innerHTML = equity(b.curve, innerWidth < 769 ? { w: 420, h: 240 } : { w: 1232, h: 330 });
  } catch { $('h-verdict').textContent = 'The test results did not load.'; }
}

document.querySelectorAll('[data-draw]').forEach(e => { e.innerHTML = window.setupSvg(e.dataset.draw); });
buildWall(); prices(); wall(); stocks(); calendar(); test();
const live = () => !document.hidden && $('page-home').classList.contains('active');
setInterval(() => { if (live()) prices(); countdown(); }, 60000);
setInterval(() => { if (live()) wall(); }, 300000);

// Fills the home page with live numbers. The setup uses the scanner's own maths
// (engine.js), so home and the scanner never disagree about the rules.
import { TFS, aggregate, rateTF, compositeOf, verdictOf, buildPlan } from './engine.js';
import { STOCKS, scoreStock } from './stocks.js';
import { candles, sparkline, equity, fmt, pct, dirClass, esc } from './viz.js';

const $ = id => document.getElementById(id);
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };

const BIG = [
  { sym: 'EURUSD=X', key: 'EURUSD', name: 'Euro / US dollar', dec: 5 },
  { sym: 'GC=F', key: 'XAUUSD', name: 'Gold futures', dec: 2 },
  { sym: 'BTC-USD', key: 'BTCUSD', name: 'Bitcoin', dec: 0 },
  { sym: '^GSPC', key: 'SPX500', name: 'S&P 500', dec: 2 },
  { sym: '^NDX', key: 'NAS100', name: 'Nasdaq 100', dec: 2 },
];
const STRIP = [...BIG, { sym: 'USDJPY=X', key: 'USDJPY', name: 'Dollar / yen', dec: 3 }];
const LABEL = { '1W': 'Week', '1D': 'Day', '4H': '4h', '1H': '1h', '15M': '15m', '5M': '5m', '1M': '1m' };

async function check(m) {
  const raw = {};
  await Promise.all([...new Set(TFS.map(t => t.id))].map(async id => {
    try { raw[id] = await get(`/api/candles?symbol=${encodeURIComponent(m.sym)}&interval=${id}`); } catch { /* one missing timeframe is fine */ }
  }));
  const results = TFS.map(t => ({ tf: t.disp, weight: t.weight, rating: raw[t.id] ? rateTF(t.agg > 1 ? aggregate(raw[t.id], t.agg) : raw[t.id]) : null }));
  const comp = compositeOf(results), hour = raw['60m'] || raw['1d'];
  if (!comp || !hour) return null;
  return { m, results, composite: comp.composite, verdict: verdictOf(comp.composite), hour, hourly: !!raw['60m'], plan: buildPlan(hour, comp.composite) };
}

async function setup() {
  const box = $('h-setup');
  try {
    const all = (await Promise.all(BIG.map(m => check(m).catch(() => null)))).filter(Boolean);
    if (!all.length) throw new Error('no markets');
    const top = all.sort((a, b) => Math.abs(b.composite) - Math.abs(a.composite))[0];
    const calm = top.verdict === 'NEUTRAL', up = top.composite > 0;
    const agree = top.results.filter(r => r.rating && Math.sign(r.rating.score) === Math.sign(top.composite)).length;
    const seen = top.results.filter(r => r.rating).length;
    const lean = calm ? 'No clear direction' : (top.verdict.includes('STRONG') ? 'Strongly ' : 'Leaning ') + (up ? 'up' : 'down');
    box.innerHTML = `<div class="h-set-top"><b>${esc(top.m.name)}</b><span class="${calm ? '' : up ? 'tf-up' : 'tf-down'}">${lean}</span></div>
      <p class="h-set-why">${calm ? `None of the ${all.length} big markets we checked is leaning hard right now.` : `The clearest of ${all.length} big markets right now. ${agree} of its ${seen} timeframes point ${up ? 'up' : 'down'}.`}</p>
      ${candles(top.hour, { ...(innerWidth < 600 ? { w: 420, h: 290, bars: 34 } : { w: 700, h: 320, bars: 56 }), plan: calm ? null : top.plan, dec: top.m.dec, label: `${top.m.name} ${top.hourly ? 'hourly' : 'daily'} chart` })}
      <div class="h-tfs">${top.results.map(r => { const s = r.rating ? Math.sign(r.rating.score) : 0; return `<div class="${s > 0 ? 'up' : s < 0 ? 'down' : ''}">${LABEL[r.tf]}<small>${s > 0 ? 'Up' : s < 0 ? 'Down' : 'Flat'}</small></div>`; }).join('')}</div>`;
  } catch {
    box.innerHTML = '<div class="h-wait">Live prices did not load. Open the scanner to try again.</div>';
  }
  box.removeAttribute('aria-busy');
}

async function strip() {
  try {
    const syms = STRIP.map(m => m.sym).join(',');
    const [{ quotes }, { series }] = await Promise.all([get('/api/quotes?symbols=' + encodeURIComponent(syms)), get('/api/closes?symbols=' + encodeURIComponent(syms)).catch(() => ({ series: {} }))]);
    $('h-strip').innerHTML = STRIP.map(m => {
      const q = quotes[m.sym]; if (!q) return '';
      const c = series[m.sym]?.c.slice(-30);
      return `<a href="./#chart=${m.key}"><b>${esc(m.name)}<span class="${dirClass(q.changePct)}">${pct(q.changePct)}</span></b><strong>${fmt(q.price, m.dec)}</strong>${c ? sparkline(c, { label: 'Last 30 days' }) : ''}</a>`;
    }).join('');
  } catch { if (!$('h-strip').children.length) $('h-strip').innerHTML = '<a href="scan.html"><b>Live prices did not load</b></a>'; }
}

async function stocks() {
  try {
    const tickers = ['SPY', ...STOCKS.map(s => s[0])];
    const { series } = await get('/api/closes?symbols=' + tickers.join(','));
    const spy = series.SPY, spy3m = (spy.c.at(-1) / spy.c.at(-64) - 1) * 100;
    const rows = STOCKS.filter(s => series[s[0]] && spy.t - series[s[0]].t < 5 * 86400).map(s => scoreStock(s, series[s[0]], spy3m)).sort((a, b) => b.n - a.n || b.m3 - a.m3).slice(0, 5);
    $('h-stocks').innerHTML = rows.map(r => `<a class="h-row" href="picks.html"><div><b>${r.t}</b><span>${esc(r.name)}, ${r.n} of 7 checks</span></div>${sparkline(r.c.slice(-64), { label: r.t + ', last three months' })}<em class="${dirClass(r.m3)}">${pct(r.m3)}</em></a>`).join('') + '<p class="tf-note" style="margin-top:10px">Change is over the last three months.</p>';
  } catch { $('h-stocks').innerHTML = '<p class="tf-err">Stock prices did not load. Refresh to try again.</p>'; }
}

async function calendar() {
  try {
    const { events } = await get('/api/calendar').catch(() => get('data/calendar.json'));
    const next = events.map(e => ({ ...e, t: Date.parse(e.date) })).filter(e => e.t > Date.now() && e.impact !== 'Holiday');
    // The five that matter most, shown in time order
    const rank = { High: 0, Medium: 1 }, by = e => rank[e.impact] ?? 2;
    const show = next.sort((a, b) => by(a) - by(b) || a.t - b.t).slice(0, 5).sort((a, b) => a.t - b.t);
    const when = t => new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    $('h-cal').innerHTML = show.length
      ? show.map(e => `<a class="h-row ev" href="news.html"><div><b>${esc(e.title)}</b><span>${esc(e.country)}${e.forecast ? ', forecast ' + esc(e.forecast) : ''}${e.previous ? ', last time ' + esc(e.previous) : ''}</span></div><em>${when(e.t)}</em></a>`).join('') + '<p class="tf-note" style="margin-top:10px">Times are in your time zone.</p>'
      : '<p class="tf-err">Nothing big is left on this week’s calendar.</p>';
  } catch { $('h-cal').innerHTML = '<p class="tf-err">The calendar did not load. Refresh to try again.</p>'; }
}

async function test() {
  try {
    const b = await get('data/backtest.json'), o = b.overall;
    $('h-verdict').textContent = `Over ${o.n.toLocaleString()} past trades the scanner’s plan won ${Math.round(o.win * 100)}% of the time and still ${o.avgR < 0 ? 'lost' : 'made'} money overall, because ${o.avgR < 0 ? 'its losses were bigger than its wins. Use it to see where a market is leaning, not as a signal to copy.' : 'its wins outweighed its losses.'}`;
    $('h-curve').innerHTML = equity(b.curve);
  } catch { $('h-verdict').textContent = 'The test results did not load.'; }
}

strip(); setup(); stocks(); calendar(); test();
setInterval(() => { if (!document.hidden && $('page-home').classList.contains('active')) strip(); }, 60000);

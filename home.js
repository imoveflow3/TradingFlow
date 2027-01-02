// Runs the home page: live prices, the snowboard chase and the sections under it (desk.js).
// /api/board works the market lean out with the scanner's own maths (engine.js), and its hourly
// candles are the hill the robot rides.
import { fmt, pct, dirClass, esc } from './viz.js';
import { startHero } from './home-scene.js';
import { startDesk } from './desk.js';

const $ = id => document.getElementById(id);
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };

const KEYS = ['EURUSD', 'GBPUSD', 'AUDUSD', 'NZDUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'EURGBP', 'EURJPY', 'GBPJPY', 'XAUUSD', 'BTCUSD', 'SPX500', 'NAS100'];
// The price strip: feed, chart page, name, decimals
const TICK = [['BTC-USD', 'BTCUSD', 'Bitcoin', 0], ['HL:GOLD', 'XAUUSD', 'Gold', 2], ['^GSPC', 'SPX500', 'S&P 500', 2], ['^NDX', 'NAS100', 'Nasdaq 100', 2], ['EURUSD=X', 'EURUSD', 'Euro / US dollar', 5], ['USDJPY=X', 'USDJPY', 'US dollar / yen', 3]];

const found = {}, STALE = 6 * 60e3;
let teaser = false;
const take = r => { if (KEYS.includes(r?.k)) found[r.k] = r; };
// Visitors who have not joined, once the paywall is on. The server decides that, not this page.
function tease() { teaser = true; document.body.classList.add('tease'); $('u-join').hidden = false; $('e-act').hidden = true; }

async function prices() {
  try {
    const { quotes } = await get('/api/quotes?symbols=' + encodeURIComponent(TICK.map(m => m[0]).join(',')));
    $('u-tick').innerHTML = TICK.map(([sym, k, name, dec]) => { const q = quotes[sym]; return q ? `<a href="./#chart=${k}" style="--m1:${money(k)[0]}"><span>${coins(k)}${esc(name)}</span><b>${fmt(q.price, dec)}</b><em class="${dirClass(q.changePct)}">${pct(q.changePct)}</em></a>` : ''; }).join('');
  } catch { /* the strip keeps what it had */ }
}

// One request brings every market. Only the ones that have aged are asked for again, which also
// keeps the scores on the chart page fresh.
async function wall() {
  const { rows, teaser: part } = await get('/api/board').catch(() => ({ rows: [] }));
  if (part && !teaser) tease();
  rows.forEach(take); if (rows.length) ride();
  const old = KEYS.filter(k => !(teaser && k !== 'BTCUSD') && !found[k]?.locked && !(Date.now() - found[k]?.at < STALE));
  await Promise.all(Array.from({ length: 4 }, async () => { for (let k; (k = old.shift());) await get('/api/board?k=' + k).then(take).catch(() => {}); }));
  ride();
}

const hero = startHero($('s-open'));
// The chase: a robot snowboarding down the cleanest real drop on the board, and the first thing on the page.
// A still (chase.webp) is there at once and a clip of it (chase.mp4, started in index.html) plays within moments. The live one is built meanwhile and takes over.
const here = !!$('s-open').clientWidth, lite = navigator.connection?.saveData, fetchChase = () => Promise.all([import('./chase.js'), fetch('crew.bin?v=3').then(r => { if (!r.ok) throw Error('crew ' + r.status); return r.arrayBuffer(); })]);
let parts = here && !lite ? fetchChase() : null, riding = false, waiting = null; parts?.catch(() => {});
async function ride() {
  const rows = Object.values(found).filter(r => r.hourly !== false && r.hour?.o).map(r => ({ k: r.k, hour: r.hour }));
  if (riding || !rows.length || lite) return;
  // On another page of the site: wait until they come home
  if (!$('s-open').clientWidth) { waiting ||= new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); waiting = null; ride(); } }); waiting.observe($('s-open')); return; }
  riding = true; const box = document.querySelector('.s-chase');
  try {
    const [{ startChase, steepest, dress }, clothes] = await (parts ||= fetchChase());
    const drop = steepest(rows, innerWidth <= 768); if (!drop) { riding = false; return; }
    const hour = rows.find(r => r.k === drop.k).hour;
    dress(clothes); const c = await startChase(box); await c.course(hour, drop); hero(c); requestAnimationFrame(() => { box.classList.add('on'); setTimeout(() => { const v = box.querySelector('video'); if (v) { v.pause(); URL.revokeObjectURL(v.src); v.remove(); } }, 600); });
  } catch (e) { console.warn('chase', e.message); box.querySelector('canvas')?.remove(); }
}
// The last button does whatever the first one does: sign up, join, or open the chart
const main = $('hero-main-btn'), end = $('e-main'), match = () => { end.textContent = main.textContent; };
end.onclick = () => main.click(); match(); new MutationObserver(match).observe(main, { childList: true, characterData: true, subtree: true });

prices(); wall(); startDesk();
const live = () => !document.hidden && $('page-home').classList.contains('active');
setInterval(() => { if (live()) prices(); }, 60000);
setInterval(() => { if (live()) wall(); }, 300000);

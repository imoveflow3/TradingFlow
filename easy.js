// Make a bot in four taps: pick a market, tap the picture that looks right, pick how
// careful it is, then see its real past trades on the chart above and start it.
// "Make it mine" on the Community page opens the same thing with somebody's bot in it.
import { clean, describe, makeBot, RULES } from './rules.js';
import { START, MARKETS, GRADE, TF, dec, nm, pool, series, money } from './botkit.js';
import { esc, fmt } from './viz.js';

// [id, picture, what it does, what it waits for, name for short, rules]
const WHEN = [
  ['breakout', 'breakout', 'It breaks out', 'Price pushes past its highest point of the last 20 candles.', 'Breakout', { rules: [{ t: 'breakout', look: 20 }], target: 0, trail: true }],
  ['trend', 'trend', 'It rides a trend', 'Price is climbing, dips to its average, then closes back above it.', 'Trend', { rules: [{ t: 'pullback', len: 20 }, { t: 'above', len: 200 }], target: 2 }],
  ['bounce', 'range', 'It bounces off a floor', 'Price falls to a low it held before, then turns up.', 'Bounce', { rules: [{ t: 'floor', look: 50 }], stopBy: 'swing', stop: 5, target: 2 }],
  ['retest', 'retest', 'It breaks, then comes back', 'Price breaks an old high, comes back to it and holds.', 'Retest', { rules: [{ t: 'retest' }], stopBy: 'swing', stop: 10, target: 3 }],
  ['dip', 'fib', 'It gives back half', 'Price climbs, then gives back about half of the move.', 'Dip', { rules: [{ t: 'fib' }], stopBy: 'swing', stop: 10, target: 3 }],
  ['open', 'opening', 'The morning move', 'Price leaves its first 30 minutes of New York trading.', 'Morning', { rules: [{ t: 'opening', mins: 30 }], target: 2 }],
];
const POPULAR = ['XAUUSD', 'BTCUSD', 'NAS100', 'SPX500', 'EURUSD', 'GBPUSD', 'USDJPY', 'GBPJPY'];
const PACE = [['15M', 'Fast'], ['1H', 'Medium'], ['1D', 'Slow']];
const SIDE = [['both', 'Up and down'], ['buy', 'Only up'], ['sell', 'Only down']];
const RISK = { safe: .5, normal: 1, risky: 2 }, CARE = [['safe', 'Safe'], ['normal', 'Normal'], ['risky', 'Risky']];
/** Safe takes profit early on small money. Risky lets winners run on bigger money. */
const careful = (s, c) => c === 'safe' ? { ...s, target: Math.min(s.target || 1.5, 1.5), trail: false } : c === 'risky' ? s.target ? { ...s, target: Math.min(20, Math.max(4, s.target * 2)) } : s : s;

const fresh = () => ({ step: 1, when: '', own: null, care: '', side: 'both', name: '', typed: false, id: '', link: {} });
const load = () => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem('tf_easy')) }; } catch { return fresh(); } };
let E = load(), turn = 0, moved = false;
const keep = () => { try { localStorage.setItem('tf_easy', JSON.stringify(E)); } catch { /* private window */ } };
export const begin = () => { E = fresh(); keep(); };
/** Opens a bot made here before, with the same answers picked. */
export const reopen = rec => { E = { ...fresh(), ...rec.easy, step: 4, id: rec.id, name: rec.spec.name, typed: true, link: { from: rec.from, shared: rec.shared, base: rec.base } }; keep(); };
/** Starts from somebody's bot. base = { id, name, by } keeps the credit with them. */
export const remix = ({ spec, base }) => { E = { ...fresh(), step: 4, when: 'own', own: clean(spec), care: 'normal', side: clean(spec).side, name: `My ${spec.name}`.slice(0, 40), typed: true, link: { base } }; keep(); };

const basic = () => E.when === 'own' ? E.own : WHEN.find(w => w[0] === E.when)?.[5];
const spec = (care = E.care || 'normal', side = E.side) => clean({ ...careful(clean(basic()), care), side, name: E.name });
const record = (care = E.care || 'normal', side = E.side) => ({ ...E.link, id: E.id || 'easy', spec: spec(care, side), risk: RISK[care], easy: { when: E.when, own: E.own, care: E.care || 'normal', side: E.side } });
const suggest = k => `${nm(k)} ${WHEN.find(w => w[0] === E.when)?.[4] || 'bot'}`.slice(0, 40);

// One winning trade at each setting: red is what it can lose, green is what it aims for
function carePic(c) {
  const s = spec(c), t = s.target || 4, u = 19, y = 100, top = y - Math.min(4.4, t) * u, n = 9, C = [];
  for (let i = 0; i < n; i++) { const f = i / (n - 1), a = y - f * (y - top), b = y - Math.min(1, f + .17 - (i % 3 === 1 ? .24 : 0)) * (y - top); C.push(`<path class="su-${b <= a ? 'up' : 'dn'}" d="M${64 + i * 14} ${Math.min(a, b) - 4}V${Math.max(a, b) + 4}"/><rect class="su-${b <= a ? 'up' : 'dn'}" x="${60 + i * 14}" y="${Math.min(a, b)}" width="8" height="${Math.max(3, Math.abs(a - b))}"/>`); }
  return `<svg class="su" viewBox="0 0 200 122" aria-hidden="true"><rect class="su-win" x="54" y="${top}" width="128" height="${y - top}"/><rect class="su-lose" x="54" y="${y}" width="128" height="${u}"/>${[0, 1, 2].map(i => `<path class="su-dn" d="M${16 + i * 14} ${74 + i * 7}V${92 + i * 7}"/><rect class="su-dn" x="${12 + i * 14}" y="${78 + i * 7}" width="8" height="10"/>`).join('')}${C.join('')}</svg>`;
}
const careText = c => { const s = spec(c); return `Risks ${money(START * RISK[c] / 100)} of every ${money(START)}. ${s.target ? `Aims for ${s.target} times that.` : 'Stays in while price keeps going its way.'}`; };

/** ctx: market() {k, tf}, go(k, tf), fits(bot, tf), trial(bot) stats and draws, quiet(bot, tf) only stats, hide(), save(rec), practice(id), rules(rec) */
export function mount(el, ctx) {
  const { k, tf } = ctx.market(), me = ++turn, again = () => mount(el, ctx), on = () => me === turn && el.isConnected;
  if (E.step > 1 && !basic()) E.step = Math.min(E.step, 2);
  const to = n => { E.step = n; moved = true; keep(); again(); }, w = WHEN.find(x => x[0] === E.when), bot = () => makeBot(record());
  const chips = [['Market', E.step > 1 ? nm(k) : ''], ['Gets in', E.when === 'own' ? 'Own rule' : w?.[4] || ''], ['How careful', CARE.find(c => c[0] === E.care)?.[1] || ''], ['Your bot', '']];
  const reach = basic() ? E.care ? 4 : 3 : E.step > 1 ? 2 : 1;
  const tile = (attr, pic, title, text, sel) => `<button class="ez-tile" ${attr} aria-pressed="${!!sel}"><span class="ez-pic">${pic}</span><b>${title}</b><small>${text}</small></button>`;
  const pills = (name, label, list, now, off = () => false) => `<div class="ez-pills" role="group" aria-label="${label}"><span>${label}</span><div>${list.map(([v, t]) => `<button data-${name}="${v}" aria-pressed="${v === now}"${off(v) ? ' disabled' : ''}>${t}<small>${off(v) ? 'Too slow for it' : '…'}</small></button>`).join('')}</div></div>`;
  const ask = {
    1: () => `<h3 tabindex="-1">What should it trade?</h3><div class="ez-tiles mk">${POPULAR.map(x => `<button class="ez-tile" data-k="${x}" aria-pressed="${x === k && E.step > 1}" style="--m1:${(window.money(x) || ['#4fc3ff'])[0]}"><span class="ez-mk">${coins(x)}<b>${esc(nm(x))}</b></span><span class="ez-spark" data-spark="${x}"></span></button>`).join('')}</div>
      <label class="ez-more">Or pick another one<select id="ez-k"><option value="">All markets</option>${Object.entries(MARKETS).map(([g, list]) => `<optgroup label="${g}">${list.map(x => `<option value="${x}">${esc(nm(x))}</option>`).join('')}</optgroup>`).join('')}</select></label>`,
    2: () => `<h3 tabindex="-1">When should it get in?</h3><p class="lb-sub">Tap the picture that looks right. Its past trades on ${esc(nm(k))} show on the chart above.</p><div class="ez-tiles">${E.own ? tile('data-when="own"', setupCandles(RULES[E.own.rules[0]?.t]?.draw), 'Keep its own rule', esc(describe({ ...E.own, side: 'buy', exit: [] })), E.when === 'own') : ''}${WHEN.map(([id, d, n, t]) => tile(`data-when="${id}"`, setupCandles(d), n, t, id === E.when)).join('')}</div>`,
    3: () => `<h3 tabindex="-1">How careful should it be?</h3><p class="lb-sub">Red is what one trade can lose. Green is what it aims for.</p><div class="ez-tiles care">${CARE.map(([c, n]) => tile(`data-care="${c}"`, carePic(c), n, careText(c), c === E.care)).join('')}</div>`,
    4: () => `<div class="ez-last"><div class="ez-out" id="ez-out" aria-live="polite"><p class="lb-load"><i></i>Testing it on past prices</p></div>
      <div class="ez-set"><h3>Change anything</h3><p class="lb-sub">Each button shows what ${money(START)} would have become. The more you try, the more likely the best one just got lucky.</p>${pills('care', 'How careful', CARE, E.care)}${pills('tf', 'Speed: 15 minute, 1 hour or daily candles', PACE, tf, v => !ctx.fits(bot(), v))}${pills('side', 'Trades when price goes', SIDE, E.side)}</div>
      <form class="ez-name" id="ez-form"><h3 tabindex="-1"><label for="ez-n">Name it</label></h3>${E.link.base?.name ? `<p class="lb-sub">Your version of ${esc(E.link.base.name)} by ${esc(E.link.base.by)}. They keep the credit if you share it.</p>` : ''}<input id="ez-n" maxlength="40" autocomplete="off" value="${esc(E.name)}"><button class="tf-btn">Start it with pretend money</button><div class="lb-acts"><button type="button" class="lb-btn" id="ez-save">Save for later</button><button type="button" class="lb-btn" id="ez-rules">Change its rules</button></div></form></div>`,
  };
  if (!E.typed) E.name = suggest(k);
  el.innerHTML = `<section class="ez"><div class="ez-top"><ol class="ez-steps">${chips.map(([l, v], i) => `<li><button data-step="${i + 1}"${i + 1 > reach ? ' disabled' : ''}${i + 1 === E.step ? ' aria-current="step"' : ''}><small>${l}</small><b>${v ? esc(v) : i === 3 ? 'See it' : 'Pick one'}</b></button></li>`).join('')}</ol><div class="ez-side">${E.step > 1 ? '<button class="lb-link" id="ez-new">Start over</button>' : ''}<button class="lb-link" id="ez-adv">Advanced: describe it or show a picture</button></div></div>${ask[E.step]()}</section>`;
  const $ = q => el.querySelector(q), each = (q, f) => el.querySelectorAll(q).forEach(b => { b.onclick = () => f(b.dataset, b); });
  if (moved) { moved = false; $('.ez h3')?.focus({ preventScroll: true }); }

  const pick = x => { E.step = Math.max(2, reach); moved = true; keep(); const t = PACE.some(p => p[0] === tf) && (!basic() || ctx.fits(bot(), tf)) ? tf : basic() && !ctx.fits(bot(), '1H') ? '15M' : '1H'; if (x !== k || t !== tf) ctx.go(x, t); else again(); };
  each('[data-k]', d => pick(d.k)); if ($('#ez-k')) $('#ez-k').onchange = e => e.target.value && pick(e.target.value);
  each('[data-step]', d => to(+d.step));
  each('[data-when]', d => { E.when = d.when; E.step = E.care ? 4 : 3; moved = true; keep(); if (!ctx.fits(bot(), tf)) ctx.go(k, '15M'); else again(); });
  each('[data-care]', d => { E.care = d.care; if (E.step === 3) to(4); else { keep(); again(); } });
  each('[data-side]', d => { E.side = d.side; keep(); again(); });
  each('[data-tf]', d => { if (d.tf !== tf) ctx.go(k, d.tf); });
  $('#ez-adv').onclick = () => ctx.rules(basic() ? { ...record(), id: E.id } : null);
  if ($('#ez-new')) $('#ez-new').onclick = () => { begin(); moved = true; ctx.hide(); again(); };
  if (E.step === 1) {
    ctx.hide();
    pool(POPULAR, 3, async x => { const d = await series(x, '1D'), c = d.c.slice(-60), hi = Math.max(...c), lo = Math.min(...c), box = on() && el.querySelector(`[data-spark="${x}"]`); if (!box) return;
      box.innerHTML = `<svg viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="${c.map((v, i) => `${(i / (c.length - 1) * 120).toFixed(1)},${(37 - (v - lo) / (hi - lo || 1) * 34).toFixed(1)}`).join(' ')}"/></svg><small>${fmt(c.at(-1), dec(x))}</small>`; });
    return;
  }
  if (!basic()) { ctx.hide(); return; }
  const b = bot();
  ctx.trial(b).then(s => {
    if (!on() || !s || E.step !== 4) return; const [title, why, tone] = GRADE[s.grade];
    $('#ez-out').innerHTML = s.n ? `<h3>What it would have done</h3><p class="ez-big"><span>${money(START)} became</span><strong class="${s.bal >= START ? 'tf-up' : 'tf-down'}">${money(s.bal)}</strong></p><p class="ez-facts">${s.n.toLocaleString('en-US')} trade${s.n === 1 ? '' : 's'} on ${esc(nm(k))} since ${new Date(s.from * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}. It won ${Math.round(s.win * 100)}% of them, and the worst drop was ${s.dd.toFixed(0)}%.</p><div class="lb-verdict ${tone}"><b>${title}</b><p>${why(s)}</p></div>`
      : `<h3>It found no trades</h3><p class="ez-facts">This never happened on ${esc(nm(k))} in the prices we have. Try another speed, or a different picture.</p>`;
  }).catch(() => { if (on() && E.step === 4) $('#ez-out').innerHTML = `<p class="lb-load">Past prices for ${esc(nm(k))} did not load. Try again in a minute.</p>`; });
  if (E.step !== 4) return;
  const grow = [...CARE.map(([c]) => ['care', c, makeBot(record(c)), tf]), ...SIDE.map(([s]) => ['side', s, makeBot(record(undefined, s)), tf]), ...PACE.filter(p => ctx.fits(b, p[0])).map(([t]) => ['tf', t, b, t])];
  pool(grow, 2, async ([name, v, x, t]) => {
    let s = null; try { s = await ctx.quiet(x, t); } catch { /* shown as a dash */ }
    const at = on() && el.querySelector(`.ez-pills [data-${name}="${v}"] small`); if (!at) return;
    at.textContent = !s ? 'No prices' : !s.n ? 'No trades' : money(s.bal) + (name === 'tf' ? ` since ${new Date(s.from * 1000).toLocaleDateString('en-US', Date.now() / 1000 - s.from > 4e7 ? { year: 'numeric' } : { month: 'short' })}` : '');
  });
  const name = $('#ez-n'); name.oninput = () => { E.name = name.value; E.typed = true; keep(); };
  name.onblur = () => { if (!name.value.trim()) { E.typed = false; E.name = name.value = suggest(k); keep(); } };
  const store = () => { if (!E.name.trim()) E.name = suggest(k); E.id = E.id || 'my-' + Date.now().toString(36); keep(); return ctx.save(record()) ? E.id : ''; };
  $('#ez-form').onsubmit = e => { e.preventDefault(); const id = store(); if (id && ctx.practice(id)) begin(); };
  $('#ez-save').onclick = () => { if (store()) { begin(); ctx.saved(); } };
  $('#ez-rules').onclick = () => ctx.rules({ ...record(), id: E.id });
}

// The Community page: find bots people shared, see how they did, share your own.
// The list and the counts come from functions/api/community.js. Results are never
// stored or typed in: this file runs each bot on real past prices as you look at it.
import { start, soon } from './sync.js';
import { botById, defaults, run, stats } from './bots.js';
import { STYLES, describeExit, houseSpec, makeBot } from './rules.js';
import { START, LIST, nm, TF, cost0, series, money, signed, year, GRADE, curveSvg } from './botkit.js';
import { mountBattle } from './battle.js';
import { nameProblem, tidyName } from './names.js';
import { esc } from './viz.js';

const $ = id => document.getElementById(id), body = $('cm-body'), dlg = $('cm-dlg'), draw = window.setupSvg;
firebase.initializeApp({ apiKey: 'AIzaSyCtbtIlVVR0gX-KORkdiR6xo4ea4ucVbw0', authDomain: 'tradingflow.pages.dev', projectId: 'tradingflow-ad756', appId: '1:198560326062:web:2fc6fa027140fc7451683f' });
const auth = firebase.auth(); start(auth); let user = null, owner = false, me;

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); if (k === 'tf_my_bots' || k === 'tf_nick') soon(); return true; } catch { return false; } };
const mine = () => load('tf_my_bots', []);
let toastT; const toast = t => { const el = $('cm-toast'); (dlg.open ? dlg : document.body).append(el); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 4200); };
const plural = (n, a, b) => `${n.toLocaleString('en-US')} ${n === 1 ? a : b}`;

// ─── TALKING TO THE SERVER ───────────────────────────────────
async function api(q, send) {
  const h = {}; if (user) h.Authorization = 'Bearer ' + await user.getIdToken();
  try {
    const r = await fetch('/api/community' + (send ? '' : q), send ? { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(send) } : { headers: h });
    const j = await r.json(); if (j.me !== undefined) me = j.me; return r.ok ? j : { error: j.error || 'down' };
  } catch { return { error: 'down' }; }
}
const SAY = { off: 'Sharing is not switched on yet. You can still use TradingFlow’s own bots.', nouser: 'Nobody here goes by that username.', down: 'The bot list did not load. Check your connection and try again.', signin: 'Sign up or log in first. It is free.', bad: 'That did not work. Refresh the page and try again.' };
const say = e => SAY[e] || e;
// Only if the server cannot answer: TradingFlow's bots, with no counts shown
const HOUSE = [['trend', 'trend', 'XAUUSD'], ['retest', 'breakout', 'SPX500'], ['breakout', 'breakout', 'XAUUSD'], ['bounce', 'dip', 'SPX500'], ['bands', 'dip', 'EURUSD'], ['momentum', 'momentum', 'NAS100'], ['open', 'breakout', 'NAS100', '15M'], ['score', 'trend', 'BTCUSD']]
  .map(([id, style, k, tf = '1D']) => ({ id, nick: 'TradingFlow', name: botById(id).name, about: '', spec: null, style, k, tf, uses: null, likes: null, site: 1 }));

// ─── TESTING A BOT ───────────────────────────────────────────
const botOf = r => r.spec ? makeBot({ id: r.id, spec: r.spec }) : botById(r.id);
const ruleOf = r => { const b = botOf(r); return b.rule(defaults(b, r.k, r.tf).p); };
const done = new Map();
async function result(r, k = r.k, tf = r.tf) {
  const key = [r.id, r.updated, k, tf].join(); if (done.has(key)) return done.get(key);
  const b = botOf(r), d = await series(k, tf, true); await new Promise(f => setTimeout(f));
  const s = stats(run(d, b, defaults(b, k, tf), { cost: cost0(k) }).trades, d, { start: START, risk: 1 }); s.from = d.t[0]; s.to = d.t.at(-1); done.set(key, s); return s;
}
const queue = []; let busy = 0;
function next() { while (busy < 3 && queue.length) { const f = queue.shift(); busy++; f().finally(() => { busy--; next(); }); } }
const seen = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; seen.unobserve(e.target); const el = e.target; queue.push(async () => {
  if (!el.isConnected) return; const r = rows.get(el.dataset.res);
  try { const s = await result(r); el.innerHTML = s.n ? `<b class="${s.bal >= START ? 'tf-up' : 'tf-down'}">${money(START)} to ${money(s.bal)}</b><small>${plural(s.n, 'trade', 'trades')} since ${new Date(s.from * 1000).getFullYear()}. ${GRADE[s.grade][0]}.</small>` : '<small>It found no trades on this market.</small>'; }
  catch { el.innerHTML = '<small>Past prices did not load for this one.</small>'; }
}); next(); }), { rootMargin: '200px' });

// ─── CARDS ───────────────────────────────────────────────────
const rows = new Map(), HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0112 7.300 4.300 4.300 0 0119.500 10c0 5.400-7.500 10-7.500 10z"/></svg>';
// Everyone has one username nobody else can take, so a bot is its name and who made it
const at = (nick, site) => site ? 'TradingFlow' : '@' + nick, person = (nick, site) => `<button class="cm-who" data-by="${esc(site ? 'tradingflow' : nick)}">${esc(at(nick, site))}</button>`;
const madeFrom = r => r.base ? `<p class="cm-base">Made from <button class="cm-who" data-open="${esc(r.base.id)}">${esc(r.base.name)}</button> by ${esc(at(r.base.nick, r.base.nick === 'TradingFlow'))}</p>` : '';
/** A little candle badge that is always the same for the same username. */
function badge(name) {
  let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; const r = () => (h = Math.imul(h ^ h >>> 15, 2246822507) >>> 0) / 2 ** 32, hue = Math.round(r() * 360); let y = 20 + r() * 10, o = '';
  for (let i = 0; i < 5; i++) { const n = Math.max(9, Math.min(39, y + (r() - .5) * 24)), up = n <= y, a = Math.min(y, n), g = Math.max(4, Math.abs(n - y)); o += `<path d="M${9 + i * 7.5} ${a - 3 - r() * 4}v${g + 7 + r() * 3}" stroke="${up ? '#fff' : '#ffffff80'}" stroke-width="1.5"/><rect x="${6.6 + i * 7.5}" y="${a}" width="4.800" height="${g}" rx="1" fill="${up ? '#fff' : '#ffffff80'}"/>`; y = n; }
  return `<svg class="cm-badge" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="13" fill="hsl(${hue} 62% 36%)"/>${o}</svg>`;
}
const usedBy = r => r.uses == null ? '' : r.uses ? plural(r.uses, 'person uses it', 'people use it') : 'Nobody has tried it yet';
const like = r => r.likes == null ? '' : `<button class="cm-like" data-like="${esc(r.id)}" aria-pressed="${!!r.liked}" aria-label="Like ${esc(r.name)}"${r.own ? ' disabled' : ''}>${HEART}<span>${r.likes}</span></button>`;
function card(r) {
  rows.set(r.id, r); const [m1, m2] = window.money(r.k) || ['#4fc3ff', '#4fc3ff'];
  return `<article class="cm-card" style="--m1:${m1};--m2:${m2}"><div class="cm-top"><span class="lb-draw">${draw(botOf(r).draw)}</span><div><h3><button data-open="${esc(r.id)}">${esc(r.name)}</button></h3><small>by ${person(r.nick, r.site)}${r.own ? ' (you)' : ''}${r.hidden ? ', hidden after reports' : ''}</small></div></div>
    <p class="cm-mk">${coins(r.k)}<span>${esc(nm(r.k))}</span><span>${TF[r.tf][2]} candles</span></p>${madeFrom(r)}<p class="cm-about">${esc(r.about || ruleOf(r))}</p>
    <div class="cm-res" data-res="${esc(r.id)}"><small>Testing on past prices…</small></div>
    <div class="cm-foot"><span>${usedBy(r)}</span>${like(r)}${r.own ? '' : `<button class="lb-btn" data-remix="${esc(r.id)}">Make it mine</button>`}<button class="lb-btn go" data-use="${esc(r.id)}">Use</button></div></article>`;
}
const watch = () => body.querySelectorAll('[data-res]').forEach(e => seen.observe(e));

// ─── EXPLORE ─────────────────────────────────────────────────
const F = { q: '', style: '', k: '', sort: 'used' }; let view = 'all', job = 0;
const SORTS = { used: 'Most used', week: 'Popular this week', new: 'Newest', liked: 'Most liked' };
const query = off => '?' + new URLSearchParams(Object.entries({ ...(view === 'all' ? F : view === 'by' ? { by: who, sort: 'used' } : { following: 1, sort: 'new' }), off: off || '' }).filter(([, v]) => v));
const local = () => HOUSE.filter(r => (!F.style || r.style === F.style) && (!F.k || r.k === F.k) && F.q.toLowerCase().split(' ').every(w => (r.name + ' TradingFlow ' + ruleOf(r)).toLowerCase().includes(w)));
async function explore() {
  const id = ++job;
  if (!$('cm-list')) {
    body.innerHTML = `<div id="cm-top3"></div><div class="cm-h"><h2 class="tf-h2" id="cm-lt">All bots</h2></div>
      <div class="cm-filter"><div class="cm-chips" role="group" aria-label="Style">${[['', 'All styles'], ...Object.entries(STYLES)].map(([v, l]) => `<button data-style="${v}">${l}</button>`).join('')}</div>
      <select class="cm-sel" id="cm-k" aria-label="Market"><option value="">All markets</option>${LIST.map(k => `<option value="${k}">${esc(nm(k))}</option>`).join('')}</select>
      <select class="cm-sel" id="cm-sort" aria-label="Sort by">${Object.entries(SORTS).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div><div id="cm-list" aria-live="polite"><p class="lb-load"><i></i>Loading bots</p></div>`;
    $('cm-k').onchange = e => { F.k = e.target.value; explore(); }; $('cm-sort').onchange = e => { F.sort = e.target.value; explore(); };
  }
  body.querySelectorAll('[data-style]').forEach(b => b.setAttribute('aria-pressed', b.dataset.style === F.style)); $('cm-k').value = F.k; $('cm-sort').value = F.sort;
  const plain = !F.q && !F.style && !F.k && F.sort === 'used';
  let r = await api(query()); if (id !== job || view !== 'all') return;
  if (r.error) { offline(r.error); r = { bots: local(), more: false }; } else { $('cm-off').hidden = true; owner = r.owner; }
  let list = r.bots; const top = plain ? list.filter(b => b.uses).slice(0, 3) : [];
  $('cm-top3').innerHTML = top.length === 3 ? `<div class="cm-h"><h2 class="tf-h2">Most used bots</h2><p>Counted once per person. Popular does not mean profitable, so check the result.</p></div><div class="cm-podium">${top.map(card).join('')}</div>` : '';
  if (top.length === 3) list = list.slice(3);
  $('cm-lt').textContent = top.length === 3 ? 'More bots' : F.q || F.style || F.k ? 'Matching bots' : 'All bots';
  $('cm-list').innerHTML = list.length ? `<div class="cm-grid">${list.map(card).join('')}</div>` : `<div class="cm-empty"><h3>No bot matches that</h3><p>Try a simpler word, or make this one yourself and be the first to share it.</p><div><button class="lb-btn" data-clear>Clear search</button><button class="lb-btn go" data-make>Make a bot</button></div></div>`;
  if (r.more) more(24); watch();
}
function more(off) {
  $('cm-list').insertAdjacentHTML('beforeend', '<button class="tf-btn quiet cm-more">Show more</button>'); const b = $('cm-list').querySelector('.cm-more');
  b.onclick = async () => { const id = job; b.disabled = true; const r = await api(query(off)); if (id !== job) return; if (r.error) { b.disabled = false; toast(say(r.error)); return; } b.remove(); $('cm-list').querySelector('.cm-grid').insertAdjacentHTML('beforeend', r.bots.filter(x => !rows.has(x.id)).map(card).join('')); if (r.more) more(off + 24); watch(); };
}
function offline(e) { $('cm-off').textContent = say(e); $('cm-off').hidden = false; }

// ─── ONE PERSON, AND THE PEOPLE YOU FOLLOW ───────────────────
let who = '';
const followBtn = p => p.own ? '<button class="lb-btn" data-rename>Change username</button>' : p.site ? '' : `<button class="lb-btn${p.following ? '' : ' go'}" data-follow="${esc(p.name)}" aria-pressed="${!!p.following}">${p.following ? 'Following' : 'Follow'}</button>`;
const sums = p => `${plural(p.bots, 'bot', 'bots')}${p.uses ? `, used by ${plural(p.uses, 'person', 'people')}` : ''}. ${p.site ? '' : plural(p.followers, 'follower', 'followers') + '. '}${p.since && !p.site ? `Sharing since ${year(p.since)}.` : ''}`;
async function creator() {
  const id = ++job; body.innerHTML = '<p class="lb-load"><i></i>Loading their bots</p>';
  const r = await api(query()); if (id !== job || view !== 'by') return; const back = '<button class="lb-link" data-view="all">‹ All bots</button>';
  if (r.error || !r.person) { body.innerHTML = `${back}<div class="cm-empty" style="margin-top:14px"><h3>${r.error ? 'That did not load' : 'Nobody here goes by @' + esc(who)}</h3><p>${r.error ? esc(say(r.error)) : 'Check the spelling, or search for one of their bots.'}</p></div>`; return; }
  const p = r.person; who = p.name; owner = r.owner; const name = at(p.name, p.site);
  body.innerHTML = `${back}<div class="cm-me">${badge(p.name)}<div><h2 class="tf-h2" tabindex="-1">${esc(name)}</h2><p id="cm-sums">${sums(p)}</p><p id="cm-did"></p></div><div class="cm-meb"><span id="cm-fol">${followBtn(p)}</span><button class="lb-btn" data-plink="${esc(p.name)}">Share link</button></div></div>
    <div id="cm-list">${r.bots.length ? `<div class="cm-grid">${r.bots.map(card).join('')}</div>` : `<div class="cm-empty"><h3>No bots here right now</h3><p>${p.own ? 'Share one and it shows up here.' : 'Follow them to see it when they share one.'}</p></div>`}</div>`;
  if (r.more) more(24); watch(); body.querySelector('h2').focus({ preventScroll: true });
  // How they all did, worked out here like every other result
  const all = (await Promise.all(r.bots.map(b => result(b).catch(() => null)))).filter(s => s?.n), el = $('cm-did'); if (id === job && el && all.length > 1) el.textContent = `On past prices, ${all.filter(s => s.bal > START).length} of ${all.length} made money and ${all.filter(s => s.grade === 'held').length} held up in both parts of the test.`;
}
async function following() {
  const id = ++job; if (!user) { body.innerHTML = '<div class="cm-empty" style="margin-top:26px"><h3>Follow people whose bots you like</h3><p>Their new bots show up here. It is free and takes a Google account.</p><div><a class="lb-btn go" href="./?next=community">Sign up or log in</a></div></div>'; return; }
  body.innerHTML = '<p class="lb-load"><i></i>Loading</p>'; const r = await api(query()); if (id !== job || view !== 'following') return;
  if (r.error) offline(r.error);
  body.innerHTML = `<div class="cm-h"><h2 class="tf-h2">New from people you follow</h2></div><div id="cm-list">${r.bots?.length ? `<div class="cm-grid">${r.bots.map(card).join('')}</div>` : '<div class="cm-empty"><h3>Nothing here yet</h3><p>Tap a username on any bot, then Follow. When they share a new bot it shows up here and in your alerts.</p><div><button class="lb-btn go" data-view="all">Look at bots</button></div></div>'}</div>`;
  if (r.more) more(24); watch();
}
function goBy(name) { if (dlg.open) dlg.close(); who = tidyName(name); history.replaceState(null, '', '#by=' + who); show('by'); scrollTo(0, 0); }

// ─── YOUR BOTS ───────────────────────────────────────────────
async function yours() {
  const id = ++job; body.innerHTML = '<p class="lb-load"><i></i>Loading your bots</p>';
  const r = user ? await api('?mine=1&sort=new') : { bots: [] }; if (id !== job || view !== 'mine') return;
  if (r.error) offline(r.error); const shared = r.bots || [], local = mine(), own = local.filter(m => !m.from && !shared.some(s => s.id === m.shared)), copied = local.filter(m => m.from);
  const row = (m, acts) => { const b = makeBot(m); return `<article class="lb-bot"><span class="lb-draw">${draw(b.draw)}</span><div><h4>${esc(b.name)}</h4><p>${esc(b.rule())}</p><div class="lb-acts">${acts}</div></div></article>`; };
  body.innerHTML = `${user && !r.error ? `<div class="cm-me">${badge(me || '?')}<div><h2 class="tf-h2">${me ? '@' + esc(me) : 'You have no username yet'}</h2><p>${me ? 'This is how people find you. Only you can use it.' : 'Pick one nobody else has, so people can find your bots and follow you.'}</p></div><div class="cm-meb"><button class="lb-btn${me ? '' : ' go'}" data-rename>${me ? 'Change username' : 'Pick a username'}</button>${me ? `<button class="lb-btn" data-by="${esc(me)}">See your page</button>` : ''}</div></div>` : ''}<div class="cm-h"><h2 class="tf-h2">Shared by you</h2><p>${user ? 'Everyone can find these. Open one to edit it or take it down.' : 'Sign up or log in to share bots and see how many people use them.'}</p></div>
    ${shared.length ? `<div class="cm-grid">${shared.map(card).join('')}</div>` : user ? '<div class="cm-empty"><h3>You have not shared a bot yet</h3><p>Pick one below, give it a name and a line about how it trades.</p></div>' : '<div class="cm-empty"><h3>Join to share</h3><p>It is free and takes a Google account.</p><div><a class="lb-btn go" href="./?next=community">Sign up or log in</a></div></div>'}
    <div class="cm-h"><h2 class="tf-h2">Made by you, not shared</h2><p>${user ? 'Only you see these. They follow your account to any device.' : 'Saved only in this browser until you sign in.'}</p></div>
    ${own.length ? own.map(m => row(m, `<button class="lb-btn go" data-share="${esc(m.id)}">Share</button><button class="lb-btn" data-run="${esc(m.id)}">Backtest</button><button class="lb-btn" data-edit="${esc(m.id)}">Edit</button>`)).join('') : '<div class="cm-empty"><h3>Nothing here yet</h3><p>It takes four taps, and you see its past trades before you start it.</p><div><button class="lb-btn go" data-make>Make a bot</button></div></div>'}
    ${copied.length ? `<div class="cm-h"><h2 class="tf-h2">Added from Community</h2></div>${copied.map(m => row(m, `<button class="lb-btn go" data-run="${esc(m.id)}">Backtest</button>`)).join('')}` : ''}`;
  watch();
}
function show(v, keep) { view = v; document.body.classList.toggle('cm-solo', v === 'by'); document.querySelectorAll('[data-view]').forEach(b => { const on = b.dataset.view === v; b.setAttribute('aria-selected', on); b.tabIndex = on || (v === 'by' && b.dataset.view === 'all') ? 0 : -1; }); body.setAttribute('aria-labelledby', { mine: 't-mine', following: 't-fol' }[v] || 't-all'); $('cm-off').hidden = true; if (!keep && v !== 'by' && location.hash.startsWith('#by=')) history.replaceState(null, '', location.pathname); if (v === 'all') { body.innerHTML = ''; explore(); } else ({ mine: yours, by: creator, following })[v](); }

// ─── ONE BOT ─────────────────────────────────────────────────
const head = t => `<div class="cm-dh"><h2 id="cm-dt">${esc(t)}</h2><button data-x aria-label="Close">×</button></div>`;
function openDlg(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
dlg.addEventListener('close', () => { if (location.hash) history.replaceState(null, '', view === 'by' ? '#by=' + who : location.pathname); document.body.append($('cm-toast')); });
dlg.addEventListener('click', e => { if (e.target === dlg) { const b = dlg.getBoundingClientRect(); if (e.clientX < b.left || e.clientY < b.top) dlg.close(); } });
async function detail(id) {
  const r = await find(id); if (!r) { toast('That bot is no longer shared.'); history.replaceState(null, '', location.pathname); return; }
  history.replaceState(null, '', '#bot=' + id); const b = botOf(r), c = defaults(b, r.k, r.tf), fits = t => !b.max || TF[t][1] <= b.max;
  openDlg(`${head(r.name)}<span class="lb-draw">${draw(b.draw)}</span><p class="lb-sub">by ${person(r.nick, r.site)}, ${STYLES[r.style]}. ${usedBy(r)}${r.created && !r.site ? `. Shared ${year(r.created)}` : ''}</p>${madeFrom(r)}${r.about ? `<p>${esc(r.about)}</p>` : ''}${r.copies ? `<p class="lb-sub">${plural(r.copies, 'version', 'versions')} by other people started from this one.</p>` : ''}
    <div class="cm-acts"><button class="tf-btn" data-use="${esc(id)}">Use this bot</button>${r.own ? '' : `<button class="lb-btn" data-remix="${esc(id)}">Make it mine</button>`}${like(r)}<button class="lb-btn" data-link="${esc(id)}">Share link</button>${r.own ? `<button class="lb-btn" data-change="${esc(id)}">Edit</button>` : ''}${!r.site && (r.own || owner) ? `<button class="lb-btn warn" data-down="${esc(id)}">Take down</button>` : ''}${!r.own && !r.site ? `<button class="lb-btn warn" data-report="${esc(id)}">Report</button>` : ''}</div>
    <h3>How it trades</h3><p>${esc(b.rule(c.p))}</p><p class="lb-sub">${esc(describeExit(c))}</p>
    <h3>How it did on past prices</h3><div class="cm-two"><select class="cm-sel" id="cd-k" aria-label="Market">${LIST.map(k => `<option value="${k}"${k === r.k ? ' selected' : ''}>${esc(nm(k))}</option>`).join('')}</select><select class="cm-sel" id="cd-tf" aria-label="Timeframe">${Object.keys(TF).map(t => `<option value="${t}"${t === r.tf ? ' selected' : ''}${fits(t) ? '' : ' disabled'}>${TF[t][2][0].toUpperCase() + TF[t][2].slice(1)} candles</option>`).join('')}</select></div><div id="cd-out" aria-live="polite"></div>`);
  let turn = 0; const test = async () => {
    const me = ++turn, out = $('cd-out'), k = $('cd-k').value, tf = $('cd-tf').value; out.innerHTML = '<p class="lb-load"><i></i>Testing</p>';
    let s; try { s = await result(r, k, tf); } catch { if (me === turn) out.innerHTML = '<p class="lb-load">Past prices did not load. Try again in a minute.</p>'; return; }
    if (me !== turn || !out.isConnected) return; const [t, why, tone] = GRADE[s.grade], cell = (l, v, cls = '') => `<div><dt>${l}</dt><dd class="${cls}">${v}</dd></div>`;
    out.innerHTML = `<p class="lb-sub">${year(s.from)} to ${year(s.to)}</p><div class="lb-verdict ${tone}"><b>${t}</b><p>${why(s)}</p></div>${s.n ? `<div class="lb-bal"><strong class="${s.bal >= START ? 'tf-up' : 'tf-down'}">${money(s.bal)}</strong><span>from ${money(START)} pretend money, risking 1% a trade</span></div>${curveSvg(s)}<div class="lb-ends"><span>Start</span><span>Shaded: most recent 30%</span></div><dl class="lb-stats">${cell('Trades', s.n)}${cell('Won', Math.round(s.win * 100) + '%')}${cell('Average trade', signed(s.avg, 2) + 'R', s.avg > 0 ? 'tf-up' : 'tf-down')}${cell('Worst drop', '−' + s.dd.toFixed(0) + '%')}${cell('Losses in a row', s.streak)}${cell('Just holding', signed(s.hold, 0) + '%')}</dl>` : ''}<p class="lb-note">1R is the amount one trade risks. An estimated trading cost is taken out. Overnight fees are not.</p>`;
  };
  $('cd-k').onchange = $('cd-tf').onchange = test; test();
}

// ─── SHARING ─────────────────────────────────────────────────
const nameBox = (v, id) => `<label>Your username<small>Only one person can have it. Everyone sees it, so leave out your real name if you want to stay private.</small><span class="cm-at"><i>@</i><input id="${id}" required minlength="3" maxlength="20" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(v)}"></span></label><p class="cm-free" id="${id}-say" role="status"></p>`;
/** Says while you type whether a username is free. */
function checkName(id) {
  const box = $(id), out = $(id + '-say'); let t, last; const tell = (text, ok) => { out.textContent = text; out.className = 'cm-free ' + (ok ? 'tf-up' : ok === false ? 'tf-down' : ''); };
  const look = () => { clearTimeout(t); const v = tidyName(box.value), no = nameProblem(v); last = v; if (!v) return tell(''); if (v === me) return tell('This is your username now.'); if (no) return tell(no, false); tell('Checking…'); t = setTimeout(async () => { const r = await api('?free=' + encodeURIComponent(v)); if (last !== v || !out.isConnected) return; r.ok ? tell(`@${v} is free.`, true) : tell(SAY[r.error] ? '' : r.error, false); }, 300); };
  box.oninput = look; if (box.value) look();
}
function rename() {
  if (!user) { toast(say('signin')); return; }
  openDlg(`${head(me ? 'Change your username' : 'Pick a username')}<form class="cm-form" id="cn">${nameBox(me || '', 'cn-name')}<p class="lb-note">${me ? 'Your bots and followers move with you. Your old username stays yours, and once you have shared a bot you can change it every 30 days.' : 'Letters, numbers and _ work.'}</p><p class="cm-err" id="cn-err" role="alert"></p><div class="cm-acts"><button class="tf-btn">Save username</button></div></form>`);
  checkName('cn-name'); $('cn-name').focus();
  $('cn').onsubmit = async e => { e.preventDefault(); const btn = e.target.querySelector('.tf-btn'); btn.disabled = true; const r = await api('', { do: 'name', name: $('cn-name').value }); btn.disabled = false; if (r.error) { if ($('cn-err')) $('cn-err').textContent = say(r.error); return; } me = r.name; rows.clear(); dlg.close(); if (view === 'by') goBy(me); else show(view); toast(`You are @${me}.`); };
}
async function shareForm(id, again) {
  if (!user) { toast(say('signin')); return; }
  if (me === undefined) await api('?mine=1');
  const own = mine().filter(m => !m.from && m.spec?.rules?.length), pick = again ? null : own.find(m => m.id === id) || own.find(m => !m.shared) || own[0];
  if (!again && !pick) { openDlg(`${head('Share a bot')}<p>You need a bot first. Describe how you trade, or show it a picture of your setup, and it becomes a bot you can test and share.</p><div class="cm-acts"><button class="tf-btn" data-make>Make a bot</button></div>`); return; }
  const src = again || { name: pick.spec.name, about: '', k: 'XAUUSD', tf: '1D', spec: pick.spec }, b = makeBot({ id: 'x', spec: src.spec }), ok = t => !b.max || TF[t][1] <= b.max, tf = ok(src.tf) ? src.tf : Object.keys(TF).filter(ok).at(-1);
  openDlg(`${head(again ? 'Edit your shared bot' : 'Share a bot')}<form class="cm-form" id="cs">
    ${again ? '' : `<label>Which bot<select id="cs-bot">${own.map(m => `<option value="${esc(m.id)}"${m === pick ? ' selected' : ''}>${esc(m.spec.name)}</option>`).join('')}</select></label>`}
    <p class="lb-sub" style="margin-top:10px">${esc(b.rule())}</p>
    <label>Name<input id="cs-name" required minlength="3" maxlength="40" value="${esc(src.name)}"></label>
    <label>What it is good for<small>One or two lines. No links or contact details.</small><textarea id="cs-about" rows="3" maxlength="280">${esc(src.about)}</textarea></label>
    ${me ? `<p class="cm-as">Shared as <b>@${esc(me)}</b></p>` : nameBox('', 'cs-user')}${!again && pick.base?.name ? `<p class="lb-sub">It will say it was made from ${esc(pick.base.name)} by ${esc(pick.base.by)}.</p>` : ''}
    <div class="cm-two"><label>Best market<select id="cs-k">${LIST.map(k => `<option value="${k}"${k === src.k ? ' selected' : ''}>${esc(nm(k))}</option>`).join('')}</select></label><label>Candles<select id="cs-tf">${Object.keys(TF).map(t => `<option value="${t}"${t === tf ? ' selected' : ''}${ok(t) ? '' : ' disabled'}>${TF[t][2][0].toUpperCase() + TF[t][2].slice(1)}</option>`).join('')}</select></label></div>
    <p class="lb-note">People will see its rules and its real test result, good or bad. You can take it down any time.</p>
    <p class="cm-err" id="cs-err" role="alert"></p><div class="cm-acts"><button class="tf-btn">${again ? 'Save changes' : 'Share it'}</button></div></form>`);
  if ($('cs-user')) checkName('cs-user');
  if ($('cs-bot')) $('cs-bot').onchange = e => shareForm(e.target.value);
  $('cs').onsubmit = async e => {
    e.preventDefault(); const btn = e.target.querySelector('.tf-btn'), v = x => $('cs-' + x).value.trim(); btn.disabled = true; $('cs-err').textContent = '';
    const sent = { do: 'share', id: again?.id, base: pick?.base?.id, name: v('name'), about: v('about'), k: v('k'), tf: v('tf'), spec: src.spec };
    if (!me) { const n = await api('', { do: 'name', name: v('user') }); if (n.error) { btn.disabled = false; if ($('cs-err')) $('cs-err').textContent = say(n.error); return; } me = n.name; }
    const r = await api('', sent); btn.disabled = false;
    if (r.error) { if ($('cs-err')) $('cs-err').textContent = say(r.error); return; }
    if (!again) save('tf_my_bots', mine().map(m => m.id === pick.id ? { ...m, shared: r.id } : m));
    rows.delete(r.id); dlg.close(); show('mine'); toast(again ? 'Saved.' : 'Your bot is shared.');
  };
}

// ─── BUTTONS ─────────────────────────────────────────────────
const toChart = g => { save('tf_lab_go', g); location.href = './#chart'; };
const sure = (b, text) => { if (b.dataset.sure) return true; const was = b.textContent; b.dataset.sure = 1; b.textContent = text; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = was; } }, 3500); return false; };
// Kept for an hour, so signing up carries on with what was tapped
function join(p) { save('tf_pending', { ...p, t: Date.now() }); location.href = './?next=community'; }
async function find(id) { if (!rows.get(id)) { const j = await api('?id=' + encodeURIComponent(id)), r = j.bots?.[0] || HOUSE.find(h => h.id === id); if (r) rows.set(id, r); } return rows.get(id); }
async function pickUp() {
  const p = load('tf_pending', null); localStorage.removeItem('tf_pending'); if (!p || Date.now() - p.t > 36e5) return false;
  if (p.do === 'share') { show('mine'); shareForm(); return true; }
  const r = await find(p.id); if (r) await use(r); else toast('That bot is no longer shared.'); return true;
}
// A copy to change, opened in the four-tap maker. Whoever made it keeps the credit.
function makeMine(r) { const s = r.spec || houseSpec(r.id, r.k, r.tf); toChart({ tab: 'make', k: r.k, tf: r.tf, remix: { spec: { ...s, name: r.name }, base: { id: r.id, name: r.name, by: at(r.nick, r.site) } } }); }
async function use(r) {
  if (!user) { join({ do: 'use', id: r.id, name: r.name }); return; }
  if (r.spec && !r.own) {
    const all = mine(), had = all.find(m => m.from === r.id);
    if (!had && all.length >= 20) { toast('You have 20 saved bots. Delete one in Chart, Bots first.'); return; }
    const rec = { id: had?.id || 'my-' + Date.now().toString(36), from: r.id, text: '', spec: r.spec };
    if (!save('tf_my_bots', had ? all.map(m => m === had ? rec : m) : [rec, ...all])) { toast('This browser would not save the bot.'); return; }
    await api('', { do: 'use', id: r.id }); toChart({ tab: 'test', bot: rec.id, k: r.k, tf: r.tf });
  } else if (r.own) { const m = mine().find(m => m.shared === r.id); if (m) toChart({ tab: 'test', bot: m.id, k: r.k, tf: r.tf }); else { const rec = { id: 'my-' + Date.now().toString(36), shared: r.id, text: '', spec: r.spec }; save('tf_my_bots', [rec, ...mine()].slice(0, 20)); toChart({ tab: 'test', bot: rec.id, k: r.k, tf: r.tf }); } }
  else { if (r.uses != null) await api('', { do: 'use', id: r.id }); toChart({ tab: 'test', bot: r.id, k: r.k, tf: r.tf }); }
}
async function link(url, title) { try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url); toast('Link copied.'); } } catch (x) { if (x.name !== 'AbortError') toast(url); } }
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, r = rows.get(d.use || d.remix || d.like || d.down || d.report || d.link || d.change);
  if (d.view) show(d.view);
  else if (d.style != null) { F.style = d.style; explore(); }
  else if (d.open) detail(d.open);
  else if (d.x != null) dlg.close();
  else if (d.by) goBy(d.by);
  else if (d.rename != null) rename();
  else if (d.remix) makeMine(r);
  else if (d.follow) {
    if (!user) { toast(say('signin')); return; } b.disabled = true; const j = await api('', { do: b.getAttribute('aria-pressed') === 'true' ? 'unfollow' : 'follow', who: d.follow }); b.disabled = false;
    if (j.error) { toast(say(j.error)); return; } if ($('cm-fol') && who === j.person.name) { $('cm-fol').innerHTML = followBtn(j.person); $('cm-sums').textContent = sums(j.person); $('cm-fol').firstElementChild.focus(); } toast(j.person.following ? `Following @${j.person.name}. Their new bots show under Following.` : `You stopped following @${j.person.name}.`);
  }
  else if (d.plink) link(`${location.origin}/community#by=${d.plink}`, 'Bots by ' + at(d.plink, d.plink === 'tradingflow'));
  else if (d.make != null) { if (user) toChart({ tab: 'make' }); else { save('tf_lab_go', { tab: 'make' }); location.href = './#chart'; } }
  else if (d.clear != null) { Object.assign(F, { q: '', style: '', k: '', sort: 'used' }); $('cm-q').value = ''; explore(); }
  else if (d.run) toChart({ tab: 'test', bot: d.run });
  else if (d.edit) toChart({ tab: 'make', edit: d.edit });
  else if (d.share) shareForm(d.share);
  else if (d.change) shareForm(null, r);
  else if (d.use) { b.disabled = true; await use(r); b.disabled = false; }
  else if (d.like) {
    if (!user) { toast(say('signin')); return; } b.disabled = true; const j = await api('', { do: r.liked ? 'unlike' : 'like', id: r.id }); b.disabled = false;
    if (j.error) { toast(say(j.error)); return; } r.liked = !r.liked; r.likes = j.likes; document.querySelectorAll('[data-like]').forEach(x => { if (x.dataset.like === r.id) { x.setAttribute('aria-pressed', r.liked); x.lastElementChild.textContent = r.likes; } });
  }
  else if (d.link) link(location.origin + '/community#bot=' + r.id, r.name);
  else if (d.down) { if (!sure(b, 'Tap again to take down')) return; const j = await api('', { do: 'remove', id: r.id }); if (j.error) { toast(say(j.error)); return; } rows.delete(r.id); save('tf_my_bots', mine().map(m => m.shared === r.id ? { ...m, shared: undefined } : m)); dlg.close(); show(view); toast('Taken down.'); }
  else if (d.report) { if (!user) { toast(say('signin')); return; } if (!sure(b, 'Tap again to report')) return; const j = await api('', { do: 'report', id: r.id }); b.disabled = !j.error; toast(j.error ? say(j.error) : 'Thanks. A bot is hidden once 3 people report it.'); }
});
document.querySelector('.cm-tabs').addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const T = ['all', 'following', 'mine'], v = T[(Math.max(0, T.indexOf(view)) + (e.key === 'ArrowRight' ? 1 : 2)) % 3]; show(v); $({ all: 't-all', mine: 't-mine', following: 't-fol' }[v]).focus(); });
$('cm-share').onclick = () => { if (user) shareForm(); else join({ do: 'share' }); };
$('cm-join').onclick = () => localStorage.removeItem('tf_pending');
let typing; const search = () => { clearTimeout(typing); F.q = $('cm-q').value.trim(); if (view !== 'all') show('all'); else explore(); };
$('cm-search').onsubmit = e => { e.preventDefault(); if (spot >= 0) { choose(spot); return; } shut(); $('cm-q').blur(); search(); $('bots').scrollIntoView({ behavior: 'smooth' }); };
// Names pop up while you type: people first, then bots, the exact name on top
const pop = $('cm-pop'), box = $('cm-q'); let hits = [], spot = -1, ask = 0;
const shut = () => { ask++; pop.hidden = true; spot = -1; box.setAttribute('aria-expanded', false); box.removeAttribute('aria-activedescendant'); };
const aim = i => { spot = i; pop.querySelectorAll('[role=option]').forEach((o, n) => o.setAttribute('aria-selected', n === i)); if (i >= 0) { box.setAttribute('aria-activedescendant', 'cm-o' + i); $('cm-o' + i).scrollIntoView({ block: 'nearest' }); } else box.removeAttribute('aria-activedescendant'); };
function choose(i) { const h = hits[i]; clearTimeout(typing); clearTimeout(soonT); shut(); box.blur(); if (h.by) { box.value = F.q = ''; goBy(h.by); } else detail(h.id); }
async function suggest() {
  const q = box.value.trim(), id = ++ask; if (!q) { shut(); return; }
  const r = await api('?suggest=' + encodeURIComponent(q)); if (id !== ask || document.activeElement !== box) return; if (r.error) { shut(); return; }
  hits = [...r.people.map(p => ({ by: p.name, ...p })), ...r.bots]; spot = -1; box.setAttribute('aria-expanded', true); pop.hidden = false;
  pop.innerHTML = hits.length ? hits.map((h, i) => `<li role="option" id="cm-o${i}" aria-selected="false" data-i="${i}">${h.by ? `${badge(h.by)}<span><b>${esc(at(h.by, h.site))}</b><small>${plural(h.bots, 'bot', 'bots')}${h.uses ? `, used by ${plural(h.uses, 'person', 'people')}` : ''}</small></span>` : `${coins(h.k)}<span><b>${esc(h.name)}</b><small>by ${esc(at(h.nick, h.site))}, ${esc(nm(h.k))}, ${TF[h.tf][2]} candles</small></span><em>${h.uses ? plural(h.uses, 'user', 'users') : ''}</em>`}</li>`).join('') : `<li class="none">${q[0] === '@' ? 'Nobody with a shared bot goes by that.' : 'No name starts with that. Press Enter to search descriptions too.'}</li>`;
}
let soonT; box.oninput = () => { clearTimeout(typing); clearTimeout(soonT); typing = setTimeout(search, 450); soonT = setTimeout(suggest, 140); };
box.onfocus = () => { if (box.value.trim()) suggest(); }; box.onblur = () => setTimeout(() => { if (document.activeElement !== box) shut(); }, 150);
box.onkeydown = e => { if (pop.hidden) return; if (e.key === 'Escape') { e.preventDefault(); shut(); } else if (hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); aim(e.key === 'ArrowDown' ? (spot + 1) % hits.length : spot <= 0 ? hits.length - 1 : spot - 1); } };
pop.onpointerdown = e => e.preventDefault(); pop.onclick = e => { const o = e.target.closest('[data-i]'); if (o) choose(+o.dataset.i); };

// ─── GLITTER, as on the home page ────────────────────────────
(() => {
  const hero = $('cm-hero'), cv = $('cm-glit'), x = cv.getContext('2d'); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const C = ['#7ff5e4', '#9fdcff', '#ffe08f', '#ffffff']; let P = [], on = false;
  const fit = () => { cv.width = hero.clientWidth; cv.height = hero.clientHeight; }; new ResizeObserver(fit).observe(hero);
  const add = (e, n) => { const b = hero.getBoundingClientRect(); for (; n--;) P.push({ x: e.clientX - b.left, y: e.clientY - b.top, vx: (Math.random() - .5) * 2.4, vy: (Math.random() - .7) * 2, r: .6 + Math.random() * 1.700, a: 1, c: C[Math.random() * 4 | 0] }); P = P.slice(-260); if (!on) { on = true; requestAnimationFrame(tick); } };
  function tick() { x.clearRect(0, 0, cv.width, cv.height); P = P.filter(p => p.a > .02); for (const p of P) { p.x += p.vx; p.y += p.vy; p.vy += .035; p.a *= .965; x.globalAlpha = p.a * (.55 + Math.random() * .45); x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill(); } x.globalAlpha = 1; if (P.length) requestAnimationFrame(tick); else on = false; }
  hero.addEventListener('pointermove', e => add(e, 2), { passive: true }); hero.addEventListener('pointerdown', e => add(e, 24), { passive: true });
})();

// ─── BOT BATTLES ─────────────────────────────────────────────
// TradingFlow's bots, the 24 most used shared ones, and your own unshared ones, which only you see
async function racers() {
  const r = await api('?sort=used'), all = r.error ? HOUSE : r.bots.filter(b => !b.hidden), have = new Set(all.map(b => b.id)); all.forEach(b => { if (!rows.has(b.id)) rows.set(b.id, b); });
  const list = [...HOUSE.filter(h => !have.has(h.id)), ...all].map(b => ({ ...b, by: b.own ? 'You' : 'by ' + at(b.nick, b.site) }));
  return [...list, ...mine().filter(m => !m.from && !m.shared && m.spec?.rules?.length).slice(0, 5).map(m => ({ id: m.id, name: m.spec.name, spec: m.spec, by: 'Yours, only you see it', priv: 1 }))];
}
const battle = mountBattle($('battle'), { entries: racers, open: detail, enter: () => $('cm-share').click() });
let racing = false; const begin = new IntersectionObserver(([e]) => { if (e.isIntersecting) { begin.disconnect(); racing = true; battle.load(); } }, { rootMargin: '300px' });
addEventListener('tf-synced', () => { if (racing) battle.load(); });

// ─── START ───────────────────────────────────────────────────
function route() { const [k, v] = location.hash.slice(1).split('='); if (k === 'bot' && v) detail(v); else if (k === 'by' && v) goBy(v); else if (k === 'following') { show('following'); $('bots').scrollIntoView(); } else if (k === 'share') { show('mine'); if (user) shareForm(v); } else if (k === 'battle') $('battle').scrollIntoView(); }
let first = true;
auth.onAuthStateChanged(async u => {
  user = u; me = u ? undefined : null; $('cm-join').hidden = !!u; if (u) save('tf_user', 1); else localStorage.removeItem('tf_user');
  const h = first; first = false; if (h) begin.observe($('battle')); show(view, h); if (h && !(u && await pickUp())) route();
});
addEventListener('hashchange', route);

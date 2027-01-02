// The Create tab: say it or show it, check the rules, then test the bot.
// rules.js does the thinking. This file only draws and listens.
import { RULES, STOPS, clean, makeBot, readWords } from './rules.js';
import { esc } from './viz.js';

// Starting points people can tap when a picture looks like theirs
const STARTS = [
  ['trend', 'Ride the trend', { rules: [{ t: 'pullback', len: 20 }, { t: 'above', len: 200 }], target: 2 }],
  ['retest', 'Break and retest', { rules: [{ t: 'retest' }], stopBy: 'swing', stop: 10, target: 3 }],
  ['breakout', 'Breakout', { rules: [{ t: 'breakout', look: 20 }], target: 0, trail: true }],
  ['range', 'Bounce off support', { rules: [{ t: 'floor', look: 50 }], stopBy: 'swing', stop: 5, target: 2 }],
  ['fib', 'Fib pullback', { rules: [{ t: 'fib' }], stopBy: 'swing', stop: 10, target: 3 }],
  ['opening', 'Opening range', { rules: [{ t: 'opening', mins: 30 }], target: 2 }],
];
const blank = () => ({ text: '', pics: [], spec: null, notes: [], missed: [], seen: '' });
const load = () => { try { return { ...blank(), ...JSON.parse(localStorage.getItem('tf_create')) }; } catch { return blank(); } };
let S = load(), busy = '';
const keep = () => { try { localStorage.setItem('tf_create', JSON.stringify(S)); } catch { /* full or private window */ } };

/** Load a saved bot for editing, or start clean. */
export function edit(rec) { S = rec ? { ...blank(), id: rec.id, link: { from: rec.from, shared: rec.shared, base: rec.base, risk: rec.risk }, text: rec.text || '', pics: rec.pics || [], spec: clean(rec.spec) } : blank(); busy = ''; keep(); }

function shrink(file, size, q) {
  return new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, size / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', q)); }; im.onerror = () => { URL.revokeObjectURL(u); no(); }; im.src = u; });
}
async function askAI(text, pics) {
  const user = typeof _fbAuth !== 'undefined' ? _fbAuth.currentUser : null;
  if (!user) return { error: 'signin' };
  try {
    const r = await fetch('/api/strategy', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken() }, body: JSON.stringify({ text, pics }) });
    const j = await r.json(); return r.ok ? j : { error: j.error || 'ai' };
  } catch { return { error: 'ai' }; }
}
const WHY = { signin: 'Sign in to have pictures read.', limit: 'You have used today\'s picture reads. They reset tomorrow.', off: 'Picture reading is switched off right now.', big: 'Those pictures are too large.', ai: 'The picture reader did not answer. Try again in a minute.' };

// ctx: { k, tf, name, px, pip, preview(bot), save(rec), test(id), practice(id), draw(kind) }
export function mount(el, ctx) {
  const redraw = () => mount(el, ctx), sp = S.spec;
  const field = (path, label, v, lo, hi, step, unit = '') => `<label>${label}<span><input type="number" inputmode="decimal" data-f="${path}" value="${v}" min="${lo}" max="${hi}" step="${step || 1}">${unit}</span></label>`;
  const words = (r, list) => { const t = RULES[r.t].say(r, (S.spec.side === 'sell' ? -1 : 1) * (list === 'exit' ? -1 : 1)); return t[0].toUpperCase() + t.slice(1); };
  const ruleRow = (r, i, list) => {
    return `<li><p data-r="${list}.${i}">${esc(words(r, list))}</p><button class="cr-x" data-del="${list}.${i}" aria-label="Remove this rule">×</button><div class="lb-set">${RULES[r.t].p.map(([k, l, , lo, hi, step]) => field(`${list}.${i}.${k}`, l, r[k], lo, hi, step)).join('')}${field(`${list}.${i}.ago`, 'Still counts for', r.ago, 1, 50, 1, r.ago > 1 ? 'candles' : 'candle')}</div></li>`; };
  const adder = (list, label) => `<select class="cr-add" data-add="${list}" aria-label="${label}"><option value="">+ ${label}</option>${Object.entries(RULES).map(([t, r]) => `<option value="${t}">${r.name}</option>`).join('')}</select>`;
  el.innerHTML = `<section>${ctx.easy ? '<button class="lb-link lb-back" id="cr-easy">‹ Back to the four taps</button>' : ''}<h3>${S.id ? 'Edit your bot' : 'Make your own bot'}</h3><p class="lb-sub">Tell it how you trade, show it a picture, or both.</p>
      <textarea id="cr-text" rows="5" maxlength="1500" aria-label="How should it trade?" placeholder="Buy when price pulls back to the 20 EMA in an uptrend and prints a hammer. Stop below the low. Target 2R.">${esc(S.text)}</textarea>
      <div class="cr-pics">${S.pics.map((p, i) => `<span><img src="${esc(p)}" alt="Your picture ${i + 1}"><button data-unpic="${i}" aria-label="Remove picture ${i + 1}">×</button></span>`).join('')}${S.pics.length < 3 ? '<label class="lb-btn cr-file">Add picture<input type="file" accept="image/*" multiple></label>' : ''}<button class="lb-btn go" id="cr-go"${busy ? ' disabled' : ''}>${busy || 'Build my bot'}</button></div>
      <p class="lb-note">Pictures, and wording it cannot work out by itself, go to Cloudflare's AI to be read. Leave out anything private.</p>
      <p class="cr-err" role="status">${esc(S.err || '')}</p></section>
    ${sp ? `<section id="cr-made"><h3>What it understood</h3>${S.seen ? `<p class="lb-say">${esc(S.seen)}</p>` : ''}
      ${S.missed.length ? `<div class="lb-verdict amber"><b>Left out</b><p>It cannot test ${S.missed.map(m => `“${esc(m)}”`).join(', ')}. The results will not include that.</p></div>` : ''}
      ${S.notes.length ? `<ul class="cr-notes">${S.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <div class="lb-set cr-top"><label>Name<span><input type="text" data-f="name" maxlength="40" value="${esc(sp.name)}"></span></label>
        <label>Trades<span><select data-f="side"><option value="both">Buys and sells</option><option value="buy"${sp.side === 'buy' ? ' selected' : ''}>Buys only</option><option value="sell"${sp.side === 'sell' ? ' selected' : ''}>Sells only</option></select></span></label></div>
      <h4>${sp.side === 'sell' ? 'Sell' : 'Buy'} when all of these are true</h4><ul class="cr-rules">${sp.rules.map((r, i) => ruleRow(r, i, 'rules')).join('') || '<li><p>No rule yet. Add one below.</p></li>'}</ul>${sp.rules.length < 6 ? adder('rules', 'Add a rule') : ''}
      ${sp.side === 'both' ? '<p class="lb-note">Sells use the mirror image of these rules.</p>' : ''}
      <h4>Get out</h4><div class="lb-set">
        <label>Stop is based on<span><select data-f="stopBy"><option value="atr">Normal candle size (ATR)</option><option value="pct"${sp.stopBy === 'pct' ? ' selected' : ''}>Percent of price</option><option value="swing"${sp.stopBy === 'swing' ? ' selected' : ''}>Behind recent candles</option></select></span></label>
        ${field('stop', sp.stopBy === 'swing' ? 'Behind the last' : 'Stop size', sp.stop, ...STOPS[sp.stopBy].slice(2), { atr: '× ATR', pct: '%', swing: 'candles' }[sp.stopBy])}
        ${field('target', 'Target (0 is none)', sp.target, 0, 20, .1, '× the risk')}${field('hold', 'Close after (0 is never)', sp.hold, 0, 500, 1, 'candles')}
        <label class="lb-chk"><input type="checkbox" data-f="trail"${sp.trail ? ' checked' : ''}> Move the stop along behind price</label></div>
      ${sp.exit.length ? `<p class="lb-note">Also closes a ${sp.side === 'sell' ? 'sell' : 'buy'} when any of these happen:</p><ul class="cr-rules">${sp.exit.map((r, i) => ruleRow(r, i, 'exit')).join('')}</ul>` : ''}${sp.exit.length < 3 ? adder('exit', 'Add a reason to close early') : ''}
      <p class="cr-count" id="cr-count" role="status"></p>
      <div class="lb-acts"><button class="lb-btn go" id="cr-test"${sp.rules.length ? '' : ' disabled'}>Backtest it</button><button class="lb-btn" id="cr-prac"${sp.rules.length ? '' : ' disabled'}>Practice live</button><button class="lb-btn" id="cr-new">Start over</button></div></section>`
    : `<section><h3>Or tap the picture closest to yours</h3><div class="cr-starts">${STARTS.map(([d, n], i) => `<button data-start-from="${i}"><span class="lb-draw">${ctx.draw(d)}</span>${n}</button>`).join('')}</div></section>`}`;

  const $ = q => el.querySelector(q), set = f => { f(S.spec); S.spec = clean(S.spec); keep(); redraw(); };
  if ($('#cr-easy')) $('#cr-easy').onclick = ctx.easy;
  $('#cr-text').oninput = e => { S.text = e.target.value; keep(); };
  const file = $('.cr-file input'), add = async files => {
    S.err = ''; for (const f of [...files].filter(f => f.type.startsWith('image/')).slice(0, 3 - S.pics.length)) { try { S.pics.push(await shrink(f, 1000, .72)); } catch { S.err = 'That picture could not be opened. Try a screenshot or a JPG.'; } } keep(); redraw(); };
  if (file) file.onchange = () => add(file.files);
  $('#cr-text').onpaste = e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } };
  el.querySelectorAll('[data-unpic]').forEach(b => { b.onclick = () => { S.pics.splice(+b.dataset.unpic, 1); keep(); redraw(); }; });
  el.querySelectorAll('[data-start-from]').forEach(b => { b.onclick = () => { const [, name, spec] = STARTS[+b.dataset.startFrom]; Object.assign(S, { spec: clean({ ...spec, name }), notes: [], missed: [], seen: '', err: '' }); keep(); redraw(); $('#cr-made').scrollIntoView(); }; });
  $('#cr-go').onclick = async () => {
    const text = S.text.trim(), pics = S.pics; S.err = '';
    if (!text && !pics.length) { S.err = 'Write how it should trade, or add a picture first.'; redraw(); return; }
    const mine = text ? readWords(text, ctx) : null; let got = mine && mine.spec.rules.length ? { spec: mine.spec, notes: mine.notes, missed: mine.missed, seen: '' } : null; const mineGot = got;
    if (pics.length || !got || mine.missed.length || !mine.sure) {
      busy = pics.length ? 'Looking at it…' : 'Reading it…'; redraw(); const me = S, ai = await askAI(text, pics); busy = ''; if (me !== S) return;
      if (ai.spec?.rules.length) got = { spec: clean(ai.spec), missed: ai.missed || [], seen: ai.seen || '', notes: [] };
      else if (ai.error) S.err = pics.length ? WHY[ai.error] + (got ? ' These rules come from your words only.' : ' You can also describe it in words.') : got ? '' : 'It could not find a rule it knows in that. Mention something like a moving average, RSI, breakout, support or a candle type.';
      else if (!got) S.err = ai.seen || 'It could not find a trading setup in that. Try saying what makes you get in.';
    }
    if (got && got === mineGot && !mine.sure) got.notes = ['Some of your wording did not match a rule it knows, so check these closely.', ...got.notes];
    if (got) { const name = S.spec?.name && S.id ? S.spec.name : got.spec.name === 'My bot' ? (RULES[got.spec.rules[0].t].name + ' bot') : got.spec.name; Object.assign(S, got, { spec: { ...got.spec, name } }); }
    keep(); if (!el.isConnected || !el.querySelector('#cr-text')) return; redraw(); if (got) $('#cr-made').scrollIntoView({ behavior: 'smooth' });
  };
  if (!sp) return;
  const at = path => path.split('.').reduce((o, k) => o?.[k], S.spec);
  const count = () => { const now = S.spec, c = $('#cr-count'); if (!now.rules.length) return; ctx.preview(makeBot({ id: 'x', spec: now })).then(t => { if (c.isConnected && S.spec === now) c.textContent = t; }).catch(() => {}); };
  el.querySelectorAll('[data-f]').forEach(i => { i.onchange = () => {
    const f = i.dataset.f, p = f.split('.'), v = i.type === 'checkbox' ? i.checked : i.type === 'number' ? (i.value === '' ? +i.defaultValue : +i.value) : i.value;
    const put = s => { let o = s; while (p.length > 1) o = o[p.shift()]; o[p[0]] = v; if (f === 'stopBy') s.stop = STOPS[v][1]; };
    if (i.tagName === 'SELECT') { set(put); return; }
    // Typed values update in place: redrawing here would swallow the click that ended the typing
    put(S.spec); S.spec = clean(S.spec); keep();
    el.querySelectorAll('input[data-f]').forEach(x => { if (x.type !== 'checkbox') x.value = at(x.dataset.f); });
    el.querySelectorAll('.cr-rules p[data-r]').forEach(x => { const [l, n] = x.dataset.r.split('.'); x.textContent = words(S.spec[l][n], l); }); count();
  }; });
  el.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => set(s => { const [l, i] = b.dataset.del.split('.'); s[l].splice(+i, 1); }); });
  el.querySelectorAll('[data-add]').forEach(b => { b.onchange = () => b.value && set(s => s[b.dataset.add].push({ t: b.value })); });
  const store = () => { S.id = S.id || 'my-' + Date.now().toString(36); keep(); return ctx.save({ ...S.link, id: S.id, spec: S.spec, text: S.text, pics: S.pics }) ? S.id : ''; };
  $('#cr-test').onclick = () => { const id = store(); if (id) ctx.test(id); }; $('#cr-prac').onclick = () => { const id = store(); if (id) ctx.practice(id); };
  $('#cr-new').onclick = () => { edit(null); redraw(); el.scrollIntoView(); };
  count();
}

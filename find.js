// Search every market on the chart. The list comes from the hidden market picker in index.html.
import { esc } from './viz.js';
const $ = id => document.getElementById(id), sel = $('chartPairSelect'), box = $('fd'), input = $('fd-q'), out = $('fd-list');
const MONEY = { USD: 'US dollar', EUR: 'Euro', GBP: 'British pound', JPY: 'Japanese yen', CHF: 'Swiss franc', CAD: 'Canadian dollar', AUD: 'Australian dollar', NZD: 'New Zealand dollar', MXN: 'Mexican peso', ZAR: 'South African rand', SEK: 'Swedish krona', NOK: 'Norwegian krone', SGD: 'Singapore dollar' };
const ALL = [...sel.options].map(o => {
  const k = o.value, name = o.text, group = o.parentNode.label, sub = group === 'Currencies' ? `${MONEY[k.slice(0, 3)]} and ${MONEY[k.slice(3)]}` : group === 'Crypto' ? k.replace('USD', '') : group === 'Stocks' ? k : o.dataset.n || '';
  return { k, name, group, sub, hay: `${k} ${name} ${name.replace('/', '')} ${sub} ${o.dataset.w || ''} ${group === 'Currencies' ? 'forex currency fx' : group}`.toLowerCase() };
});
let group = '', quotes = {}, hi = 0, rows = [];
function draw() {
  const q = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  rows = ALL.filter(m => (!group || q.length || m.group === group) && q.every(w => m.hay.includes(w)));
  // A name that starts with what you typed comes first
  if (q.length) { const s = m => m.name.toLowerCase().startsWith(q[0]) || m.k.toLowerCase().startsWith(q[0]) ? 0 : 1; rows.sort((a, b) => s(a) - s(b)); }
  hi = Math.min(hi, Math.max(0, rows.length - 1)); let last = '';
  out.innerHTML = rows.map((m, i) => { const c = quotes[m.k]?.changePct, head = !q.length && m.group !== last ? `<li class="fd-h" role="presentation">${m.group}</li>` : ''; last = m.group;
    return `${head}<li role="option" id="fd-${i}" data-k="${m.k}" aria-selected="${i === hi}"${m.k === currentPair ? ' class="now"' : ''}>${coins(m.k) || `<span class="fd-l">${esc(m.name[0])}</span>`}<span><b>${esc(m.name)}</b><small>${esc(m.sub)}</small></span>${c == null ? '' : `<em class="${c > 0 ? 'tf-up' : c < 0 ? 'tf-down' : ''}">${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c).toFixed(2)}%</em>`}</li>`; }).join('') || `<li class="fd-none">Nothing matches “${esc(input.value)}”. Try a name like euro, gold or Apple.</li>`;
  input.setAttribute('aria-activedescendant', rows.length ? 'fd-' + hi : '');
  box.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === group && !q.length));
}
function choose(k) { box.close(); if (k === currentPair) return; sel.value = k; updateChartPair(); }
function open() {
  input.value = ''; group = ''; hi = 0; draw(); box.showModal(); out.scrollTop = 0; input.focus();
  fetchQuotes(ALL.map(m => m.k)).then(q => { quotes = q; if (box.open) draw(); }).catch(() => {});
}
$('ct-find').onclick = open; $('fd-x').onclick = () => box.close();
input.oninput = () => { hi = 0; draw(); out.scrollTop = 0; };
input.onkeydown = e => {
  const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (d) { e.preventDefault(); hi = (hi + d + rows.length) % rows.length; draw(); $('fd-' + hi)?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter' && rows[hi]) { e.preventDefault(); choose(rows[hi].k); }
};
out.onclick = e => { const l = e.target.closest('[data-k]'); if (l) choose(l.dataset.k); };
box.onclick = e => { if (e.target === box) box.close(); const g = e.target.closest('[data-g]'); if (g) { group = g.dataset.g; input.value = ''; hi = 0; draw(); out.scrollTop = 0; } };
addEventListener('keydown', e => { if (e.key === '/' && $('page-chart').classList.contains('active') && !box.open && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); open(); } });

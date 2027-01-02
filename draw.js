// Drawing on the live chart. Every point is kept as a time and a price, so drawings stay on
// their candles when you scroll, zoom or change the timeframe. Saved per market in this browser.
const $ = id => document.getElementById(id), KEY = 'tf_draw', COLORS = ['--blue', '--amber', '--up', '--down'];
const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TOOLS = [['move', 'Move', '<path d="M5 3l6 17 2.500-7L20 10.500z"/>'], ['pen', 'Pen', '<path d="M4 20l1-5L16 4l4 4L9 19z"/>'], ['line', 'Line', '<path d="M5 19L19 5"/><circle cx="5" cy="19" r="1.500"/><circle cx="19" cy="5" r="1.500"/>'],
  ['level', 'Level', '<path d="M3 12h18"/>'], ['box', 'Box', '<rect x="4" y="6" width="16" height="12" rx="1"/>'], ['fib', 'Fib', '<path d="M4 5h16M4 10h16M4 14h16M4 19h16"/>'], ['note', 'Note', '<path d="M6 5h12M12 5v14"/>']];
const bar = $('dr-bar'), wrap = $('markup-chart-wrap'), box = $('markup-chart');
let all = {}; try { all = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* start fresh */ }
let tool = 'move', sel = -1, act = null, color = 0, past = [], live = null, layer = null;
const list = () => all[currentPair] ||= [];
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { showToast('This browser is out of space for drawings.', 'r'); } };
const remember = () => { past.push([currentPair, JSON.stringify(list())]); if (past.length > 40) past.shift(); };
const ink = v => getComputedStyle(document.body).getPropertyValue(v).trim();

// ─── BETWEEN THE SCREEN AND THE MARKET ───────────────────────
let times = [];
const scale = () => { const ts = live.chart.timeScale(), x0 = ts.logicalToCoordinate(0); return { x0, gap: ts.logicalToCoordinate(1) - x0 }; };
function toX(t) {
  const { x0, gap } = scale(), n = times.length, secs = TF_SECS[currentTF]; let i;
  if (t <= times[0]) i = (t - times[0]) / secs; else if (t >= times[n - 1]) i = n - 1 + (t - times[n - 1]) / secs;
  else { let a = 0, b = n - 1; while (b - a > 1) { const m = a + b >> 1; if (times[m] <= t) a = m; else b = m; } i = a + (t - times[a]) / (times[b] - times[a]); }
  return x0 + i * gap;
}
function at(x, y) {
  const { x0, gap } = scale(), i = (x - x0) / gap, f = Math.floor(i), n = times.length, secs = TF_SECS[currentTF];
  const t = f < 0 ? times[0] + i * secs : f >= n - 1 ? times[n - 1] + (i - n + 1) * secs : times[f] + (i - f) * (times[f + 1] - times[f]);
  return [Math.round(t), live.series.coordinateToPrice(y)];
}
const pts = d => d.p.map(([t, v]) => [toX(t), live.series.priceToCoordinate(v)]);

// ─── PAINT ───────────────────────────────────────────────────
const FIB = [0, .236, .382, .5, .618, .786, 1];
function paint(c, W) {
  times = live.series.data().map(b => b.time); if (!times.length) return;
  const f = v => v.toLocaleString('en-US', { minimumFractionDigits: chartDec(currentPair), maximumFractionDigits: chartDec(currentPair) });
  c.font = '600 13px Archivo, sans-serif'; c.lineCap = c.lineJoin = 'round'; c.textBaseline = 'middle';
  list().concat(act?.fresh || []).forEach((d, i) => {
    const p = pts(d), on = i === sel; if (p.some(q => q[1] == null)) return;
    const [a, b = a] = p, col = ink(COLORS[d.c] || COLORS[0]); c.strokeStyle = c.fillStyle = col; c.lineWidth = on ? 3 : 2; c.beginPath();
    if (d.k === 'pen') { p.forEach((q, j) => j ? c.lineTo(...q) : c.moveTo(...q)); c.stroke(); }
    else if (d.k === 'line') { c.moveTo(...a); c.lineTo(...b); c.stroke(); }
    else if (d.k === 'level') { c.moveTo(0, a[1]); c.lineTo(W, a[1]); c.stroke(); c.textAlign = 'right'; c.fillText(f(d.p[0][1]), W - 8, a[1] - 11); }
    else if (d.k === 'box') { c.globalAlpha = .16; c.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); c.globalAlpha = 1; c.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
    else if (d.k === 'fib') { const x = Math.min(a[0], b[0]), w = Math.max(40, Math.abs(b[0] - a[0])); c.textAlign = 'left'; c.lineWidth = on ? 2 : 1.25; FIB.forEach(r => { const v = d.p[1][1] + (d.p[0][1] - d.p[1][1]) * r, y = live.series.priceToCoordinate(v); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); c.fillText(`${(r * 100).toFixed(r % .5 ? 1 : 0)}%  ${f(v)}`, x + w + 6, y); }); }
    else if (d.k === 'note') { c.textAlign = 'left'; const w = c.measureText(d.s).width; c.globalAlpha = .92; c.fillStyle = ink('--panel'); c.fillRect(a[0], a[1] - 13, w + 16, 26); c.globalAlpha = 1; c.fillStyle = col; c.fillRect(a[0], a[1] - 13, 3, 26); c.fillStyle = ink('--fg'); c.fillText(d.s, a[0] + 10, a[1]); d.w = w + 16; }
    if (on && d.k !== 'pen') (d.k === 'level' ? [[W / 2, a[1]]] : p).forEach(q => { c.beginPath(); c.arc(...q, 6, 0, 7); c.fillStyle = ink('--ink'); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); });
  });
}
class Layer {
  attached(p) { this.p = p; } detached() { this.p = null; } updateAllViews() {}
  paneViews() { return this.v ||= [{ zOrder: () => 'top', renderer: () => ({ draw: t => t.useMediaCoordinateSpace(s => paint(s.context, s.mediaSize.width)) }) }]; }
}
const redraw = () => layer?.p?.requestUpdate();

// ─── TOUCH AND MOUSE ─────────────────────────────────────────
const seg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
function hit(x, y, near) {
  const L = list(); for (let i = L.length - 1; i >= 0; i--) {
    const d = L[i], p = pts(d), [a, b = a] = p; if (p.some(q => q[1] == null)) continue;
    if (i === sel && p.length === 2) { const h = p.findIndex(q => Math.hypot(q[0] - x, q[1] - y) < near + 5); if (h >= 0) return { i, h }; }
    const inX = x > Math.min(a[0], b[0]) - near && x < Math.max(a[0], b[0]) + near, inY = y > Math.min(a[1], b[1]) - near && y < Math.max(a[1], b[1]) + near;
    if (d.k === 'level' ? Math.abs(y - a[1]) < near : d.k === 'note' ? x > a[0] - 4 && x < a[0] + (d.w || 60) && Math.abs(y - a[1]) < 16
      : d.k === 'box' ? inX && inY && (i === sel || Math.min(Math.abs(x - a[0]), Math.abs(x - b[0]), Math.abs(y - a[1]), Math.abs(y - b[1])) < near) : d.k === 'fib' ? inX && inY
      : p.length > 1 && p.slice(1).some((q, j) => seg(x, y, p[j], q) < near)) return { i };
  }
  return null;
}
const hold = on => live.chart.applyOptions(on ? { handleScroll: false, handleScale: false } : { handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false }, handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true } });
const spot = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function down(e) {
  if (!live || e.button > 0 || act || !times.length && !(times = live.series.data().map(b => b.time)).length) return;
  const [x, y] = spot(e), W = live.chart.timeScale().width(), H = box.clientHeight - live.chart.timeScale().height(); if (x > W || y > H) return;
  const p = at(x, y); if (p[1] == null) return;
  if (tool === 'move') {
    const h = hit(x, y, e.pointerType === 'touch' ? 16 : 8);
    if (!h) { if (sel >= 0) { sel = -1; buttons(); redraw(); } return; }
    sel = h.i; act = { id: e.pointerId, from: p, h: h.h, was: list()[sel].p.map(q => [...q]), moved: false }; hold(true); buttons(); redraw();
  } else if (tool === 'note') { e.preventDefault(); ask(x, y, p); return; }
  else if (tool === 'level') { add({ k: 'level', c: color, p: [p] }); pick('move'); return; }
  else { act = { id: e.pointerId, x, y, fresh: { k: tool, c: color, p: tool === 'pen' ? [p] : [p, p] } }; }
  try { box.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
}
function move(e) {
  if (!act || e.pointerId !== act.id) return; const [x, y] = spot(e), p = at(x, y); if (p[1] == null) return;
  if (act.fresh) { const q = act.fresh.p; if (act.fresh.k !== 'pen') q[1] = p; else if (Math.hypot(x - act.x, y - act.y) > 3 && q.length < 600) { q.push(p); act.x = x; act.y = y; } }
  else {
    if (!act.moved) { remember(); act.moved = true; } const d = list()[sel], dt = p[0] - act.from[0], dv = p[1] - act.from[1];
    d.p = act.was.map(([t, v], j) => act.h == null || act.h === j ? [t + dt, v + dv] : [t, v]);
  }
  redraw();
}
function up(e) {
  if (!act || e.pointerId !== act.id) return; const a = act; act = null;
  if (a.fresh) { const q = a.fresh.p, [s, t] = [pts(a.fresh)[0], pts(a.fresh).at(-1)]; if (e.type === 'pointerup' && (a.fresh.k === 'pen' ? q.length > 2 : Math.hypot(s[0] - t[0], s[1] - t[1]) > 6)) add(a.fresh); if (a.fresh.k !== 'pen') pick('move'); }
  else { hold(false); if (a.moved) keep(); }
  redraw(); buttons();
}
box.addEventListener('pointerdown', down, true); box.addEventListener('pointermove', move); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
// A finger that is drawing must not scroll the page too
box.addEventListener('touchstart', e => { if (act || tool !== 'move') e.preventDefault(); }, { passive: false, capture: true });
function add(d) { remember(); if (list().length >= 80) list().shift(); list().push(d); sel = d.k === 'pen' ? -1 : list().length - 1; keep(); redraw(); buttons(); }
function ask(x, y, p) {
  const i = document.createElement('input'); i.className = 'dr-ask'; i.maxLength = 60; i.placeholder = 'Type a note'; i.setAttribute('aria-label', 'Note'); i.style.left = Math.min(x, box.clientWidth - 220) + 'px'; i.style.top = y - 20 + 'px'; let over = false;
  const end = ok => { if (over) return; over = true; const s = i.value.trim(); i.remove(); if (ok && s) add({ k: 'note', c: color, p: [p], s }); pick('move'); };
  i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; i.onblur = () => end(true); wrap.append(i); i.focus(); setTimeout(() => i.focus());
}

// ─── THE TOOLBAR ─────────────────────────────────────────────
bar.innerHTML = TOOLS.map(([id, n, d]) => `<button data-dr="${id}" aria-pressed="false">${I(d)}<span>${n}</span></button>`).join('') + `<button data-dr="color"><i></i><span>Color</span></button><button data-dr="undo">${I('<path d="M4 9h10a6 6 0 010 12h-3M4 9l5-5M4 9l5 5"/>')}<span>Undo</span></button><button data-dr="del">${I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>')}<span>Delete</span></button>`;
const btn = id => bar.querySelector(`[data-dr="${id}"]`);
function pick(id) { tool = id; if (id !== 'move') { sel = -1; } if (live) hold(id !== 'move'); box.classList.toggle('drawing', id !== 'move'); buttons(); redraw(); }
let sure = 0;
function buttons() {
  TOOLS.forEach(([id]) => btn(id).setAttribute('aria-pressed', id === tool)); btn('color').querySelector('i').style.background = `var(${COLORS[color]})`;
  btn('undo').disabled = !past.some(x => x[0] === currentPair); btn('del').disabled = !list().length; btn('del').lastChild.textContent = sel >= 0 ? 'Delete' : sure ? 'Sure?' : 'Clear all';
}
function undo() { for (let i = past.length - 1; i >= 0; i--) if (past[i][0] === currentPair) { all[currentPair] = JSON.parse(past.splice(i, 1)[0][1]); break; } sel = -1; keep(); redraw(); buttons(); }
function erase() {
  if (sel >= 0) { remember(); list().splice(sel, 1); sel = -1; }
  else if (!sure) { sure = setTimeout(() => { sure = 0; buttons(); }, 2500); buttons(); return; }
  else { clearTimeout(sure); sure = 0; remember(); all[currentPair] = []; }
  keep(); redraw(); buttons();
}
bar.addEventListener('click', e => {
  const id = e.target.closest('button')?.dataset.dr; if (!id) return;
  if (id === 'color') { color = (color + 1) % COLORS.length; if (sel >= 0) { remember(); list()[sel].c = color; keep(); } redraw(); buttons(); } else if (id === 'undo') undo(); else if (id === 'del') erase(); else pick(id);
});
addEventListener('keydown', e => {
  if (!$('page-chart').classList.contains('active') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'Escape' && tool !== 'move') pick('move'); else if ((e.key === 'Delete' || e.key === 'Backspace') && sel >= 0) { e.preventDefault(); erase(); }
  else if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !bar.hidden) { e.preventDefault(); undo(); }
});
function show(on) { bar.hidden = !on; $('ct-draw').setAttribute('aria-pressed', on); wrap.classList.toggle('dr-on', on); if (!on) pick('move'); else buttons(); }
$('ct-draw').onclick = () => { if (bar.hidden) dispatchEvent(new Event('tf-live')); show(bar.hidden); };

// ─── FULL SCREEN ─────────────────────────────────────────────
// iPhones have no full screen for web pages, so the chart also covers the page by itself
function full(on) {
  document.body.classList.toggle('ct-full', on); $('ct-fs').setAttribute('aria-pressed', on); $('ct-fs').lastChild.textContent = on ? 'Exit' : 'Full screen';
  const r = document.documentElement; if (on && r.requestFullscreen) r.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (on) show(true); if (!on) $('page-chart').scrollTop = 0;
}
$('ct-fs').onclick = () => full(!document.body.classList.contains('ct-full'));
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('ct-full')) full(false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('ct-full') && !document.fullscreenElement && tool === 'move' && !document.querySelector('dialog[open]')) full(false); });

// Every new chart gets the drawings for its market
function attach() { if (!window.liveChart || live === window.liveChart) return; live = window.liveChart; layer = new Layer(); live.series.attachPrimitive(layer); act = null; sel = -1; times = []; pick(tool); }
addEventListener('tf-chart', attach); attach();

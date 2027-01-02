// Small SVG charts shared by the home page, scanners and "How it works".
// Colours come from the CSS tokens in ui.css, so they follow the theme.

export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function fmt(v, dec) {
  if (v == null || !isFinite(v)) return '–';
  const d = dec ?? (v >= 1000 ? 2 : v >= 20 ? 2 : v >= 1 ? 4 : 5);
  return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export const pct = v => v == null || !isFinite(v) ? '–' : (Math.abs(v) < .005 ? '' : v > 0 ? '+' : '−') + Math.abs(v).toFixed(2) + '%';
export const dirClass = v => v == null || Math.abs(v) < .005 ? '' : v > 0 ? 'tf-up' : 'tf-down';
// A timeframe only leans when its score is clear of the middle. Every page uses this one rule.
export const lean = v => v > .25 ? 'up' : v < -.25 ? 'down' : '';

export function sparkline(values, { w = 120, h = 34, label = '', area = false } = {}) {
  const v = values.filter(x => x != null);
  if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = v.map((x, i) => (i / (v.length - 1) * w).toFixed(1) + ',' + (h - 2 - (x - lo) / span * (h - 4)).toFixed(1));
  const up = v[v.length - 1] >= v[0];
  return `<svg class="tf-spark ${up ? 'tf-up' : 'tf-down'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" ` +
    (label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"') +
    `>${area ? `<polygon points="0,${h} ${pts.join(' ')} ${w},${h}"/>` : ''}<polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}

// Candles with the plan's entry, target and stop drawn where they really are.
export function candles(d, { w = 760, h = 380, bars = 60, plan = null, dec, label = '', levels = true } = {}) {
  const n = Math.min(bars, d.c.length), s = d.c.length - n;
  const o = d.o.slice(s), hi = d.h.slice(s), lo = d.l.slice(s), c = d.c.slice(s);
  const marks = plan ? [plan.tp, plan.sl, plan.entry] : [];
  let top = Math.max(...hi, ...marks), bot = Math.min(...lo, ...marks);
  const pad = (top - bot) * 0.06 || 1; top += pad; bot -= pad;
  const right = plan && levels ? 118 : 0, pw = w - right;
  const y = v => (top - v) / (top - bot) * h;
  const step = pw / n, bw = Math.max(1.5, step * 0.62);
  let out = '';

  if (plan) {
    const band = (a, b, cls) => `<rect class="${cls}" x="${(pw * 0.72).toFixed(1)}" width="${(pw * 0.28).toFixed(1)}" y="${Math.min(y(a), y(b)).toFixed(1)}" height="${Math.abs(y(a) - y(b)).toFixed(1)}"/>`;
    out += band(plan.entry, plan.tp, 'tf-band-win') + band(plan.entry, plan.sl, 'tf-band-loss');
  }
  for (let i = 0; i < n; i++) {
    const x = i * step + step / 2, up = c[i] >= o[i];
    const yo = y(o[i]), yc = y(c[i]);
    out += `<g class="${up ? 'tf-c-up' : 'tf-c-down'}"><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y(hi[i]).toFixed(1)}" y2="${y(lo[i]).toFixed(1)}"/>` +
      `<rect x="${(x - bw / 2).toFixed(1)}" y="${Math.min(yo, yc).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(yo - yc)).toFixed(1)}"/></g>`;
  }
  if (plan && levels) {
    // Keep the three labels from sitting on top of each other.
    const ls = [['Target', plan.tp, 'win'], ['Price', plan.entry, 'entry'], ['Stop', plan.sl, 'loss']]
      .map(([t, v, k]) => ({ t, v, k, y: y(v), ly: y(v) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < 3; i++) if (ls[i].ly - ls[i - 1].ly < 34) ls[i].ly = ls[i - 1].ly + 34;
    const over = ls[2].ly - (h - 16);
    if (over > 0) for (const l of ls) l.ly -= over;
    for (const l of ls) {
      out += `<line class="tf-lv tf-lv-${l.k}" x1="0" x2="${pw}" y1="${l.y.toFixed(1)}" y2="${l.y.toFixed(1)}"/>` +
        `<text class="tf-lt tf-lt-${l.k}" x="${pw + 10}" y="${(l.ly - 3).toFixed(1)}">${l.t}</text>` +
        `<text class="tf-lp" x="${pw + 10}" y="${(l.ly + 13).toFixed(1)}">${fmt(l.v, dec)}</text>`;
    }
  }
  return `<svg class="tf-candles" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${out}</svg>`;
}

// Running total of a backtest, with a labelled zero line.
export function equity(curve, { w = 760, h = 240 } = {}) {
  const top = Math.max(0, ...curve), bot = Math.min(0, ...curve), span = (top - bot) || 1, pad = 14;
  const y = v => pad + (top - v) / span * (h - pad * 2);
  const pw = w - 74;
  const pts = curve.map((v, i) => (i / (curve.length - 1) * pw).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');
  const last = curve[curve.length - 1];
  return `<svg class="tf-equity" viewBox="0 0 ${w} ${h}" role="img" aria-label="Running total of the test, ending at ${last} R">` +
    `<line class="tf-zero" x1="0" x2="${pw}" y1="${y(0)}" y2="${y(0)}"/><text class="tf-lp" x="${pw + 8}" y="${y(0) + 4}">0R</text>` +
    `<polyline class="${last < 0 ? 'tf-down' : 'tf-up'}" points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<text class="tf-lp ${last < 0 ? 'tf-down' : 'tf-up'}" x="${pw + 8}" y="${y(last) + 4}">${last < 0 ? '−' : '+'}${Math.abs(Math.round(last))}R</text></svg>`;
}

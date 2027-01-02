// Green and red boxes for a bot's trades: green runs from the entry to the target, red from the entry to the stop.
// Draws on any Lightweight Charts candle series. Every box comes from a trade the bot's rules really made.
export class TradeBoxes {
  constructor(f) { this.f = f; this.items = []; this.ink = {}; this.views = [{ zOrder: () => 'bottom', renderer: () => ({ draw: t => t.useMediaCoordinateSpace(s => this.draw(s)) }) }]; }
  attached(p) { this.p = p; }
  detached() { this.p = null; }
  updateAllViews() {}
  paneViews() { return this.views; }
  // past: faded, because it happened before the bot was started
  // { name, dir, entry, stop, target, t, xt, open, now, trail, note }
  set(items, ink = this.ink) {
    if (!this.p) return; this.ink = ink;
    const d = this.p.series.data().map(b => b.time), at = t => { let a = 0, b = d.length - 1, r = -1; while (a <= b) { const m = a + b >> 1; if (d[m] <= t) { r = m; a = m + 1; } else b = m - 1; } return r; };
    this.items = items.map(x => ({ ...x, a: at(x.t), b: x.open ? null : at(x.xt) })).filter(x => d.length && (x.open || x.b >= 0)).map(x => ({ ...x, a: Math.max(0, x.a) }));
    this.p.requestUpdate();
  }
  // With no fixed target the green box only covers the profit made so far
  top(x) { if (x.target != null) return x.target; const v = x.now; return v != null && (v - x.entry) * x.dir > 0 ? v : null; }
  // Keep the whole box on screen, not only the candles
  autoscaleInfo(from, to) {
    const v = this.items.filter(x => !x.past && (x.open ? to >= x.a : x.b >= from && x.a <= to)).flatMap(x => [x.stop, this.top(x) ?? x.entry]);
    return v.length ? { priceRange: { minValue: Math.min(...v), maxValue: Math.max(...v) } } : null;
  }
  draw({ context: c, mediaSize: { width: W } }) {
    if (!this.p) return;
    const { chart, series } = this.p, ts = chart.timeScale(), X = i => ts.logicalToCoordinate(i), Y = v => series.priceToCoordinate(v), gap = X(1) - X(0), { up, down, fg } = this.ink, f = this.f;
    for (const x of this.items) {
      const x1 = X(x.a) - gap / 2, x2 = x.open ? Math.max(x1 + 150, ts.timeToCoordinate(series.dataByIndex(1e9, -1).time) + Math.max(gap * 6, 60)) : X(x.b) + gap / 2;
      if (x2 < 0 || x1 > W) continue;
      const e = Y(x.entry), s = Y(x.stop), goal = this.top(x), g = goal == null ? null : Y(goal), w = Math.max(3, x2 - x1); if (e == null || s == null) continue;
      const block = (y, color) => { c.globalAlpha = x.past ? .09 : x.open ? .28 : .18; c.fillStyle = color; c.fillRect(x1, Math.min(e, y), w, Math.abs(y - e)); c.globalAlpha = x.past ? .3 : x.open ? .95 : .55; c.fillRect(x1, y - .75, w, 1.5); };
      block(s, down); if (g != null) block(g, up);
      c.globalAlpha = x.past ? .35 : .9; c.fillStyle = fg; c.fillRect(x1, e - .75, w, 1.5);
      if (x.open && x.trail != null && Math.abs(x.trail - x.stop) > 1e-9) { const y = Y(x.trail); c.strokeStyle = down; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(x1, y); c.lineTo(x1 + w, y); c.stroke(); c.setLineDash([]); }
      c.globalAlpha = 1; c.textBaseline = 'middle'; c.textAlign = 'left';
      // Words only where they fit, so small boxes stay clean
      const say = (txt, y, far, bold) => { c.font = `${bold ? 700 : 600} 12.5px Archivo, sans-serif`; if (Math.abs(far - e) >= 22 && c.measureText(txt).width < w - 12) { const at = Math.min(Math.max(6, x1 + 7), W - c.measureText(txt).width - 6); c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = this.ink.bg; c.strokeText(txt, at, y); c.fillStyle = fg; c.fillText(txt, at, y); } };
      if (x.open) { if (g != null) say(x.target != null ? `Take profit ${f(x.target)}` : 'Profit so far', g + Math.sign(e - g) * 11, g, true); say(`Stop ${f(x.stop)}`, s + Math.sign(e - s) * 11, s, true); }
      else if (x.note && !x.past) { const far = x.won ? g ?? s : s; say(x.note, far + Math.sign(e - far) * 11, far); }
    }
    c.globalAlpha = 1;
  }
}

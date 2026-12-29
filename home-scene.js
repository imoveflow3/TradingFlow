// The night city behind the home page title. Every tower is one real hour of
// Bitcoin: its height is the price, its spire is that hour's high. Cyan hours
// closed up, violet hours closed down. Pauses when it is not on screen.
const UP = [56, 225, 255], DOWN = [139, 108, 255];
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export function startScene(canvas) {
  const g = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let W = 0, H = 0, hz = 0, city = null, data = null, seen = true, last = 0, born = 0, rise = still ? 1 : 0;
  const stars = Array.from({ length: 130 }, () => [Math.random(), Math.random(), Math.random() * 1.1 + .3, Math.random() * 6]);
  const cars = Array.from({ length: 9 }, (_, i) => ({ x: Math.random(), y: .1 + Math.random() * .75, v: (i % 2 ? 1 : -1) * (.012 + Math.random() * .02) }));

  function towers(c, d, n, maxH, alpha, seed) {
    const s = Math.max(0, d.c.length - n), o = d.o.slice(s), hi = d.h.slice(s), cl = d.c.slice(s), m = cl.length;
    const lo = Math.min(...o, ...cl), top = Math.max(...hi), y = v => (.16 + .84 * (v - lo) / (top - lo || 1)) * maxH;
    const step = W / m, bw = step * .7;
    for (let i = 0; i < m; i++) {
      const col = cl[i] >= o[i] ? UP : DOWN, x = i * step + (step - bw) / 2, h = y(Math.max(o[i], cl[i])), spire = y(hi[i]);
      const f = c.createLinearGradient(0, hz - h, 0, hz);
      f.addColorStop(0, rgba(col, .62 * alpha)); f.addColorStop(.3, rgba(col, .24 * alpha)); f.addColorStop(1, rgba(col, .07 * alpha));
      c.fillStyle = '#071127'; c.fillRect(x, hz - h, bw, h);
      c.fillStyle = f; c.fillRect(x, hz - h, bw, h);
      c.fillStyle = rgba(col, .75 * alpha); c.fillRect(x + bw / 2 - .75, hz - spire, 1.5, spire - h);
      c.shadowColor = rgba(col, 1); c.shadowBlur = 14 * alpha; c.fillStyle = rgba([225, 248, 255], alpha); c.fillRect(x, hz - h, bw, 2); c.shadowBlur = 0;
      // Lit windows
      const cols = Math.max(1, Math.floor(bw / 6)), gap = bw / cols;
      for (let r = 9, k = 0; r < h - 4; r += 8) for (let j = 0; j < cols; j++, k++)
        if (((i * 73 + k * 37 + seed) % 11) < 4) { c.fillStyle = rgba([200, 240, 255], (.16 + ((i + k) % 5) * .09) * alpha); c.fillRect(x + gap * (j + .5) - 1, hz - h + r, 2, 3); }
    }
  }

  function build() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const r = Math.min(devicePixelRatio || 1, 2, Math.max(1, 1900 / W)); // big screens: less detail, smoother motion
    canvas.width = W * r; canvas.height = H * r; g.setTransform(r, 0, 0, r, 0, 0);
    hz = H * .84; city = null;
    if (!data) return;
    city = document.createElement('canvas'); city.width = canvas.width; city.height = canvas.height;
    const c = city.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0);
    const n = Math.round(Math.max(26, Math.min(72, W / 19))), max = H * (W < 700 ? .25 : .33);
    const older = { o: data.o.slice(0, -n), h: data.h.slice(0, -n), c: data.c.slice(0, -n) };
    if (older.c.length > n) towers(c, older, Math.round(n * 1.5), max * .8, .3, 5);
    towers(c, data, n, max, 1, 0);
  }

  function draw(t) {
    if (!W) return;
    const s = t / 1000, cx = W / 2;
    g.clearRect(0, 0, W, H);
    // Sky glow and the ring of light
    const R = hz - H * .05;
    let f = g.createRadialGradient(cx, hz, 0, cx, hz, Math.max(R, W * .6) * 1.15);
    f.addColorStop(0, 'rgba(64,190,255,.42)'); f.addColorStop(.35, 'rgba(38,104,255,.24)'); f.addColorStop(.7, 'rgba(84,60,220,.09)'); f.addColorStop(1, 'rgba(5,10,23,0)');
    g.fillStyle = f; g.fillRect(0, 0, W, hz);
    for (const [x, y, z, p] of stars) { g.fillStyle = `rgba(205,232,255,${.25 + .35 * Math.abs(Math.sin(s * .6 + p))})`; g.fillRect(x * W, y * hz * .8, z, z); }
    for (const [w, a] of [[26, .035], [10, .08], [1.6, .75]]) {
      f = g.createLinearGradient(cx - R, 0, cx + R, 0);
      f.addColorStop(0, `rgba(139,108,255,${a})`); f.addColorStop(.5, `rgba(150,240,255,${a})`); f.addColorStop(1, `rgba(56,150,255,${a})`);
      g.strokeStyle = f; g.lineWidth = w; g.beginPath(); g.arc(cx, hz, R, Math.PI, 0); g.stroke();
    }
    // City, rising once on load
    if (city) {
      const e = 1 - (1 - rise) ** 3;
      g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip(); g.drawImage(city, 0, (1 - e) * H * .36, W, H); g.restore();
      g.save(); g.beginPath(); g.rect(0, hz, W, H - hz); g.clip(); g.globalAlpha = .28 * e; g.translate(0, hz * 2); g.scale(1, -1); g.drawImage(city, 0, 0, W, H); g.restore();
    }
    // Traffic between the towers
    for (const c of cars) {
      const x = (((c.x + c.v * s) % 1.2) + 1.2) % 1.2 * W - W * .1, y = hz - H * .3 * c.y, len = 42 * Math.sign(c.v);
      f = g.createLinearGradient(x - len, y, x, y); f.addColorStop(0, 'rgba(120,220,255,0)'); f.addColorStop(1, 'rgba(225,250,255,.9)');
      g.fillStyle = f; g.fillRect(Math.min(x, x - len), y, Math.abs(len), 1.4);
    }
    // Grid floor
    f = g.createLinearGradient(0, hz, 0, H); f.addColorStop(0, 'rgba(10,40,96,.55)'); f.addColorStop(1, 'rgba(5,10,23,.96)');
    g.fillStyle = f; g.fillRect(0, hz, W, H - hz);
    g.lineWidth = 1;
    for (let i = -22; i <= 22; i++) { g.strokeStyle = `rgba(70,170,255,${.34 - Math.abs(i) * .011})`; g.beginPath(); g.moveTo(cx + i * W * .035, hz); g.lineTo(cx + i * W * .17, H); g.stroke(); }
    for (let i = 0; i < 9; i++) { const z = ((i + s * .22) % 9) / 9, y = hz + (H - hz) * z ** 2.2; g.fillStyle = `rgba(80,190,255,${.08 + z * .3})`; g.fillRect(0, y, W, 1); }
    f = g.createLinearGradient(0, 0, W, 0); f.addColorStop(0, 'rgba(120,220,255,0)'); f.addColorStop(.5, 'rgba(210,248,255,1)'); f.addColorStop(1, 'rgba(120,220,255,0)');
    g.shadowColor = '#38c8ff'; g.shadowBlur = 22; g.fillStyle = f; g.fillRect(0, hz - 1, W, 2); g.shadowBlur = 0;
  }

  function frame(t) {
    requestAnimationFrame(frame);
    if (!seen || document.hidden || t - last < 32) return;
    if (data && rise < 1) { born ||= t; rise = Math.min(1, (t - born) / 1400); }
    last = t; draw(t);
  }
  new ResizeObserver(() => { build(); draw(last); }).observe(canvas);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(canvas);
  if (still) draw(0); else requestAnimationFrame(frame);
  return d => { data = d; build(); if (still) draw(0); };
}

// The night city behind the home page title. Every tower is one real hour of
// Bitcoin: its height is the price, its spire is that hour's high. Blue hours
// closed up, pink hours closed down. Glitter follows the finger or mouse.
// Pauses when it is not on screen.
const UP = [94, 210, 255], DOWN = [255, 92, 200];
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export function startScene(canvas) {
  const g = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let W = 0, H = 0, hz = 0, city = null, data = null, seen = true, last = 0, born = 0, rise = still ? 1 : 0;
  const stars = Array.from({ length: 120 }, () => [Math.random(), Math.random(), Math.random() * 1.1 + .3, Math.random() * 6]);
  // Drifting clouds of colored light: x, y, size, color, strength, speed
  const clouds = [[.14, .2, .5, [66, 72, 255], .6, .11], [.5, .42, .5, [146, 58, 255], .62, .08], [.88, .5, .5, [255, 44, 168], .62, .1], [.24, .82, .42, [255, 70, 190], .46, .13], [.58, .98, .36, [255, 158, 120], .6, .07], [.02, .72, .3, [40, 170, 255], .5, .09]];
  const beams = [[.12, -.2, [110, 150, 255]], [.36, .16, [255, 120, 220]], [.66, -.14, [170, 110, 255]], [.9, .22, [255, 130, 190]]];
  const glints = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() ** 5 * 13 + 4, p: Math.random() * 7, v: .35 + Math.random() * .9, c: Math.floor(Math.random() * 3) }));
  // Soft out-of-focus lights
  const orbs = Array.from({ length: 13 }, (_, i) => ({ x: Math.random(), y: .5 + Math.random() * .42, r: 14 + Math.random() * 44, p: Math.random() * 7, c: [[255, 120, 214], [140, 130, 255], [255, 178, 140], [110, 190, 255]][i % 4] }));
  const sparks = [];
  const haze = document.createElement('canvas'), z = haze.getContext('2d'), soft = document.createElement('canvas'), sg = soft.getContext('2d');
  // One four-point sparkle per color, drawn once and reused
  const glitter = [[255, 214, 246], [205, 214, 255], [255, 232, 206]].map(c => {
    const s = document.createElement('canvas'), q = s.getContext('2d'); s.width = s.height = 64;
    let f = q.createRadialGradient(32, 32, 0, 32, 32, 18); f.addColorStop(0, rgba(c, .9)); f.addColorStop(.25, rgba(c, .3)); f.addColorStop(1, rgba(c, 0));
    q.fillStyle = f; q.fillRect(0, 0, 64, 64); q.fillStyle = rgba(c, .95);
    q.beginPath(); q.moveTo(32, 0); q.quadraticCurveTo(32.6, 31.4, 64, 32); q.quadraticCurveTo(32.6, 32.6, 32, 64); q.quadraticCurveTo(31.4, 32.6, 0, 32); q.quadraticCurveTo(31.4, 31.4, 32, 0); q.fill();
    return s;
  });
  const cars = Array.from({ length: 9 }, (_, i) => ({ x: Math.random(), y: .1 + Math.random() * .75, v: (i % 2 ? 1 : -1) * (.012 + Math.random() * .02) }));

  function towers(c, d, n, maxH, alpha, seed) {
    const s = Math.max(0, d.c.length - n), o = d.o.slice(s), hi = d.h.slice(s), cl = d.c.slice(s), m = cl.length;
    const lo = Math.min(...o, ...cl), top = Math.max(...hi), y = v => (.16 + .84 * (v - lo) / (top - lo || 1)) * maxH;
    const step = W / m, bw = step * .7;
    for (let i = 0; i < m; i++) {
      const col = cl[i] >= o[i] ? UP : DOWN, x = i * step + (step - bw) / 2, h = y(Math.max(o[i], cl[i])), spire = y(hi[i]);
      const f = c.createLinearGradient(0, hz - h, 0, hz);
      f.addColorStop(0, rgba(col, .62 * alpha)); f.addColorStop(.3, rgba(col, .24 * alpha)); f.addColorStop(1, rgba(col, .07 * alpha));
      c.fillStyle = '#0d0727'; c.fillRect(x, hz - h, bw, h);
      c.fillStyle = f; c.fillRect(x, hz - h, bw, h);
      c.fillStyle = rgba(col, .75 * alpha); c.fillRect(x + bw / 2 - .75, hz - spire, 1.5, spire - h);
      c.shadowColor = rgba(col, 1); c.shadowBlur = 14 * alpha; c.fillStyle = rgba([255, 240, 252], alpha); c.fillRect(x, hz - h, bw, 2); c.shadowBlur = 0;
      // Lit windows
      const cols = Math.max(1, Math.floor(bw / 6)), gap = bw / cols;
      for (let r = 9, k = 0; r < h - 4; r += 8) for (let j = 0; j < cols; j++, k++)
        if (((i * 73 + k * 37 + seed) % 11) < 4) { c.fillStyle = rgba([255, 222, 244], (.16 + ((i + k) % 5) * .09) * alpha); c.fillRect(x + gap * (j + .5) - 1, hz - h + r, 2, 3); }
    }
  }

  function build() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const r = Math.min(devicePixelRatio || 1, 2, Math.max(1, 1900 / W)); // big screens: less detail, smoother motion
    canvas.width = W * r; canvas.height = H * r; g.setTransform(r, 0, 0, r, 0, 0);
    hz = H * .84; city = null;
    haze.width = Math.ceil(W / 5); haze.height = Math.ceil(hz / 5); soft.width = Math.ceil(W / 18); soft.height = Math.ceil(hz / 18);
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
    // Colored haze and light beams, painted tiny and stretched so they stay soft and cheap
    const w = haze.width, h = haze.height, R = hz - H * .05;
    z.globalCompositeOperation = 'source-over'; z.fillStyle = '#0a0619'; z.fillRect(0, 0, w, h); z.globalCompositeOperation = 'screen';
    let f;
    for (const [x, y, q, c, a, v] of clouds) {
      const px = (x + Math.sin(s * v + y * 9) * .09) * w, py = (y + Math.cos(s * v * 1.3 + x * 7) * .07) * h, pr = q * Math.max(w, h) * (1 + Math.sin(s * v * 2 + x * 5) * .1);
      f = z.createRadialGradient(px, py, 0, px, py, pr); f.addColorStop(0, rgba(c, a)); f.addColorStop(.45, rgba(c, a * .36)); f.addColorStop(1, rgba(c, 0));
      z.fillStyle = f; z.fillRect(0, 0, w, h);
    }
    for (const [x, lean, c] of beams) {
      const a = lean + Math.sin(s * .16 + x * 9) * .2, bx = x * w, tx = bx + Math.sin(a) * h * 1.3, wide = w * .05 + 4;
      f = z.createLinearGradient(bx, h, tx, 0); f.addColorStop(0, rgba(c, .07)); f.addColorStop(.75, rgba(c, .016)); f.addColorStop(1, rgba(c, 0));
      z.fillStyle = f;
      for (let i = 1; i <= 9; i++) { const k = wide * i / 4.5; z.beginPath(); z.moveTo(bx - k * .16, h); z.lineTo(tx - k, 0); z.lineTo(tx + k, 0); z.lineTo(bx + k * .16, h); z.fill(); } // nested, so the edges feather
    }
    // Shrinking first averages out the grain the stretch would show
    sg.imageSmoothingQuality = g.imageSmoothingQuality = 'high'; sg.drawImage(haze, 0, 0, soft.width, soft.height); g.drawImage(soft, 0, 0, W, hz);
    f = g.createLinearGradient(0, 0, 0, hz * .5); f.addColorStop(0, 'rgba(10,6,25,.82)'); f.addColorStop(1, 'rgba(10,6,25,0)'); g.fillStyle = f; g.fillRect(0, 0, W, hz * .5);
    for (const [x, y, q, p] of stars) { g.fillStyle = `rgba(255,232,250,${.25 + .4 * Math.abs(Math.sin(s * .6 + p))})`; g.fillRect(x * W, y * hz * .8, q, q); }
    for (const o of orbs) {
      const x = (o.x + Math.sin(s * .07 + o.p) * .05) * W, y = (o.y + Math.cos(s * .09 + o.p) * .04) * hz, a = .1 + .08 * Math.sin(s * .5 + o.p);
      f = g.createRadialGradient(x, y, 0, x, y, o.r); f.addColorStop(0, rgba(o.c, a)); f.addColorStop(.82, rgba(o.c, a * 1.25)); f.addColorStop(1, rgba(o.c, 0));
      g.fillStyle = f; g.fillRect(x - o.r, y - o.r, o.r * 2, o.r * 2);
    }
    // The halo
    for (const [lw, a] of [[46, .035], [20, .07], [7, .16], [1.8, .95]]) {
      f = g.createLinearGradient(cx - R, hz, cx + R, hz - R);
      f.addColorStop(0, `rgba(110,170,255,${a})`); f.addColorStop(.4, `rgba(190,150,255,${a})`); f.addColorStop(.7, `rgba(255,190,240,${a})`); f.addColorStop(1, `rgba(255,96,190,${a})`);
      g.strokeStyle = f; g.lineWidth = lw; g.beginPath(); g.arc(cx, hz, R, Math.PI, 0); g.stroke();
    }
    // City, rising once on load
    if (city) {
      const e = 1 - (1 - rise) ** 3;
      g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip(); g.drawImage(city, 0, (1 - e) * H * .36, W, H); g.restore();
      g.save(); g.beginPath(); g.rect(0, hz, W, H - hz); g.clip(); g.globalAlpha = .42 * e; g.translate(0, hz * 2); g.scale(1, -1); g.drawImage(city, 0, 0, W, H); g.restore();
    }
    // Warm mist where the city meets the floor
    f = g.createLinearGradient(0, hz - H * .2, 0, hz); f.addColorStop(0, 'rgba(255,90,190,0)'); f.addColorStop(1, 'rgba(255,120,190,.34)'); g.fillStyle = f; g.fillRect(0, hz - H * .2, W, H * .2);
    // Traffic between the towers
    for (const c of cars) {
      const x = (((c.x + c.v * s) % 1.2) + 1.2) % 1.2 * W - W * .1, y = hz - H * .3 * c.y, len = 42 * Math.sign(c.v);
      f = g.createLinearGradient(x - len, y, x, y); f.addColorStop(0, 'rgba(255,170,230,0)'); f.addColorStop(1, 'rgba(255,240,252,.9)');
      g.fillStyle = f; g.fillRect(Math.min(x, x - len), y, Math.abs(len), 1.4);
    }
    // Grid floor
    f = g.createLinearGradient(0, hz, 0, H); f.addColorStop(0, 'rgba(150,34,150,.5)'); f.addColorStop(.5, 'rgba(48,18,104,.72)'); f.addColorStop(1, 'rgba(10,6,25,.97)');
    g.fillStyle = f; g.fillRect(0, hz, W, H - hz);
    g.lineWidth = 1;
    for (let i = -22; i <= 22; i++) { g.strokeStyle = `rgba(226,140,255,${.34 - Math.abs(i) * .011})`; g.beginPath(); g.moveTo(cx + i * W * .035, hz); g.lineTo(cx + i * W * .17, H); g.stroke(); }
    for (let i = 0; i < 9; i++) { const z = ((i + s * .22) % 9) / 9, y = hz + (H - hz) * z ** 2.2; g.fillStyle = `rgba(255,150,230,${.08 + z * .3})`; g.fillRect(0, y, W, 1); }
    f = g.createLinearGradient(0, 0, W, 0); f.addColorStop(0, 'rgba(120,180,255,.1)'); f.addColorStop(.5, 'rgba(255,240,250,1)'); f.addColorStop(1, 'rgba(255,110,200,.1)');
    g.shadowColor = '#ff7ad0'; g.shadowBlur = 26; g.fillStyle = f; g.fillRect(0, hz - 1, W, 2); g.shadowBlur = 0;
    // Glitter
    g.globalCompositeOperation = 'lighter';
    for (const q of glints) {
      const a = Math.max(0, Math.sin(s * q.v + q.p)) ** 3, y = ((q.y + s * .006 * q.v) % 1) * hz * .97; if (a < .02 || (Math.abs(q.x * W - cx) < 290 && y < hz * .56 && y > hz * .22)) continue; // keep the words clear
      g.globalAlpha = a; g.drawImage(glitter[q.c], q.x * W - q.z / 2, y - q.z / 2, q.z, q.z);
    }
    for (let i = sparks.length; i--;) {
      const q = sparks[i], age = (t - q.t) / q.life; if (age >= 1) { sparks.splice(i, 1); continue; }
      const d = (t - q.t) / 1000, k = q.z * (1 - age * .5); g.globalAlpha = (1 - age) * (.55 + .45 * Math.sin(d * 22 + q.z));
      g.drawImage(glitter[q.c], q.x + q.vx * d - k / 2, q.y + q.vy * d + 34 * d * d - k / 2, k, k);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  function frame(t) {
    requestAnimationFrame(frame);
    if (!seen || document.hidden || t - last < 32) return;
    if (data && rise < 1) { born ||= t; rise = Math.min(1, (t - born) / 1400); }
    last = t; draw(t);
  }
  function sprinkle(e, n) {
    const b = canvas.getBoundingClientRect(), t = performance.now();
    for (let i = 0; i < n && sparks.length < 140; i++) { const a = Math.random() * 6.3, v = 10 + Math.random() * 46; sparks.push({ x: e.clientX - b.left, y: e.clientY - b.top, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 12, z: 4 + Math.random() ** 2 * 13, c: i % 3, t, life: 700 + Math.random() * 900 }); }
  }
  if (!still) {
    canvas.parentElement.addEventListener('pointermove', e => sprinkle(e, 2), { passive: true });
    canvas.parentElement.addEventListener('pointerdown', e => sprinkle(e, 26), { passive: true });
  }
  new ResizeObserver(() => { build(); draw(last); }).observe(canvas);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(canvas);
  if (still) draw(0); else requestAnimationFrame(frame);
  return d => { data = d; build(); if (still) draw(0); };
}

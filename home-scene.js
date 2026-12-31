// The home page flight. It opens on the chase (chase.js), then the camera lifts off over
// two market ranges, and after dark the last range turns into the chart it always was. Each market has its own sky. Every ridge is six months of real daily prices.
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = k => k * k * (3 - 2 * k);
const span = (p, a, b) => ease(clamp((p - a) / (b - a)));
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mixc = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const hex = s => s.split(' ').map(h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)));

const STOPS = [0, .3, .58, .8, 1];
// One world per stop on the flight. sky: top to horizon. land: far to near.
const WORLDS = [
  ['08305f 0f6b96 3dbcbf ffd59a fff0c9', 'a5e6d8 5fc3c8 2f93b3 186a94 0f456f 08294a'],   // opening: lagoon
  ['451703 a8440a f0820f ffb545 ffe9b8', 'ffc27a f79a3c d8701c a14a10 662c0a 331404'],   // Bitcoin: its orange
  ['4a2c03 98650a dfa31f ffd651 fff4c0', 'ffe28a edc04a c8942a 94681a 5f410f 302006'],   // Gold: bullion
].map(w => w.map(hex)), LEGS = WORLDS.length - 1;
// What the sun turns into over each world: symbol, light edge, dark edge, ink
const COINS = [null, ['₿', 'ffc46b', 'f7820a', '7a3500'], ['Au', 'fff0a8', 'eeb01c', '7a5000']].map(c => c && [c[0], ...c.slice(1).map(h => hex(h)[0])]);
const NIGHT = hex('030b1c 05142e 0a2342 0e3454 154a66');
const DARK = [5, 17, 36];

// Mixes two colours without the grey middle you get between opposites
function blend(a, b, k) {
  const c = mixc(a, b, k), mid = (c[0] + c[1] + c[2]) / 3, v = 1 + 2.8 * k * (1 - k);
  return c.map(n => clamp(mid + (n - mid) * v, 0, 255));
}
// Which two worlds the camera is between, and how far. A new one rises from the horizon.
function world(p) {
  const x = p < .18 ? span(p, .06, .17) : 1 + Math.min(LEGS - 1, camera(p)), i = p < .18 ? 0 : Math.min(LEGS - 1, Math.floor(x)), t = p < .18 ? x : ease(clamp((x - i - .15) / .7));
  return { i, t, sky: WORLDS[i][0].map((c, k) => blend(c, WORLDS[i + 1][0][k], p < .18 ? x : clamp(t * 1.7 - (4 - k) * .175))) };
}

function sprite(size, paint) {
  const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size); return c;
}
const puff = sprite(256, (g, z) => { const f = g.createRadialGradient(z / 2, z / 2, 0, z / 2, z / 2, z / 2); f.addColorStop(0, 'rgba(255,246,238,1)'); f.addColorStop(.5, 'rgba(255,242,234,.38)'); f.addColorStop(1, 'rgba(255,240,232,0)'); g.fillStyle = f; g.fillRect(0, 0, z, z); });
// Glitter takes the color of the market you are over
const SPARKS = [[[190, 255, 240], [205, 226, 255], [255, 230, 180]], ...COINS.slice(1).map(c => [c[1], mixc(c[2], [255, 255, 255], .35), [255, 244, 214]])].map(set => set.map(c => sprite(64, (q) => { const f = q.createRadialGradient(32, 32, 0, 32, 32, 18); f.addColorStop(0, rgba(c, .9)); f.addColorStop(.25, rgba(c, .3)); f.addColorStop(1, rgba(c, 0)); q.fillStyle = f; q.fillRect(0, 0, 64, 64); q.fillStyle = rgba(c, .95); q.beginPath(); q.moveTo(32, 0); q.quadraticCurveTo(32.6, 31.4, 64, 32); q.quadraticCurveTo(32.6, 32.6, 32, 64); q.quadraticCurveTo(31.4, 32.6, 0, 32); q.quadraticCurveTo(31.4, 31.4, 32, 0); q.fill(); })));

const curtain = [['80,120,255', '60,240,190'], ['170,90,255', '70,220,240']].map(([top, low]) => sprite(256, (g, z) => { const f = g.createLinearGradient(0, 0, 0, z); f.addColorStop(0, `rgba(${top},0)`); f.addColorStop(.45, `rgba(${top},.45)`); f.addColorStop(.78, `rgba(${low},.9)`); f.addColorStop(1, `rgba(${low},0)`); g.fillStyle = f; g.fillRect(0, 0, z, z); }));
const clouds = Array.from({ length: 16 }, () => ({ x: Math.random(), y: .4 + Math.random() * .25, w: .12 + Math.random() * .22, v: .002 + Math.random() * .004, a: .16 + Math.random() * .22 }));
const stars = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random() ** 1.4 * .8, r: .5 + Math.random() ** 3 * 1.5, p: Math.random() * 7 }));

function star(g, x, y, r) {
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, k = i % 2 ? r * .42 : r; g.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k); } g.fill();
}
function sky(g, W, H, s, p, lean) {
  const night = span(p, .69, .84), base = world(p).sky, cols = base.map((c, i) => mixc(c, NIGHT[i], night));
  let f = g.createLinearGradient(0, 0, 0, H);
  STOPS.forEach((k, i) => f.addColorStop(k * .8, rgba(cols[i]))); f.addColorStop(1, rgba(cols[4]));
  g.fillStyle = f; g.fillRect(0, 0, W, H);

  if (night > .02) {
    g.fillStyle = '#fff';
    for (const q of stars) { g.globalAlpha = night * (.45 + .45 * Math.sin(s * .8 + q.p)); g.beginPath(); g.arc(q.x * W, q.y * H, q.r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
  // Up to mid morning, then all the way down
  const up = span(p, .04, .17), set = span(p, .69, .82), wide = W > 768;
  const cx = W / 2 - lean * 16 + up * W * (wide ? .2 : 0), cy = H * (.665 - up * (wide ? .335 : .235) + set * .95), r = Math.min(W * .3, H * .2) * (1 + up * (wide ? .12 : -.08));
  // It flips like a coin on the way from one market to the next
  const now = world(p), turn = now.i + now.t, coin = COINS[Math.round(turn)], face = Math.max(.03, Math.abs(Math.cos(turn * Math.PI)));
  if (cy - r < H) {
    f = g.createRadialGradient(cx, cy, r * .4, cx, cy, r * 3.4);
    f.addColorStop(0, 'rgba(255,240,205,.85)'); f.addColorStop(.35, 'rgba(255,214,170,.34)'); f.addColorStop(1, 'rgba(255,200,170,0)');
    g.globalAlpha = 1 - night; g.fillStyle = f; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    if (coin) { f = g.createLinearGradient(-r, -r, r, r); f.addColorStop(0, rgba(coin[1])); f.addColorStop(1, rgba(coin[2])); }
    else { f = g.createLinearGradient(0, -r, 0, r); f.addColorStop(0, rgba([255, 246, 218])); f.addColorStop(1, rgba(mixc(base[3], [255, 120, 90], .28))); }
    g.save(); g.translate(cx, cy); g.scale(face, 1);
    g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    if (coin) {
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = r * .035; g.beginPath(); g.arc(0, 0, r * .97, 0, 7); g.stroke();
      g.fillStyle = g.strokeStyle = rgba(coin[3], .95); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      if (coin[0] === '€') for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; star(g, Math.sin(a) * r * .8, -Math.cos(a) * r * .8, r * .085); }
      else { g.lineWidth = r * .02; g.beginPath(); g.arc(0, 0, r * .84, 0, 7); g.stroke(); }
      g.font = `800 ${r * (coin[0].length > 1 ? .86 : 1.12)}px Archivo, system-ui, sans-serif`;
      const m = g.measureText(coin[0]); g.fillText(coin[0], 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      g.textBaseline = 'alphabetic';
    }
    g.restore();
  }
  for (const c of clouds) {
    const w = c.w * W + 60, x = ((c.x + c.v * s) % 1.4 - .2) * W, y = (c.y - .5) * H * (1 + p * .8) + H * (.5 - p * .06);
    g.globalAlpha = c.a * (1 - night * .85); g.drawImage(puff, x - w, y - w * .13, w * 2, w * .26);
  }
  g.globalAlpha = 1;
  // Northern lights for the last stop
  if (night > .3) {
    const o = (night - .3) / .7, w = Math.max(3, Math.ceil(W / 220)); g.globalCompositeOperation = 'lighter';
    for (let c = 0; c < 2; c++) for (let x = 0; x < W; x += w) {
      const u = x / W * 6.3, wave = Math.sin(u * (.8 + c * .3) + s * .16 + c * 2) * .5 + Math.sin(u * 2.1 - s * .11 + c) * .25, tall = H * (.36 + .12 * Math.sin(u * 3.3 + s * .3 + c * 4));
      g.globalAlpha = o * (.3 + .2 * Math.sin(u * 1.7 + s * .22 + c * 3)) * (c ? .8 : 1);
      g.drawImage(curtain[c], x, H * (.34 + c * .08 + wave * .13) - tall * .72, w, tall);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}

// Camera position in ranges, slowing down over each one so it can be read
const camera = p => { const x = clamp((p - .18) / .62) * LEGS; return x - .11 * Math.sin(x * Math.PI * 2); };

function land(g, W, H, rows, p, lean, rise = 1) {
  if (!rows.length) return;
  const cam = camera(p), night = span(p, .69, .86), now = world(p), LAND = WORLDS[now.i][1].map((c, k) => blend(c, WORLDS[now.i + 1][1][k], now.t)), glow = mixc(now.sky[3], [90, 240, 215], night), end = span(p, .8, .93), n = rows.length;
  const phone = W < 769;
  for (let i = 0; i < n; i++) {
    const near = n - 1 - i, d = near + 1 - cam, last = i === 0, v = rows[i].v;
    if (d < .42) continue;
    const lift = d < 1 ? (1 - d) ** 2 * 1.6 : 0, far = clamp(near / 5), z = (near + 1) / d;
    let base = H * (.7 + .28 / d + lift), tall = H * (.1 + far * .06) * z ** .55, wide = (W + 120) * (1 + (z - 1) * .16), left = (W - wide) / 2 - lean * (8 + 60 / Math.max(d, .8));
    if (last) { base = mix(base, H * (phone ? .84 : .86), end); tall = mix(tall, H * (phone ? .3 : .4), end); const w = phone ? W - 40 : Math.min(W - 160, 1232); wide = mix(wide, w, end); left = mix(left, (W - w) / 2, end); }
    base += (1 - rise) * H * (.32 + i * .05);
    const X = j => left + j / (v.length - 1) * wide, Y = k => base - k * tall;
    const k = clamp(6 - d, 0, 5), a = Math.floor(k), day = mixc(LAND[a], LAND[Math.min(5, a + 1)], k - a);
    const body = mixc(day, DARK, night * .86), haze = mixc(mixc(day, LAND[Math.max(0, a - 1)], .5), DARK, night * .9);
    g.beginPath(); g.moveTo(Math.min(0, X(0)), H); g.lineTo(Math.min(0, X(0)), Y(v[0]));
    for (let j = 0; j < v.length; j++) g.lineTo(X(j), Y(v[j]));
    g.lineTo(Math.max(W, X(v.length - 1)), Y(v.at(-1))); g.lineTo(Math.max(W, X(v.length - 1)), H);
    const f = g.createLinearGradient(0, base - tall, 0, base + H * .12);
    f.addColorStop(0, rgba(body, last ? 1 - end : 1)); f.addColorStop(1, rgba(haze, last ? 1 - end * .4 : 1)); g.fillStyle = f; g.fill();
    if (last && end > 0) {
      const u = g.createLinearGradient(0, base - tall, 0, base); u.addColorStop(0, `rgba(80,240,210,${.34 * end})`); u.addColorStop(1, 'rgba(40,130,255,0)');
      g.beginPath(); g.moveTo(X(0), base); v.forEach((q, j) => g.lineTo(X(j), Y(q))); g.lineTo(X(v.length - 1), base); g.fillStyle = u; g.fill();
    }
    g.beginPath(); v.forEach((q, j) => j ? g.lineTo(X(j), Y(q)) : g.moveTo(X(j), Y(q)));
    const front = clamp(1.6 - Math.abs(d - 1) * 2) * clamp(cam * 3); g.lineJoin = 'round';
    if (front > 0 || (last && end)) { g.strokeStyle = rgba(glow, .34 * Math.max(front, last ? end : 0)); g.lineWidth = 9; g.stroke(); }
    g.strokeStyle = `rgba(255,250,240,${mix(.38 + .37 * far, 1, Math.max(front, last ? end : 0))})`; g.lineWidth = 1.4 + 1.2 * Math.max(front, last ? end : 0); g.stroke();
    if (last && end > .5) {
      const o = (end - .5) * 2, { lo, hi, fmt } = rows[i], hiAt = v.indexOf(1), loAt = v.indexOf(0);
      g.globalAlpha = o; g.fillStyle = '#fff'; g.font = '600 15px Archivo, sans-serif';
      const say = (t, j, y) => { g.textAlign = X(j) > W - 90 ? 'right' : X(j) < 90 ? 'left' : 'center'; g.fillText(t, clamp(X(j), 12, W - 12), y); };
      say('High ' + fmt(hi), hiAt, Y(1) - 14); say('Low ' + fmt(lo), loAt, Y(0) + 24);
      const x = X(v.length - 1), y = Y(v.at(-1)); g.drawImage(puff, x - 26, y - 26, 52, 52); g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.globalAlpha = 1;
    }
    // Mist lying between this range and the next, passing the camera as you do
    if (near > 0 || !last) for (let q = 0; q < 3; q++) { const m = d - .5; if (m < .3) break; const w = W * (.3 + q * .08) / Math.max(m, .5) ** .5, x = W * ((q * .37 + i * .21) % 1) + (W * ((q * .37 + i * .21) % 1) - W / 2) * (1 / m - 1 / (near + .5)), y = H * (.7 + .26 / m); g.globalAlpha = .2 * (1 - night) * clamp((m - .3) * 3); g.drawImage(puff, x - w, y - w * .14, w * 2, w * .28); }
    g.globalAlpha = 1;
  }
  const f = g.createLinearGradient(0, H * .84, 0, H); f.addColorStop(0, 'rgba(4,16,31,0)'); f.addColorStop(1, 'rgba(4,16,31,.94)'); g.fillStyle = f; g.fillRect(0, H * .84, W, H * .16);
}

function fit(cv) {
  const W = cv.clientWidth, H = cv.clientHeight, r = Math.min(devicePixelRatio || 1, 2, Math.max(1, 1900 / W)), g = cv.getContext('2d');
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
  g.setTransform(r, 0, 0, r, 0, 0); return [g, W, H];
}

// Pointer glitter: twinkles in the air, bursts from the mouse or a finger
function glitter(hero, cv) {
  const air = Array.from({ length: 80 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() ** 5 * 13 + 4, p: Math.random() * 7, v: .35 + Math.random() * .9, c: Math.random() * 3 | 0 })), burst = [];
  const add = (e, n) => { const b = cv.getBoundingClientRect(), t = performance.now() / 1000; for (let i = 0; i < n && burst.length < 160; i++) { const a = Math.random() * 6.3, v = 10 + Math.random() * 50; burst.push({ x: e.clientX - b.left, y: e.clientY - b.top, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 12, z: 4 + Math.random() ** 2 * 14, c: i % 3, t, life: .7 + Math.random() * .9 }); } };
  if (!still) { hero.addEventListener('pointermove', e => add(e, 2), { passive: true }); hero.addEventListener('pointerdown', e => add(e, 26), { passive: true }); }
  return (s, p) => {
    const [g, W, H] = fit(cv), at = world(p), sparks = SPARKS[p > .74 ? 0 : Math.round(at.i + at.t)]; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    for (const q of air) { const a = Math.max(0, Math.sin(s * q.v + q.p)) ** 3; if (a < .02 || q.y > .9 || (p > .8 && q.y > .06) || (q.y > .06 && q.y < .5 && (W < 769 || (p < .15 ? Math.abs(q.x - .5) < .28 : q.x < .5)))) continue; g.globalAlpha = a * .9; g.drawImage(sparks[q.c], q.x * W - q.z / 2, q.y * H - q.z / 2, q.z, q.z); }
    const now = performance.now() / 1000;
    for (let i = burst.length; i--;) { const q = burst[i], d = now - q.t, k = d / q.life; if (k >= 1) { burst.splice(i, 1); continue; } const z = q.z * (1 - k * .5); g.globalAlpha = Math.max(0, (1 - k) * (.55 + .45 * Math.sin(d * 22 + q.z))); g.drawImage(sparks[q.c], q.x + q.vx * d - z / 2, q.y + q.vy * d + 34 * d * d - z / 2, z, z); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return burst.length > 0;
  };
}

/** track: the tall section. Returns a function that takes the ranges, far to near. */
export function startScene(track, closing) {
  const $ = s => track.querySelector(s), back = $('.s-sky'), front = $('.s-land'), stage = $('.s-stage');
  const title = $('h1'), copy = $('.s-copy'), cap = $('.s-cap'), fin = $('.s-fin'), labels = [...track.querySelectorAll('.s-mk')], shine = glitter(stage, $('.s-glit')), box = $('.s-chase');
  let chase = null;
  let rows = [], born = 0, p = 0, mx = 0, lean = 0, drawn = 0, dirty = true;
  const goal = () => { if (still) return 0; const room = track.offsetHeight - stage.offsetHeight; return room < 9 ? 0 : clamp((stage.getBoundingClientRect().top - track.getBoundingClientRect().top) / room); };
  const show = (el, o) => { el.style.opacity = o.toFixed(3); el.style.visibility = o < .02 ? 'hidden' : 'visible'; };

  function paint(s) {
    let [g, W, H] = fit(back); sky(g, W, H, s, p, lean);
    [g, W, H] = fit(front); g.clearRect(0, 0, W, H); const rise = still ? 1 : 1 - (1 - clamp((performance.now() - born) / 1300)) ** 3; land(g, W, H, rows, p, lean, rise); if (rise < 1) dirty = true;
    if (still) return;
    const sink = span(p, .02, .15);
    title.style.transform = `translateY(${(-sink * H * .2).toFixed(1)}px)`; show(title, 1 - span(p, .06, .13));
    if (chase) { box.style.transform = `translateY(${(sink * H * .9).toFixed(1)}px)`; chase.away(sink); chase.show(near && sink < .99); box.style.visibility = sink < .99 ? 'visible' : 'hidden'; }
    show(copy, 1 - span(p, .004, .036)); show(cap, 1 - span(p, .1, .15));
    const cam = camera(p);
    labels.forEach((el, k) => { const o = p < .1 ? 0 : clamp(1.75 - Math.abs(cam - k) * 3.7) * span(p, .13, .17) * (k >= LEGS ? 0 : 1); show(el, o); el.style.transform = `translateY(${((k - cam) * 46).toFixed(1)}px)`; });
    show(fin, span(p, .89, .95));
  }
  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden || !stage.clientWidth) return;
    const b = stage.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) return;
    const to = goal(), move = Math.abs(to - p) > .0002;
    if (!move && !dirty && t - drawn < 32) return;
    const dt = Math.min(64, t - drawn); drawn = t; dirty = false;
    p = move ? mix(p, to, 1 - Math.exp(-dt / 95)) : to; lean += (mx - lean) * .06;
    paint(t / 1000); shine(t / 1000, p);
  }
  function close() { if (!closing?.clientWidth) return; const [g, W, H] = fit(closing); sky(g, W, H, 0, 0, 0); land(g, W, H, rows, 0, 0); }
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mx = e.clientX / innerWidth - .5; }, { passive: true });
  new ResizeObserver(() => { dirty = true; if (still) paint(0); close(); }).observe(stage);
  let near = true; new IntersectionObserver(([e]) => { near = e.isIntersecting; chase?.show(near && span(p, .02, .15) < .99); }).observe(stage);
  p = goal(); paint(0); if (!still) requestAnimationFrame(frame);
  return { ranges: r => { rows = r; born = performance.now(); dirty = true; if (still) paint(0); close(); }, chase: c => { chase = c; box.classList.add('on'); dirty = true; } };
}

// The glitter over the opening chase. The chase itself is chase.js.
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

function sprite(size, paint) {
  const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size); return c;
}
const SPARKS = [[190, 255, 240], [205, 226, 255], [255, 230, 180]].map(c => sprite(64, (q) => { const f = q.createRadialGradient(32, 32, 0, 32, 32, 18); f.addColorStop(0, rgba(c, .9)); f.addColorStop(.25, rgba(c, .3)); f.addColorStop(1, rgba(c, 0)); q.fillStyle = f; q.fillRect(0, 0, 64, 64); q.fillStyle = rgba(c, .95); q.beginPath(); q.moveTo(32, 0); q.quadraticCurveTo(32.6, 31.4, 64, 32); q.quadraticCurveTo(32.6, 32.6, 32, 64); q.quadraticCurveTo(31.4, 32.6, 0, 32); q.quadraticCurveTo(31.4, 31.4, 32, 0); q.fill(); }));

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
  return s => {
    const [g, W, H] = fit(cv); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    for (const q of air) { const a = Math.max(0, Math.sin(s * q.v + q.p)) ** 3; if (a < .02 || q.y > .3 || (q.y > .06 && (W < 769 || Math.abs(q.x - .5) < .28))) continue; g.globalAlpha = a * .9; g.drawImage(SPARKS[q.c], q.x * W - q.z / 2, q.y * H - q.z / 2, q.z, q.z); }
    const now = performance.now() / 1000;
    for (let i = burst.length; i--;) { const q = burst[i], d = now - q.t, k = d / q.life; if (k >= 1) { burst.splice(i, 1); continue; } const z = q.z * (1 - k * .5); g.globalAlpha = Math.max(0, (1 - k) * (.55 + .45 * Math.sin(d * 22 + q.z))); g.drawImage(SPARKS[q.c], q.x + q.vx * d - z / 2, q.y + q.vy * d + 34 * d * d - z / 2, z, z); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return burst.length > 0;
  };
}

/** The opening screen: the chase fills it, and the pointer still leaves glitter. Returns where to put the chase. */
export function startHero(stage) {
  const shine = glitter(stage, stage.querySelector('.s-glit')); let on = false, chase = null, last = 0;
  const frame = t => { if (!on || document.hidden) return; requestAnimationFrame(frame); if (t - last < 14) return; last = t; if (stage.clientWidth) shine(t / 1000); };
  const wake = () => { if (on && !still) requestAnimationFrame(frame); }; document.addEventListener('visibilitychange', wake);
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; chase?.show(on); if (!was) wake(); }).observe(stage);
  return c => { chase = c; c.show(on); };
}

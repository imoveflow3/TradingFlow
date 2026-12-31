// The home page chase: a robot snowboards down a real price drop, picking up cash, with a masked crew on a sled behind him.
// The candles are real hours. The snow he rides follows their average, so the hill is the chart.
import { T, RoundedBoxGeometry, canvasTex, makeRider, makeBoard, makeSled, outdoors } from './cast.js';
export { dress } from './cast.js';

const STEP = 1.75, BARS = 44, FALL = .34, LIFT = .7, MID = .86, TAU = Math.PI * 2, SPEED = 6.4, RAMP = 2.4;
const V = (x, y, z) => new T.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = v => { v = clamp(v); return v * v * (3 - 2 * v); }, mod = (a, n) => ((a % n) + n) % n;
const SHOW = [['spin', 1.05], ['grab', 1.1], ['flip', 1.2], ['hop', .6], ['grab', 1.1], ['spin', 1.05], ['flip', 1.2]];

/** The cleanest fall among some markets' hourly candles: { k, a, n, from, to, pct } or null. */
export function steepest(rows) {
  for (const n of [BARS, 34, 24]) { let best = null; for (const { k, hour: d } of rows) { if (!d?.c || d.c.length < n) continue;
    for (let a = 0; a + n <= d.c.length; a += 2) { const w = d.c.slice(a, a + n), v = (w[0] - w.at(-1)) / (Math.max(...w) - Math.min(...w) || 1); if (!best || v > best.v) best = { k, a, n, v, from: d.t[a], to: d.t[a + n - 1], pct: (w.at(-1) / w[0] - 1) * 100 }; } }
    if (best?.v > .25) return best; }
  return null;
}

export function startChase(box, { crew = 3, fine = .0155 } = {}) {
  const canvas = document.createElement('canvas'), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); canvas.setAttribute('aria-hidden', 'true'); box.append(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.03; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .5, 120); scene.environment = outdoors(renderer); scene.environmentIntensity = .62;
  const sun = new T.DirectionalLight('#ffe2b8', 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .03; sun.shadow.radius = 4; Object.assign(sun.shadow.camera, { left: -8, right: 6, top: 6, bottom: -6, near: 1, far: 34 });
  const fill = new T.DirectionalLight('#d3ecff', 1.7); scene.add(sun, sun.target, fill, fill.target);
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), qa = new T.Quaternion(), eu = new T.Euler(), sc = V(1, 1, 1), at = V(0, 0, 0), NO = V(0, 0, 0);

  // ── The hill. It repeats: where one copy of the chart ends, the next starts at the same height
  let Y = [], B = [], n = 0, LEN = 1, DROP = 0, ready = false;
  const curve = (A, f) => { const i = Math.floor(f), t = f - i, v = j => A[mod(j, n)] - Math.floor(j / n) * DROP, a = v(i - 1), b = v(i), c = v(i + 1), d = v(i + 2); return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }, high = x => curve(Y, x / STEP);
  const across = z => z < -4 ? -.34 * (-4 - z) ** 1.4 : z > 2.2 ? -.13 * (z - 2.2) ** 1.6 : 0;
  const lump = (x, z) => { const u = x / LEN * TAU, far = clamp((Math.abs(z) - 1) / 3); return (Math.sin(u * 9 + z * .8) * .07 + Math.sin(u * 23 - z * 1.7) * .035) * far + Math.sin(u * 61 + z * 5) * .008 + Math.sin(u * 97 - z * 9) * .005; };
  // Behind the run the snow climbs to the foot of every candle, so they stand in it
  const ground = (x, z) => { const a = high(x); return (z < -1.35 ? mix(a, clamp(curve(B, x / STEP - .5), a - .9, a + 1.5), ease((-1.35 - z) / 1.35)) : a) + across(z) + lump(x, z); };
  const hill = new T.Group(); scene.add(hill);
  const speck = canvasTex(256, 256, (c, w) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, w); for (let i = 0; i < 5200; i++) { const v = 70 + Math.random() * 130; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 2, 1 + Math.random() * 2); } }, false); speck.wrapS = speck.wrapT = T.RepeatWrapping;
  const snowM = new T.MeshStandardMaterial({ color: '#f3f8ff', roughness: .82, bumpMap: speck, bumpScale: 1.8, envMapIntensity: .8 }), capM = new T.MeshStandardMaterial({ color: '#f7fbff', roughness: .8 });
  const iceM = new T.MeshPhysicalMaterial({ roughness: .16, metalness: .05, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.25 }), wickM = new T.MeshStandardMaterial({ roughness: .35, metalness: .3 });
  const UPC = new T.Color('#12b76a'), DNC = new T.Color('#ea2f45');
  function course(d, drop) {
    hill.traverse(o => o.geometry?.dispose()); hill.clear(); n = drop.n; LEN = n * STEP;
    const cut = k => d[k].slice(drop.a, drop.a + n), o = cut('o'), h = cut('h'), l = cut('l'), c = cut('c'), whole = c[0] - c[n - 1], line = c.map((v, i) => v + whole * i / n);
    // The average is taken around the loop so the join is smooth, then stretched to a slope he can ride, like zooming a chart
    const soft = line.map((_, i) => { let s = 0, w = 0; for (let j = -4; j <= 4; j++) { const k = 5 - Math.abs(j); s += line[mod(i + j, n)] * k; w += k; } return s / w - whole * i / n; });
    let k = FALL * LEN / whole, big = 0; for (let i = 1; i < n; i++) big = Math.max(big, (soft[i - 1] - soft[i]) * k / STEP, (soft[i] - soft[i - 1]) * k / STEP * 1.8); if (big > .52) k *= .52 / big;
    const y = v => (v - soft[0]) * k; Y = soft.map(y); DROP = whole * k; B = o.map((v, i) => y(Math.min(v, c[i])) + LIFT + .1);
    const NX = Math.round(LEN / .22), zs = []; for (let z = -11; z <= 9.01; z += Math.abs(z) < 2.6 ? .2 : .5) zs.push(z); const NZ = zs.length, P = new Float32Array((NX + 1) * NZ * 3), U = new Float32Array((NX + 1) * NZ * 2), I = [];
    for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) { const x = i / NX * LEN, z = zs[j], q = i * NZ + j; P.set([x, ground(x, z), z], q * 3); U.set([x * .55, z * .55], q * 2); if (i < NX && j < NZ - 1) I.push(q, q + 1, q + NZ, q + 1, q + NZ + 1, q + NZ); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    { const N = g.attributes.normal; for (let j = 0; j < NZ; j++) { const b = NX * NZ + j, q = V(N.getX(j) + N.getX(b), N.getY(j) + N.getY(b), N.getZ(j) + N.getZ(b)).normalize(); N.setXYZ(j, q.x, q.y, q.z); N.setXYZ(b, q.x, q.y, q.z); } }
    const bodyG = new RoundedBoxGeometry(1, 1, 1, 2, .05), capG = new T.SphereGeometry(1, 20, 8, 0, TAU, 0, Math.PI / 2), wickG = new T.CylinderGeometry(.035, .035, 1, 10);
    for (let copy = -1; copy < 2; copy++) {
      const part = new T.Group(); part.position.set(copy * LEN, -copy * DROP, 0); hill.add(part); const s = new T.Mesh(g, snowM); s.receiveShadow = true; s.frustumCulled = false; part.add(s);
      const body = new T.InstancedMesh(bodyG, iceM, n), wick = new T.InstancedMesh(wickG, wickM, n), cap = new T.InstancedMesh(capG, capM, n * 2);
      for (let i = 0; i < n; i++) { const x = i * STEP + STEP / 2, a = y(o[i]) + LIFT, b = y(c[i]) + LIFT, tall = Math.max(.12, Math.abs(a - b)), top = Math.max(a, b), z = -3.1 - (i * 7 % 3) * .12, col = c[i] >= o[i] ? UPC : DNC, hi = y(h[i]) + LIFT, lo = y(l[i]) + LIFT;
        m4.compose(at.set(x, (a + b) / 2, z), q0, sc.set(1.02, tall, .72)); body.setMatrixAt(i, m4); body.setColorAt(i, col); m4.compose(at.set(x, (hi + lo) / 2, z), q0, sc.set(1, Math.max(.05, hi - lo), 1)); wick.setMatrixAt(i, m4); wick.setColorAt(i, col);
        m4.compose(at.set(x, top - .015, z), q0, sc.set(.545, .13 + (i * 5 % 4) * .025, .39)); cap.setMatrixAt(i * 2, m4); m4.compose(at.set(x, hi - .02, z), q0, sc.set(.075, .075, .075)); cap.setMatrixAt(i * 2 + 1, m4); }
      [body, wick, cap].forEach(q => { q.castShadow = true; q.frustumCulled = false; part.add(q); }); body.receiveShadow = true;
    }
    restart(); ready = true;
  }

  // ── The cast
  const rider = new T.Group(), spinner = new T.Group(), bot = makeRider('bot'), board = makeBoard(); scene.add(rider); rider.add(spinner); spinner.add(bot.root, board.root); bot.root.position.y = -MID; board.root.position.y = -MID + board.H;
  const sled = new T.Group(); sled.add(makeSled()); scene.add(sled); const men = Array.from({ length: crew }, () => { const m = makeRider('man', fine); sled.add(m.root); return m; });
  // His scarf: a ribbon that follows his neck and streams out behind
  const SN = 16, knots = Array.from({ length: SN }, () => V(0, 0, 0)), sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(SN * 6), 3)); { const i = []; for (let k = 0; k < SN - 1; k++) { const a = k * 2; i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } sg.setIndex(i); }
  const redM = new T.MeshStandardMaterial({ color: '#e0341f', roughness: .85, side: T.DoubleSide }), scarf = new T.Mesh(sg, redM); scarf.castShadow = true; scarf.frustumCulled = false; scene.add(scarf); const ring = new T.Mesh(new T.TorusGeometry(.072, .032, 12, 28), redM); ring.rotation.x = Math.PI / 2; ring.position.set(0, .54, 0); ring.scale.set(1, 1, 1.5); bot.torso.add(ring);

  // ── Snow: spray off the edges, and flakes in the air
  const dot = canvasTex(64, 64, c => { const f = c.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.45, 'rgba(255,255,255,.55)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(0, 0, 64, 64); });
  const cloud = (N, size, op) => { const g = new T.BufferGeometry(), p = new Float32Array(N * 3).fill(-999); g.setAttribute('position', new T.BufferAttribute(p, 3)); const o = new T.Points(g, new T.PointsMaterial({ map: dot, size, transparent: true, opacity: op, depthWrite: false, color: '#ffffff' })); o.frustumCulled = false; scene.add(o); return { p, g }; };
  const SPN = 900, spray = cloud(SPN, .2, .85), sp = Array.from({ length: SPN }, () => ({ t: 0, p: V(0, 0, 0), v: V(0, 0, 0) })); let si = 0;
  const puff = (x, y, z, k, vx, vy, vz, wide = .08) => { while (k-- > 0) { const s = sp[si = (si + 1) % SPN]; s.t = .35 + Math.random() * .55; s.p.set(x + (Math.random() - .5) * wide * 3, y + Math.random() * .04, z + (Math.random() - .5) * wide); s.v.set(vx * (.4 + Math.random() * .8) + (Math.random() - .5), vy * (.35 + Math.random() * .9), vz * (.3 + Math.random()) + (Math.random() - .5) * .8); } };
  const FN = 700, flakes = cloud(FN, .085, .92), fl = Array.from({ length: FN }, () => [Math.random() * 18, Math.random() * 10, Math.random() * 13, .7 + Math.random() * 1.1, Math.random() * 7]);
  // ── Tracks pressed into the snow
  const track = (w, tint) => { const N = 90, g = new T.BufferGeometry(), p = new Float32Array(N * 6), ix = []; for (let k = 0; k < N - 1; k++) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(ix); const o = new T.Mesh(g, new T.MeshBasicMaterial({ color: tint, transparent: true, opacity: .34, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })); o.frustumCulled = false; scene.add(o); let last = -1e9, pts = [];
    return { add(x, z, on) { if (x - last < .16) return; last = x; pts.unshift([x, z, on]); if (pts.length > N) pts.pop(); for (let k = 0; k < N; k++) { const q = pts[Math.min(k, pts.length - 1)], h = q[2] ? w / 2 : 0; p.set([q[0], ground(q[0], q[1] - h) + .012, q[1] - h, q[0], ground(q[0], q[1] + h) + .012, q[1] + h], k * 6); } g.attributes.position.needsUpdate = true; }, shift(dx) { pts.forEach(q => { q[0] += dx; }); last += dx; }, clear() { pts = []; last = -1e9; } }; };
  const tracks = [track(.2, '#6fa6cf'), track(.07, '#6fa6cf'), track(.07, '#6fa6cf')];

  // ── Money: gold coins and notes hang along his line, and pop into the pack as he passes
  const coinArt = canvasTex(256, 256, c => { c.fillStyle = '#f5b921'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#b87708'; c.lineWidth = 12; c.beginPath(); c.arc(128, 128, 104, 0, 7); c.stroke(); c.fillStyle = '#9c6204'; c.font = '800 176px Archivo, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 128, 138); });
  const noteArt = canvasTex(512, 220, (c, w, h) => { c.fillStyle = '#cfe6c4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f7d46'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 3; c.strokeRect(30, 30, w - 60, h - 60); c.fillStyle = '#2f7d46'; c.beginPath(); c.ellipse(w / 2, h / 2, 62, 74, 0, 0, 7); c.fill(); c.fillStyle = '#e4f3dc'; c.font = '800 112px Archivo, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', w / 2, h / 2 + 6); c.fillStyle = '#2f7d46'; c.font = '800 44px Archivo, system-ui, sans-serif'; [[70, 62], [w - 70, 62], [70, h - 56], [w - 70, h - 56]].forEach(([x, y]) => c.fillText('100', x, y)); });
  const MN = 44, coinG = new T.CylinderGeometry(.17, .17, .035, 36); coinG.rotateX(Math.PI / 2); const goldM = new T.MeshStandardMaterial({ map: coinArt, metalness: .75, roughness: .26 }), rimM = new T.MeshStandardMaterial({ color: '#f0a90f', metalness: .95, roughness: .25 });
  const noteG = new T.PlaneGeometry(.42, .18, 10, 1); { const p = noteG.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * .028); noteG.computeVertexNormals(); }
  const coins = new T.InstancedMesh(coinG, [rimM, goldM, goldM], MN), notes = new T.InstancedMesh(noteG, new T.MeshStandardMaterial({ map: noteArt, roughness: .8, side: T.DoubleSide }), MN); [coins, notes].forEach(o => { o.castShadow = true; o.frustumCulled = false; scene.add(o); });
  const money = Array.from({ length: MN * 2 }, () => ({ x: -1e6, y: 0, z: 0, got: 0, v: V(0, 0, 0), s: Math.random() * 7 })); const nextOf = [0, 0]; const drop = (kind, x, y, z) => { const i = nextOf[kind] = (nextOf[kind] + 1) % MN, q = money[kind * MN + i]; q.x = x; q.y = y; q.z = z; q.got = 0; };
  // ── Jumps: small snow ramps, planned ahead so the money can hang along the arc
  const rampG = (() => { const g = new T.BoxGeometry(RAMP, 1, 1.5, 14, 1, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / RAMP + .5, side = Math.abs(p.getZ(i)) / .75; p.setXYZ(i, p.getX(i) + RAMP / 2 - RAMP, p.getY(i) > 0 ? lip(u) * (1 - side ** 5 * .55) - side ** 3 * .05 : -.5, p.getZ(i) * (p.getY(i) > 0 ? 1.12 : 1.8)); } g.computeVertexNormals(); return g; })();
  function lip(u) { return .5 * clamp(u) ** 2.1; }
  const ramps = Array.from({ length: 4 }, () => { const o = new T.Mesh(rampG, snowM); o.castShadow = o.receiveShadow = true; scene.add(o); return o; }); let plans = [], rampI = 0, showI = 0;
  const kick = x => { for (const p of plans) if (x > p.x0 - RAMP && x <= p.x0) return lip((x - p.x0 + RAMP) / RAMP); return 0; };
  function plan(from) {
    const [name, time] = SHOW[showI++ % SHOW.length], x0 = from + RAMP + 4.2 + (showI * 37 % 10) * .28, x1 = x0 + SPEED * time, p = { name, x0, x1, y0: high(x0) + lip(1), y1: high(x1), h: name === 'hop' ? .45 : .72 + time * .5, a: Math.atan(slope(x0) + .42), b: Math.atan(slope(x1)) }; plans.push(p);
    const r = ramps[rampI++ % ramps.length]; r.position.set(x0, high(x0), 0); r.rotation.z = Math.atan(slope(x0 - RAMP / 2)); p.ramp = r; r.position.y = high(x0) - .02;
    for (let x = from + 1.2; x < x0 - .6; x += .95) drop(0, x, high(x) + kick(x) + .95, .12); for (let s = .1; s < .95; s += name === 'hop' ? .3 : .135) drop((s * 100 | 0) % 2 || name === 'hop' ? 0 : 1, mix(x0, x1, s), mix(p.y0, p.y1, s) + 4 * p.h * s * (1 - s) + 1.05, .12); return p;
  }

  // ── Motion
  const S = { low: 9, x: 0, y: 0, th: 0, hit: 0, sy: 0, svy: 0, sth: 0, gap: 3.4, slow: 1 }; let clock = 0, shake = 0;
  const slope = x => (high(x + .3) - high(x - .3)) / .6;
  const spring = (k, d) => { let v = null, u = 0; return (to, dt) => { if (v === null) v = to; u += ((to - v) * k - u * d) * dt; v += u * dt; return v; }; }, sC = spring(150, 16), sL = spring(70, 12), sH = spring(50, 11), sRoll = spring(40, 9), sArm = Array.from({ length: 6 }, () => spring(90, 13)), sCrew = Array.from({ length: 3 }, () => spring(60, 7));
  function restart() { S.x = 6; plans = []; money.forEach(q => { q.x = -1e6; }); tracks.forEach(t => t.clear()); let e = S.x; for (let i = 0; i < 3; i++) e = plan(e).x1; S.th = Math.atan(slope(S.x)); S.sy = high(S.x - S.gap); knots.forEach(k => k.set(S.x, high(S.x) + 1.3, 0)); }
  function wrap() { const dy = DROP; S.x -= LEN; S.sy += dy; plans.forEach(p => { p.x0 -= LEN; p.x1 -= LEN; p.y0 += dy; p.y1 += dy; }); ramps.forEach(r => { r.position.x -= LEN; r.position.y += dy; }); money.forEach(q => { q.x -= LEN; q.y += dy; }); sp.forEach(q => { q.p.x -= LEN; q.p.y += dy; }); knots.forEach(q => { q.x -= LEN; q.y += dy; }); tracks.forEach(t => t.shift(-LEN)); eye.x -= LEN; eye.y += dy; }

  function step(dt) {
    clock += dt; S.x += SPEED * dt; if (S.x > LEN) wrap(); if (plans[0] && S.x > plans[0].x1 + 9) plans.shift(); if (plans.length < 3) plan(plans.at(-1)?.x1 ?? S.x);
    const p = plans.find(q => S.x >= q.x0 && S.x < q.x1), s = p ? (S.x - p.x0) / (p.x1 - p.x0) : 0, t = p?.name, was = S.air; S.air = !!p; const next = plans.find(q => q.x0 > S.x), near = next ? next.x0 - S.x : 9;
    if (p) { S.y = mix(p.y0, p.y1, s) + 4 * p.h * s * (1 - s); S.th = mix(p.a, p.b, ease(s)); }
    else { S.y = high(S.x) + kick(S.x); const k = (high(S.x + .3) + kick(Math.min(S.x + .3, near < .3 ? S.x + near : 1e9)) - high(S.x - .3) - kick(S.x - .3)) / .6; S.th += (Math.atan(k) - S.th) * Math.min(1, dt * 16); if (was) { S.hit = 1; shake = .035; puff(S.x, S.y + .03, .1, 46, 1.5, 2.6, 1.6, .3); } }
    S.hit = Math.max(0, S.hit - dt * 2.6); const tuck = p ? Math.sin(Math.PI * clamp(s * 1.03)) : 0, turn = ease((s - .08) / .8), carve = p ? 0 : Math.sin(clock * 2.1) * (near < 3 ? near / 3 : 1), z = 0;
    const spin = t === 'spin' ? -turn * TAU : 0, flip = t === 'flip' ? turn * TAU : 0, roll = sRoll(carve * .2, dt); rider.rotation.set(0, 0, S.th + flip); const cy = MID; rider.position.set(S.x - Math.sin(S.th) * cy, S.y + Math.cos(S.th) * cy, z); spinner.rotation.set(roll, spin, 0); board.root.rotation.z = p ? Math.sin(Math.PI * clamp(s / .3)) * .16 : 0;
    // Him. Knees soak up the landing; he keeps looking back at the sled
    const back = Math.sin(clock * .9) > .55 && !p, cr = Math.min(1.12, sC(Math.min(1.05, .42 + S.hit * .45 + tuck * (t === 'grab' ? .85 : t === 'flip' ? .8 : .45) + (near < 1.6 && !p ? .35 : 0) + Math.abs(carve) * .1), dt)), lean = sL(p ? .04 : .06 + (near < 1.6 ? .05 : 0), dt), lift = tuck * .24, foot = board.H + lift, hl = .86 - cr * .4; S.low = Math.min(S.low, hl); board.root.position.y = -MID + board.H + lift; const up = Math.sin(S.th) * (p ? 0 : .55);
    const hip = V(up * hl * .8 - .01 + lean * .2, foot + hl, -.09 - cr * .12), chest = V(hip.x + up * .35 + lean, hip.y + .455 - cr * .06, hip.z + .1 + cr * .2), grab = t === 'grab' && tuck > .25;
    const A = grab ? [[chest.x - .5, chest.y + .36, -.05], [.2, foot + .03, .2]] : t === 'flip' ? [[chest.x - .3, chest.y - .28, .3], [chest.x + .3, chest.y - .28, .32]] : p ? [[chest.x - .52, chest.y + .06 + tuck * .16, .08], [chest.x + .53, chest.y + .04 + tuck * .22, .18]] : [[chest.x - .5, chest.y - .14 + carve * .1, .1], [chest.x + .5, chest.y - .04 - carve * .1, .24]];
    const hands = [0, 1].map(i => V(sArm[i * 3](A[i][0], dt), sArm[i * 3 + 1](A[i][1], dt) + Math.cos(clock * 2.9 + i) * .015, sArm[i * 3 + 2](A[i][2], dt)));
    bot.pose({ hip, chest, turn: .42, hipTurn: .12, look: [sH(back ? -1.05 : p ? .35 : .72, dt), .06 + tuck * .2, -up * .2], hands, feet: [V(-.27, foot, 0), V(.27, foot, 0)], footTurn: [-.12, .3], knees: [V(-.4, 0, 1), V(.45, 0, 1)] });
    if (!p) { puff(S.x - .45, S.y + .02, .13, 2 + (Math.abs(carve) * 5 | 0), 1.4, 1.4 + Math.abs(carve) * 1.6, carve > 0 ? 1.9 : .5, .12); }
    tracks[0].add(S.x - .5, 0, !p);

    // The sled. It rides the same ramps, and drops back down under its own weight
    S.gap = 3.35 + Math.sin(clock * .55) * .5; const sx = S.x - S.gap, gy = high(sx) + kick(sx), vg = (slope(sx) + (kick(sx + .05) - kick(sx - .05)) / .1) * SPEED; S.svy -= 12 * dt; S.sy += S.svy * dt; const fly = S.sy > gy + .04;
    if (S.sy <= gy) { if (S.flew && S.svy < vg - 1.5) { puff(sx, gy + .05, 0, 40, 2, 2.4, 1.2, .7); shake = Math.max(shake, .02); S.bump = 1; } S.sy = gy; S.svy = Math.min(vg, 3.4); S.flew = false; } else if (fly) S.flew = true; S.bump = Math.max(0, (S.bump || 0) - dt * 2.5);
    S.sth += ((fly ? Math.atan2(S.svy, SPEED) * .8 : Math.atan(vg / SPEED)) - S.sth) * Math.min(1, dt * 10); sled.position.set(sx, S.sy, 0); sled.rotation.set(Math.sin(clock * 3.1) * .025, 0, S.sth); if (!fly) { puff(sx + .7, gy + .02, .3, 2, .6, 1.5, 1.5); puff(sx + .7, gy + .02, -.3, 1, .6, 1.3, -1.3); } [.28, -.28].forEach((w, i) => tracks[i + 1].add(sx - .9, w, !fly));
    const jolt = (S.bump || 0) * .06 + (fly ? -.05 : 0), want = [[.42, 0], [-.18, 1], [-.78, 2]];
    men.forEach((m, i) => { const [mx, job] = want[i], b = Math.sin(clock * (5 + i) + i * 2) * .012, k = sCrew[i](jolt * -1, dt), last = job === 2, H = V(mx, (last ? .72 : .4) + b + k + (fly ? .05 : 0), 0), fwd = last ? .3 : job ? .2 : .1, C = V(mx + fwd, H.y + .455, job === 1 ? .05 : 0), w = clock * (job === 2 ? 7 : 3.2);
      const reach = job === 0 ? [[mx + .3, H.y + .28, .14], [mx + .3, H.y + .28, -.14]] : job === 1 ? [[mx + .62, C.y + .2 + Math.sin(w) * .06, .34], [mx + .28, H.y + .22, -.24]] : [[mx + .38, C.y - .1, .24], [mx + .3 + Math.sin(w) * .09, C.y + .3 + Math.cos(w) * .035, -.36]];
      const feet = last ? [V(mx - .1, .3, .2), V(mx + .1, .3, -.2)] : [V(mx + .62, .31, .2), V(mx + .62, .31, -.2)];
      m.pose({ hip: H, chest: C, turn: Math.PI / 2, hipTurn: Math.PI / 2, look: [Math.PI / 2 - (job === 1 ? .35 : .12) + Math.sin(clock * 1.3 + i) * .12, last ? .1 : .02, Math.sin(clock * 2 + i) * .05], hands: reach.map(q => V(...q)), feet, footTurn: [Math.PI / 2, Math.PI / 2], knees: last ? [V(1, 0, .3), V(1, 0, -.3)] : [V(.4, 1, .35), V(.4, 1, -.35)] }); });

    // Scarf
    bot.torso.updateWorldMatrix(true, false); const neck = V(0, .54, -.05).applyMatrix4(bot.torso.matrixWorld), sp3 = sg.attributes.position; knots[0].copy(neck); for (let k = 1; k < SN; k++) { const a = knots[k - 1], b = knots[k], w = clock * 11 - k * .75; at.set(a.x - 1, a.y + .32 + Math.sin(w) * .42, a.z - .12 + Math.cos(w * .8) * .3).sub(a).normalize().multiplyScalar(.062).add(a); b.lerp(at, .55); b.sub(a).setLength(.062).add(a); } for (let k = 0; k < SN; k++) { const q = knots[k], w = .055 + k * .0015, tw = Math.sin(clock * 6 - k * .4) * .5; sp3.setXYZ(k * 2, q.x, q.y + w * Math.cos(tw), q.z + w * Math.sin(tw)); sp3.setXYZ(k * 2 + 1, q.x, q.y - w * Math.cos(tw), q.z - w * Math.sin(tw)); } sp3.needsUpdate = true; sg.computeVertexNormals();

    // Money
    money.forEach((q, i) => { const note = i >= MN, o = note ? notes : coins, j = i % MN; let k = 1; if (!q.got && q.x < S.x + .15 && q.x > S.x - 1) { q.got = .001; q.v.set(SPEED - .6, 2.2 + Math.random(), -.6 - Math.random()); } if (q.got) { q.got += dt; const u = q.got / .34; if (u >= 1) { q.x = -1e6; q.got = 0; } else { const px = rider.position.x - .15, py = rider.position.y + .35; q.v.y -= 9 * dt; q.x = mix(q.x + q.v.x * dt, px, u * u * .5); q.y = mix(q.y + q.v.y * dt, py, u * u * .5); q.z += q.v.z * dt; k = (1 + Math.sin(u * Math.PI) * .25) * (1 - u ** 2); } }
      eu.set(note ? Math.sin(clock * 2 + q.s) * .3 : 0, note ? Math.sin(clock * 1.4 + q.s) * .5 : clock * 3.2 + q.x * .5, note ? Math.sin(clock * 1.7 + q.s) * .25 : 0); m4.compose(at.set(q.x, q.y + (q.got ? 0 : Math.sin(clock * 2.4 + q.s) * .03), q.z), qa.setFromEuler(eu), sc.setScalar(k)); o.setMatrixAt(j, m4); }); coins.instanceMatrix.needsUpdate = notes.instanceMatrix.needsUpdate = true;

    sp.forEach((q, i) => { if (q.t > 0) { q.t -= dt; q.v.y -= 6.5 * dt; q.v.multiplyScalar(1 - dt * 1.2); q.p.addScaledVector(q.v, dt); spray.p.set([q.p.x, q.p.y, q.p.z], i * 3); } else spray.p[i * 3 + 1] = -999; }); spray.g.attributes.position.needsUpdate = true;
    fl.forEach((q, i) => { q[1] -= q[3] * dt; q[0] -= (SPEED * .1 + q[3]) * dt; flakes.p.set([eye.x - 11 + mod(q[0] - eye.x * .85, 18), eye.y - 5 + mod(q[1] - eye.y * .85, 10), -7 + q[2] + Math.sin(clock + q[4]) * .2], i * 3); }); flakes.g.attributes.position.needsUpdate = true;
  }

  // ── Camera: ahead of him and off to the side, looking back up the hill at the sled
  const eye = V(0, 0, 0), look = V(0, 0, 0); let W = 1, H = 1, first = true, mx = 0, px = 0, away = 0;
  if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; }, { passive: true });
  function film(dt) {
    const wide = W > 768, line = high(S.x - 1.7) + .75; if (first) { eye.set(S.x, line, 0); first = false; } eye.x = S.x; eye.y += (mix(line, S.y + .7, .35) - eye.y) * Math.min(1, dt * 6); px += (mx - px) * dt * 3; shake *= Math.exp(-dt * 7); const sw = Math.sin(clock * .23), j = Math.sin(clock * 47) * shake;
    if (wide) { cam.position.set(eye.x + 3.1 + sw * .5 + px * 1.6, eye.y + .9 + j, 8.7 + sw * .4 + away * 5); look.set(eye.x - .75, eye.y, 0); } else { cam.position.set(eye.x + 6.4 + sw * .4, eye.y + 1.3 + j, 8.4 + away * 5); look.set(eye.x - 1.45, eye.y, 0); }
    cam.lookAt(look); cam.setViewOffset(W, H, 0, -H * (wide ? .085 : .165), W, H); sun.target.position.set(S.x - 1.2, S.y, 0); sun.position.set(S.x - 9, S.y + 9.5, -7); fill.target.position.copy(sun.target.position); fill.position.set(S.x + 6, S.y + 5, 9);
  }
  let dpr = Math.min(devicePixelRatio || 1, 1.5), slow = 0, seen = true, last = 0, raf = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const draw = () => renderer.render(scene, cam), fit = () => { W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; cam.aspect = W / H; cam.fov = W > 768 ? 32 : 40; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); if (ready && !raf) { film(0); draw(); } };
  new ResizeObserver(fit).observe(box); fit();
  function tick(now) { raf = 0; if (!seen || document.hidden) return; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (ready) { const k = dt > .022 ? 2 : 1; for (let i = 0; i < k; i++) step(dt / k); film(dt); draw(); } slow = dt > .027 ? slow + 1 : Math.max(0, slow - .5); if (slow > 40 && dpr > .75) { dpr = Math.max(.75, dpr * .8); slow = 0; fit(); } raf = requestAnimationFrame(tick); }
  const go = () => { if (calm || raf || !seen || document.hidden) return; last = performance.now(); raf = requestAnimationFrame(tick); }; document.addEventListener('visibilitychange', go);
  const run = (k, d = 1 / 60) => { for (let i = 0; i < k; i++) { step(d); film(d); } draw(); };
  return { course: (d, q) => { course(d, q); if (calm) run(150); else go(); }, show: on => { seen = on; go(); }, away: k => { away = k; }, run, hold: () => { seen = false; }, state: S, plans: () => plans, cam, draw, canvas };
}

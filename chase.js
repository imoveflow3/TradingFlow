// The home page chase: a robot snowboards down a real price drop, picking up cash, with a masked crew and their huskies behind him.
// The snow he rides follows the average of real hourly prices, so the hill is the chart. The only candles are the ones he uses.
import { T, RoundedBoxGeometry, canvasTex, makeRider, makeBoard, makeSled, makeDog, fuse, outdoors } from './cast.js';
export { dress } from './cast.js';

const STEP = 1.75, BARS = 44, FALL = .34, LIFT = .7, MID = .86, TAU = Math.PI * 2, SPEED = 15, RAMP = 3.2, DOGS = [[3.95, .3], [3.9, -.3], [2.5, .32], [2.55, -.32]], BIG = 1.22;
const V = (x, y, z) => new T.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = v => { v = clamp(v); return v * v * (3 - 2 * v); }, mod = (a, n) => ((a % n) + n) % n;
// The show, in order. Every move is something he does to a candle.
// rail: slides along a row of green candles. pump: rides a row up as it grows out of the snow. break: smashes two red ones. pogo: bounces across three that stand on their wicks like springs.
// wall: rides up the faces of a bank of candles. grind: slides a whole candlestick lying on its side, wick, body, wick, and it turns from red to green. vault: a tall one bows to him, he grabs its wick and it throws him. slice: cuts two in half in the air
const SHOW = [['rail', 'out', 'slide'], ['vault', 'double'], ['pogo', 'cork'], ['wall', 'spin'], ['grind', 'flip'], ['slice', 'spin2'], ['pump', 'double'], ['break', 'super'], ['pogo', 'front'], ['vault', 'method'], ['rail', 'spin', 'press'], ['wall', 'cork'], ['slice', 'spin'], ['grind', 'out', 'back'], ['pump', 'cork']];
const AIR = { spin: 1.05, spin2: 1.3, flip: 1.15, front: 1.15, cork: 1.25, double: 1.4, method: 1.15, super: 1.25, out: .85 };

/** The cleanest fall among some markets' hourly candles: { k, a, n, from, to, pct } or null. */
export function steepest(rows, small = false) { // small: a shorter run, so the whole mountain still fills a phone
  for (const n of small ? [24] : [BARS, 34, 24]) { let best = null; for (const { k, hour: d } of rows) { if (!d?.c || d.c.length < n) continue;
    for (let a = 0; a + n <= d.c.length; a += 2) { const w = d.c.slice(a, a + n), v = (w[0] - w.at(-1)) / (Math.max(...w) - Math.min(...w) || 1); if (!best || v > best.v) best = { k, a, n, v, from: d.t[a], to: d.t[a + n - 1], pct: (w.at(-1) / w[0] - 1) * 100 }; } }
    if (best?.v > .25) return best; }
  return null;
}

/** Built in small steps with a breath between them, so the page never freezes while it gets ready. */
const breathe = () => new Promise(r => setTimeout(r));
export async function startChase(box, { crew = 3, fine = .0155, act = 2 } = {}) {
  const canvas = document.createElement('canvas'), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); canvas.setAttribute('aria-hidden', 'true'); box.append(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.03; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 1, 420); scene.environment = outdoors(renderer); scene.environmentIntensity = .6; scene.fog = new T.Fog('#6fa9c6', 24, 82);
  const sun = new T.DirectionalLight('#e6efff', 3.1); sun.castShadow = true; sun.shadow.mapSize.set(1280, 1280); sun.shadow.normalBias = .03; sun.shadow.radius = 3; Object.assign(sun.shadow.camera, { left: -10, right: 9, top: 9, bottom: -8, near: 1, far: 44 });
  const fill = new T.DirectionalLight('#ffb3c9', 1.1), glowUp = new T.HemisphereLight('#58e6c4', '#5b8fd0', .55); scene.add(sun, sun.target, fill, fill.target, glowUp);
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), qa = new T.Quaternion(), eu = new T.Euler(), sc = V(1, 1, 1), at = V(0, 0, 0), NO = V(0, 0, 0);

  // ── The hill. It repeats: where one copy of the chart ends, the next starts at the same height
  let Y = [], n = 0, LEN = 1, DROP = 0, TOP = 0, LOW_Y = 0, ready = false;
  const curve = (A, f) => { const i = Math.floor(f), t = f - i, v = j => A[mod(j, n)] - Math.floor(j / n) * DROP, a = v(i - 1), b = v(i), c = v(i + 1), d = v(i + 2); return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }, high = x => curve(Y, x / STEP);
  const across = z => z < -4 ? -.34 * (-4 - z) ** 1.4 : z > 2.2 ? -.13 * (z - 2.2) ** 1.6 : 0;
  const lump = (x, z) => { const u = x / LEN * TAU, far = clamp((Math.abs(z) - 1) / 3); return (Math.sin(u * 9 + z * .8) * .07 + Math.sin(u * 23 - z * 1.7) * .035) * far + Math.sin(u * 61 + z * 5) * .008 + Math.sin(u * 97 - z * 9) * .005; };
  const ground = (x, z) => high(x) + across(z) + lump(x, z);
  const hill = new T.Group(), parts = []; scene.add(hill);
  const speck = canvasTex(256, 256, (c, w) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, w); for (let i = 0; i < 5200; i++) { const v = 70 + Math.random() * 130; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 2, 1 + Math.random() * 2); } }, false); speck.wrapS = speck.wrapT = T.RepeatWrapping;
  const snowM = new T.MeshLambertMaterial({ color: '#d6e5fb', emissive: '#2c4f86', emissiveIntensity: .42, bumpMap: speck, bumpScale: 1.8, vertexColors: true }), rampM = snowM.clone(), capM = new T.MeshStandardMaterial({ color: '#e9f3ff', roughness: .8 }); rampM.vertexColors = false;
  // From far away the mountain reads as a chart: it deepens to blue under the run, with price and time lines across it
  const paper = { zoom: { value: 1 }, len: { value: 1 }, off: { value: new T.Vector2() }, cell: { value: new T.Vector2(1, 4) } };
  snowM.onBeforeCompile = q => { Object.assign(q.uniforms, paper); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float zoom, len;')
      // The open snow in front of the run folds down into a ribbed mountain face
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nfloat dn = zoom * max(0., position.z - 3.2), uu = position.x / len * 6.28318, rk = min(1., dn * .14), rb = (sin(uu * 7. + dn * .12) * 1.3 + sin(uu * 17. - dn * .2) * .7 + sin(uu * 37. + dn * .3) * .3) * rk, rs = (cos(uu * 7. + dn * .12) * 9.1 + cos(uu * 17. - dn * .2) * 11.9 + cos(uu * 37. + dn * .3) * 11.1) * rk * 6.28318 / len; objectNormal = normalize(mix(objectNormal, normalize(vec3(-rs, .55, 1.)), rk));`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= dn * 2.6; transformed.z += rb; vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vAt.z = position.z;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float zoom; uniform vec2 off, cell;').replace('#include <opaque_fragment>', `float deep = zoom * smoothstep(3., 7.5, vAt.z); outgoingLight = mix(outgoingLight, outgoingLight * vec3(.05, .13, .3), sqrt(deep)); vec2 gq = (vAt.xy + off) / cell, gw = fwidth(gq) + 1e-5, gl = 1. - smoothstep(vec2(.5), vec2(1.5), abs(fract(gq - .5) - .5) / gw); outgoingLight += vec3(.2, .62, .8) * max(gl.x, gl.y) * .36 * zoom * smoothstep(3.2, 4.6, vAt.z);\n#include <opaque_fragment>`); };
  const iceM = new T.MeshStandardMaterial({ roughness: .12, metalness: .08, envMapIntensity: 1.5 }), wickM = new T.MeshStandardMaterial({ roughness: .35, metalness: .3 });
  // The candles are lit from inside, and the light lands on the snow around them
  const lit = (mat, k) => { mat.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`); }; }; lit(iceM, .3); lit(wickM, .6);
  const UPC = new T.Color('#00b56b'), DNC = new T.Color('#e5143c'), DNH = new T.Color('#ff3a4e');
  // ── The lift. Cabins ride up and down the mountain behind the run, one for each market on the site, painted in the color its coin has everywhere else (ui.js)
  const LIFTS = [['₿', '#f7931a', '#2e1500'], ['€', '#2f6bff', '#ffe04a'], ['Au', '#ffcf40', '#3d2800'], ['Ξ', '#8f9bff', '#0e1240'], ['$', '#85bb65', '#0c2412'], ['¥', '#ff9dbd', '#4a0f26'], ['S', '#b574ff', '#1d0540'], ['Fr', '#e23b34', '#ffffff']], ROPES = [[-11, -2.4], [-13.4, 2.4]], HIGH = 5.3, EVERY = 23, CN = 24;
  const steelM = new T.MeshStandardMaterial({ color: '#33475f', roughness: .5, metalness: .5 }), signs = canvasTex(128 * LIFTS.length, 128, c => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 104px Archivo, system-ui, sans-serif'; LIFTS.forEach(([t, , ink], i) => { c.fillStyle = ink || '#fff'; c.fillText(t, 128 * i + 64, 70); }); });
  // Lit from a lamp in the roof, with two people riding in each cabin
  const glow = canvasTex(256, 128, c => { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#ffe9b8'); g.addColorStop(.35, '#ffbe62'); g.addColorStop(1, '#7a3d16'); c.fillStyle = g; c.fillRect(0, 0, 256, 128); c.fillStyle = '#2a1a18'; [[70, 52, 17], [176, 60, 15]].forEach(([x, y, a]) => { c.beginPath(); c.arc(x, y, a, 0, TAU); c.fill(); c.beginPath(); c.ellipse(x, y + a + 44, a * 1.9, 44, 0, 0, TAU); c.fill(); }); });
  const box3 = (w, h, d, x, y, z, e = .03) => new RoundedBoxGeometry(w, h, d, 2, e).translate(x, y, z), joinG = list => { const P = [], N = []; list.forEach(g => { const q = g.index ? g.toNonIndexed() : g; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return g; };
  // A cabin hangs from y = 0, the rope: painted shell, lit windows, steel arm
  const shellG = joinG([box3(1.9, .78, 1.3, 0, -2.5, 0, .16), box3(1.86, .2, 1.26, 0, -1.3, 0, .09), ...[-.86, 0, .86].map(x => box3(.1, .8, 1.24, x, -1.75, 0))]), paneG = box3(1.78, .74, 1.14, 0, -1.76, 0, .05), armG = joinG([box3(.09, 1.2, .09, 0, -.62, 0), box3(.62, .13, .16, 0, 0, 0), box3(1.5, .06, .1, 0, -1.17, 0)]), signG = new T.PlaneGeometry(.66, .66).translate(0, -2.5, .665);
  const signM = new T.MeshBasicMaterial({ map: signs, transparent: true, depthWrite: false }); signM.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float slot;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2((uv.x + slot) / ${LIFTS.length}., uv.y);`); };
  const slot = new T.InstancedBufferAttribute(new Float32Array(CN), 1); signG.setAttribute('slot', slot);
  const cabs = [[shellG, new T.MeshStandardMaterial({ roughness: .42, metalness: .05, envMapIntensity: .55 })], [box3(1.74, .15, 1.14, 0, -1.15, 0, .07), capM], [paneG, new T.MeshStandardMaterial({ color: '#1a1410', emissive: '#ffffff', emissiveMap: glow, emissiveIntensity: 1.05, roughness: .2, envMapIntensity: .5 })], [armG, steelM], [signG, signM]].map(([g, m]) => { const o = new T.InstancedMesh(g, m, CN); o.frustumCulled = false; scene.add(o); return o; }), paint = LIFTS.map(q => new T.Color(q[1]).multiplyScalar(.82));
  let span = 1; const rope = x => { const i = Math.floor(x / span), t = x / span - i, a = high(i * span), b = high((i + 1) * span); return mix(a, b, t) + HIGH - 2.6 * t * (1 - t); };
  function lift(mid, half) {
    let i = 0; ROPES.forEach(([z, v], j) => { const run = S.off - v * clock - j * EVERY * .45, k0 = Math.ceil((mid - half + run) / EVERY), k1 = Math.floor((mid + half + run) / EVERY);
      for (let k = k0; k <= k1 && i < CN; k++, i++) { const x = k * EVERY - run, w = mod(k * 2, LIFTS.length) + j; m4.compose(at.set(x, rope(x), z), qa.setFromEuler(eu.set(0, 0, Math.sin(clock * 1.1 + k * 2.1 + j) * .035)), sc.setScalar(1)); cabs.forEach(o => o.setMatrixAt(i, m4)); cabs[0].setColorAt(i, paint[w]); slot.setX(i, w); } });
    cabs.forEach(o => { o.count = i; o.instanceMatrix.needsUpdate = true; }); cabs[0].instanceColor.needsUpdate = slot.needsUpdate = true;
  }
  function course(d, drop) {
    hill.traverse(o => o.geometry?.dispose()); hill.clear(); parts.length = 0; n = drop.n; LEN = n * STEP;
    const cut = k => d[k].slice(drop.a, drop.a + n), c = cut('c'), whole = c[0] - c[n - 1], line = c.map((v, i) => v + whole * i / n);
    // The average is taken around the loop so the join is smooth, then stretched to a slope he can ride, like zooming a chart
    const soft = line.map((_, i) => { let s = 0, w = 0; for (let j = -4; j <= 4; j++) { const k = 5 - Math.abs(j); s += line[mod(i + j, n)] * k; w += k; } return s / w - whole * i / n; });
    let k = FALL * LEN / whole, big = 0; for (let i = 1; i < n; i++) big = Math.max(big, (soft[i - 1] - soft[i]) * k / STEP, (soft[i] - soft[i - 1]) * k / STEP * 1.8); if (big > .52) k *= .52 / big;
    const y = v => (v - soft[0]) * k; Y = soft.map(y); DROP = whole * k; TOP = Math.max(...Y) + LIFT; LOW_Y = Math.min(...Y);
    const NX = Math.round(LEN / .3), zs = []; for (let z = -11; z <= 14.01; z += Math.abs(z) < 2.6 ? .26 : .7) zs.push(z); const NZ = zs.length, P = new Float32Array((NX + 1) * NZ * 3), U = new Float32Array((NX + 1) * NZ * 2), I = [];
    for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) { const x = i / NX * LEN, z = zs[j], q = i * NZ + j; P.set([x, ground(x, z), z], q * 3); U.set([x * .55, z * .55], q * 2); if (i < NX && j < NZ - 1) I.push(q, q + 1, q + NZ, q + 1, q + NZ + 1, q + NZ); }
    const tint = new Float32Array(P.length).fill(1);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('color', new T.BufferAttribute(tint, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    { const N = g.attributes.normal; for (let j = 0; j < NZ; j++) { const b = NX * NZ + j, q = V(N.getX(j) + N.getX(b), N.getY(j) + N.getY(b), N.getZ(j) + N.getZ(b)).normalize(); N.setXYZ(j, q.x, q.y, q.z); N.setXYZ(b, q.x, q.y, q.z); } }
    // The face of the mountain below the run. Only the far view sees it
    const FX = 154, FZ = 16, fp = [], fu = [], ft = [], fi = []; for (let i = 0; i <= FX; i++) for (let j = 0; j <= FZ; j++) { const x = i / FX * LEN, u = x / LEN * TAU, k = j / FZ, rib = (Math.sin(u * 7 + k * 2.4) * 1.5 + Math.sin(u * 17 - k * 5) * .8 + Math.sin(u * 37 + k * 9) * .35) * Math.min(1, k * 3); fp.push(x, ground(x, 14) - k * 46 + rib * .5, 14 + k * 20 + rib); fu.push(x * .55, j * 1.5); ft.push(mix(.97, .3, k ** .7), mix(.99, .5, k ** .7), mix(1, .82, k ** .7)); if (i < FX && j < FZ) { const q = i * (FZ + 1) + j; fi.push(q, q + 1, q + FZ + 1, q + 1, q + FZ + 2, q + FZ + 1); } }
    const face = new T.BufferGeometry(); face.setAttribute('position', new T.Float32BufferAttribute(fp, 3)); face.setAttribute('uv', new T.Float32BufferAttribute(fu, 2)); face.setAttribute('color', new T.Float32BufferAttribute(ft, 3)); face.setIndex(fi); face.computeVertexNormals();
    paper.len.value = LEN; paper.cell.value.set(STEP * 4, Math.max(2, (TOP - LOW_Y) / 7)); paper.off.value.set(0, 0);
    // Towers stand evenly along the hill, with the two ropes hung between them
    span = LEN / Math.max(1, Math.round(LEN / 21)); const steel = [], zm = (ROPES[0][0] + ROPES[1][0]) / 2, zw = ROPES[0][0] - ROPES[1][0];
    for (let x = 0; x < LEN - .1; x += span) { const t = high(x) + HIGH, b = ground(x, zm) - .6; steel.push(new T.CylinderGeometry(.13, .24, t - b, 12).translate(x, (t + b) / 2, zm), box3(.24, .2, zw + .7, x, t + .14, zm)); ROPES.forEach(([z]) => steel.push(box3(1.5, .1, .1, x, t + .06, z), ...[-.55, -.18, .18, .55].map(a => new T.CylinderGeometry(.11, .11, .08, 12).rotateX(Math.PI / 2).translate(x + a, t - .02, z)))); }
    ROPES.forEach(([z]) => steel.push(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 65 }, (_, i) => V(i / 64 * LEN, rope(i / 64 * LEN), z))), 96, .035, 5))); const steelG = joinG(steel);
    for (let copy = -1; copy < 3; copy++) {
      const part = new T.Group(); part.position.set(copy * LEN, -copy * DROP, 0); hill.add(part); parts.push(part); part.add(new T.Mesh(steelG, steelM)); const s = new T.Mesh(g, snowM); s.receiveShadow = true; s.frustumCulled = false; s.renderOrder = 2; part.add(s); part.face = new T.Mesh(face, snowM); part.face.frustumCulled = false; part.face.renderOrder = 2; part.add(part.face);
    }
    restart(); ready = true;
  }

  // ── The cast
  await breathe(); const rider = new T.Group(), spinner = new T.Group(), bot = makeRider('bot'), board = makeBoard(); fuse(board.root); scene.add(rider); rider.add(spinner); spinner.add(bot.root, board.root); bot.root.position.y = -MID; board.root.position.y = -MID + board.H;
  const sled = new T.Group(); sled.add(fuse(makeSled())); scene.add(sled); const men = []; for (let i = 0; i < crew; i++) { await breathe(); const m = makeRider('man', fine); sled.add(m.root); men.push(m); }
  const dogs = []; for (let i = 0; i < DOGS.length; i++) { await breathe(); const d = makeDog(i), g = new T.Group(); d.root.scale.setScalar(BIG); g.add(d.root); scene.add(g); d.at = g; d.tug.set(-.18, .1, 0); dogs.push(d); }
  const ropes = new T.InstancedMesh(new T.CylinderGeometry(.013, .013, 1, 7), new T.MeshStandardMaterial({ color: '#2b2f36', roughness: .9 }), 6), UPV = V(0, 1, 0), dir = V(0, 0, 0); ropes.castShadow = true; ropes.frustumCulled = false; scene.add(ropes);
  const tie = (i, a, b) => { dir.subVectors(b, a); const l = dir.length() || 1; m4.compose(at.addVectors(a, b).multiplyScalar(.5), qa.setFromUnitVectors(UPV, dir.divideScalar(l)), sc.set(big, l, big)); ropes.setMatrixAt(i, m4); };
  // His scarf: a ribbon that follows his neck and streams out behind
  const SN = 16, knots = Array.from({ length: SN }, () => V(0, 0, 0)), sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(SN * 6), 3)); { const i = []; for (let k = 0; k < SN - 1; k++) { const a = k * 2; i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } sg.setIndex(i); }
  const redM = new T.MeshStandardMaterial({ color: '#e0341f', roughness: .85, side: T.DoubleSide }), scarf = new T.Mesh(sg, redM); scarf.castShadow = true; scarf.frustumCulled = false; scene.add(scarf); const ring = new T.Mesh(new T.TorusGeometry(.072, .032, 12, 28), redM); ring.rotation.x = Math.PI / 2; ring.position.set(0, .54, 0); ring.scale.set(1, 1, 1.5); bot.torso.add(ring);

  // ── The sky: twilight, stars and northern lights, painted behind everything
  // The lights are soft, so they are painted small and stretched. Only the stars are drawn at full size
  const heaven = new T.ShaderMaterial({ depthWrite: false, depthTest: false, fog: false, toneMapped: false, uniforms: { t: { value: 0 }, asp: { value: 1.7 }, sx: { value: 0 }, top: { value: .5 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `
    varying vec2 u; uniform float t, asp, sx, top;
    float h(vec2 p){ uvec2 q = uvec2(ivec2(p)) * uvec2(1597334677u, 3812015801u); return float((q.x ^ q.y) * 1597334677u) / 4294967295.; }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float f2(vec2 p){ return n(p) * .6 + n(p * 2.1 + 4.) * .28 + n(p * 4.3 + 9.) * .12; }
    void main(){
      float y = clamp((u.y - top) / (1. - top), 0., 1.), x = (u.x - .5) * asp + sx;
      vec3 c = mix(vec3(.80, .62, .74), vec3(.36, .60, .74), smoothstep(0., .11, y)); c = mix(c, vec3(.07, .33, .50), smoothstep(.1, .42, y)); c = mix(c, vec3(.026, .125, .27), smoothstep(.34, .75, y)); c = mix(c, vec3(.012, .045, .13), smoothstep(.66, 1., y));
      for (int i = 0; i < 3; i++) { float k = float(i), q = x * (1.15 - k * .22) + k * 2.7, low = .30 + k * .13 + (f2(vec2(q * 1.25 + t * .035, k * 5.)) - .5) * .62, d = y - low;
        float ray = .45 + .55 * n(vec2(q * 21. + sin(d * 5. + t * .2), t * .22 + k * 9.)), fine = .8 + .2 * n(vec2(q * 80., t * .4)), patchy = smoothstep(.34, .68, f2(vec2(q * .85 - t * .024, 2. + k * 3.)));
        float a = smoothstep(-.035, .03, d) * exp(-max(d, 0.) * (4.6 - k * .7)) * ray * fine * patchy; vec3 l = mix(vec3(.20, 1., .62), vec3(.16, .72, .95), smoothstep(.0, .22, d)); l = mix(l, vec3(.62, .30, .98), smoothstep(.16, .5, d)); c += l * a * (.72 - k * .12); }
      gl_FragColor = vec4(c, 1.);
    }` });
  const skyT = new T.WebGLRenderTarget(560, 300, { type: T.HalfFloatType, depthBuffer: false }), skyS = new T.Scene(), skyQ = new T.Mesh(new T.PlaneGeometry(2, 2), heaven); skyQ.frustumCulled = false; skyS.add(skyQ);
  const over = new T.ShaderMaterial({ depthWrite: false, fog: false, toneMapped: false, uniforms: { map: { value: skyT.texture }, t: heaven.uniforms.t, asp: heaven.uniforms.asp, sx: heaven.uniforms.sx, top: heaven.uniforms.top }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, .99999, 1.); }', fragmentShader: `
    varying vec2 u; uniform sampler2D map; uniform float t, asp, sx, top;
    float h(vec2 p){ uvec2 q = uvec2(ivec2(p)) * uvec2(1597334677u, 3812015801u); return float((q.x ^ q.y) * 1597334677u) / 4294967295.; }
    void main(){ float y = clamp((u.y - top) / (1. - top), 0., 1.), x = (u.x - .5) * asp + sx; vec3 c = texture2D(map, u).rgb;
      vec2 g = vec2(x * 58., u.y * 58.), id = floor(g); float r = h(id); vec2 o = fract(g) - .5 - (vec2(h(id + 7.), h(id + 13.)) - .5) * .7;
      c += step(.915, r) * smoothstep(.10 * (.45 + fract(r * 91.)), 0., length(o)) * (.55 + .45 * sin(t * (1. + r * 3.) + r * 90.)) * smoothstep(.3, .7, y);
      c += (h(gl_FragCoord.xy) - .5) / 200.; gl_FragColor = vec4(c, 1.); }` });
  const dome = new T.Mesh(new T.PlaneGeometry(2, 2), over); dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome); let skyN = 0;
  const paintSky = () => { if (skyN++ % 3) return; renderer.setRenderTarget(skyT); renderer.render(skyS, cam); renderer.setRenderTarget(null); };

  // ── The peaks: one long range of rock and snow, lit once and then left alone, so it costs almost nothing
  await breathe(); const PW = 150, FW = 96, peaks = new T.Group(), woods = [new T.Group(), new T.Group()], mist = []; scene.add(peaks, ...woods); {
    const cell = new Map(), hash = (a, b) => { const k = a * 4096 + b; let v = cell.get(k); if (v === undefined) { v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; v -= Math.floor(v); cell.set(k, v); } return v; }, noise = (x, y, w) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), a = mod(i, w), b = mod(i + 1, w); return mix(mix(hash(a, j), hash(b, j), u), mix(hash(a, j + 1), hash(b, j + 1), u), v); };
    const tall = (x, z) => { let h = 0, a = 1, f = 9; for (let k = 0; k < 6; k++) { h += a * (1 - Math.abs(noise(x / PW * f, z / PW * f + k * 7, f) * 2 - 1)) ** 1.7; a *= .5; f *= 2; } return h * 9.4 * Math.sin(Math.PI * clamp(z / 34 * .8 + .1)) - 4; };
    const NX = 330, NZ = 34, H = new Float32Array((NX + 1) * (NZ + 1)), C = [], P = [], I = [], sunD = V(-.5, .5, .55).normalize(), warm = V(.8, .25, .3).normalize(), a = V(0, 0, 0), k = new T.Color(), hi = new T.Color('#c4defa'), dim = new T.Color('#2f5f97'), rock = new T.Color('#22466f'), rose = new T.Color('#ffb9cc'), haze = new T.Color('#5a9dbd');
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) H[j * (NX + 1) + i] = i === NX ? H[j * (NX + 1)] : tall(i / NX * PW, j / NZ * 34); const q = (i, j) => H[clamp(j, 0, NZ) * (NX + 1) + mod(i, NX)];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = i / NX * PW, z = j / NZ * 34, h = j === NZ ? -30 : q(i, j); a.set((q(i - 1, j) - q(i + 1, j)) / (2 * PW / NX), 1, (q(i, j - 1) - q(i, j + 1)) / (2 * 34 / NZ)).normalize(); const l = clamp(a.dot(sunD) * 1.2 + .06), bare = ease((.62 - a.y) * 5) * ease((noise(x * .9, z * 2.3 + h, 135) - .3) * 3); P.push(x, h, z - 34); k.copy(dim).lerp(hi, ease(l)).lerp(rock, bare * .7 * (1 - l * .3)).lerp(rose, clamp(a.dot(warm)) * ease((h - 2) / 6) * .75).lerp(haze, clamp(.86 - h * .085, .1, .96)); C.push(k.r, k.g, k.b); if (i < NX && j < NZ) { const v = j * (NX + 1) + i; I.push(v, v + NX + 1, v + 1, v + 1, v + NX + 1, v + NX + 2); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); const mat = new T.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }); [-1, 0, 1].forEach(q => { const o = new T.Mesh(g, mat); o.position.x = q * PW; o.renderOrder = 4; o.frustumCulled = false; peaks.add(o); });
    await breathe();
    // Two wooded ridges between the peaks and the run, each paler with distance
    const tree = (() => { const P = [], C = [], I = [], SEG = 7; [[0, .62, .95], [.5, .5, .85], [.95, .36, .8]].forEach(([y, r, h]) => { const b = P.length / 3; for (let i = 0; i <= SEG; i++) { const t = i / SEG * TAU; P.push(Math.cos(t) * r, y, Math.sin(t) * r); C.push(.62, .62, .62); } P.push(0, y + h, 0); C.push(1.5, 1.5, 1.5); for (let i = 0; i < SEG; i++) I.push(b + i + 1, b + i, b + SEG + 1); }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; })();
    [['#4b88ab', '#33708f', 1.25, 230, 3], ['#8bbad6', '#1d4f6c', 1.7, 190, 5]].forEach(([snow, pine, size, count, sd], w) => {
      const top = x => { const u = x / FW * TAU; return Math.sin(u * 2 + sd) * 1.1 + Math.sin(u * 5 + sd * 2) * .55 + Math.sin(u * 11 + sd) * .18; }, N = 160, P = [], C = [], I = [], cs = new T.Color(snow), cb = new T.Color(w ? '#a9cfe4' : '#6aa8c4'); for (let i = 0; i <= N; i++) { const x = i / N * FW, y = top(x); [[y, cs], [y - 2.2, cb], [y - 14, cb]].forEach(([v, c], j) => { P.push(x, v, j * 1.2); C.push(c.r, c.g, c.b); }); if (i < N) { const q = i * 3; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3, q + 1, q + 2, q + 4, q + 2, q + 5, q + 4); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); const mat = new T.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }), tm = new T.MeshBasicMaterial({ vertexColors: true, color: pine, fog: false, toneMapped: false }), spots = Array.from({ length: count }, (_, i) => { const x = hash(i + 50, sd) * FW, gap = noise(x / 6, sd, 16); return [x, hash(i, sd + 9) * 1.3, size * (.55 + hash(i, sd + 3) * .75) * (gap > .42 ? 1 : .001), hash(i, 4) * 3]; });
      [-1, 0, 1].forEach(q => { const o = new T.Mesh(g, mat), t = new T.InstancedMesh(tree, tm, count); spots.forEach(([x, d, z, ry], i) => { m4.compose(at.set(x, top(x) - d * 1.5 - .1, d + .1), qa.setFromEuler(eu.set(0, ry, 0)), sc.set(z * .8, z, z * .8)); t.setMatrixAt(i, m4); }); o.position.x = t.position.x = q * FW; o.renderOrder = t.renderOrder = 3; o.frustumCulled = t.frustumCulled = false; woods[w].add(o, t); });
    }); sc.set(1, 1, 1); eu.set(0, 0, 0);
  }

  // ── Snow: spray off the edges, and flakes in the air
  const dot = canvasTex(64, 64, c => { const f = c.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.45, 'rgba(255,255,255,.55)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(0, 0, 64, 64); });
  const cloud = (N, size, op) => { const g = new T.BufferGeometry(), p = new Float32Array(N * 3).fill(-999); g.setAttribute('position', new T.BufferAttribute(p, 3)); const o = new T.Points(g, new T.PointsMaterial({ map: dot, size, transparent: true, opacity: op, depthWrite: false, color: '#ffffff' })); o.frustumCulled = false; scene.add(o); return { p, g, o, size }; };
  const SPN = 1500, spray = cloud(SPN, .2, .85), sp = Array.from({ length: SPN }, () => ({ t: 0, p: V(0, 0, 0), v: V(0, 0, 0) })); let si = 0;
  const puff = (x, y, z, k, vx, vy, vz, wide = .08) => { while (k-- > 0) { const s = sp[si = (si + 1) % SPN]; s.t = .35 + Math.random() * .55; s.p.set(x + (Math.random() - .5) * wide * 3, y + Math.random() * .04, z + (Math.random() - .5) * wide); s.v.set(vx * (.4 + Math.random() * .8) + (Math.random() - .5), vy * (.35 + Math.random() * .9), vz * (.3 + Math.random()) + (Math.random() - .5) * .8); } };
  const FN = 700, flakes = cloud(FN, .085, .92), fl = Array.from({ length: FN }, () => [Math.random() * 26, Math.random() * 14, Math.random() * 18, .7 + Math.random() * 1.1, Math.random() * 7]);
  // ── Wind: thin streaks of blown snow racing back past everyone
  const WN = 46, windO = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .3, depthWrite: false, fog: false, map: canvasTex(128, 8, c => { const f = c.createLinearGradient(0, 0, 128, 0); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(.25, 'rgba(255,255,255,1)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(0, 0, 128, 8); }) }), WN), gusts = Array.from({ length: WN }, () => [Math.random() * 40, Math.random() ** 1.6 * 3.4, Math.random() * 9 - 3, 1.2 + Math.random() * 2.6, 3 + Math.random() * 7]); windO.frustumCulled = false; scene.add(windO);
  function wind(dt) { gusts.forEach((q, i) => { q[0] -= q[4] * dt; const x = eye.x - 22 + mod(q[0] - (eye.x + S.off), 40); m4.compose(at.set(x, high(x) + .15 + q[1], q[2]), qa.setFromEuler(eu.set(0, 0, Math.atan(slope(x)))), sc.set(q[3], .02 + q[3] * .006, 1)); windO.setMatrixAt(i, m4); }); windO.instanceMatrix.needsUpdate = true; }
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
  const ramps = Array.from({ length: 6 }, () => { const o = new T.Mesh(rampG, rampM); o.castShadow = o.receiveShadow = true; scene.add(o); return o; }); let plans = [], rampI = 0, showI = 0;
  const kick = x => { for (const p of plans) if (p.ramp && x > p.x0 - RAMP && x <= p.x0) return lip((x - p.x0 + RAMP) / RAMP); return 0; };
  const fly = (name, x0, y0, time, h, s0 = 0, y1 = null) => { const x1 = x0 + SPEED * time * .92, p = { name, x0, x1, y0, y1: y1 ?? high(x1), h, s0, a: Math.atan(slope(x0) + .4), b: Math.atan(slope(x1)) }; plans.push(p); return p; };
  function plan(from) {
    const [kind, name, how] = SHOW[showI % SHOW.length], gap = (showI++ * 37 % 10) * .3;
    if (kind === 'rail' || kind === 'pump') {
      const rail = kind === 'rail', L = rail ? 15.5 : 13, top = rail ? s => .95 + .3 * s : s => .03 + 2.15 * s ** 1.7, s0 = how === 'slide' ? Math.PI / 2 : how === 'back' ? -Math.PI / 2 : 0; let x0 = from + 9 + gap;
      if (rail) { const x1 = x0 + 4.4; fly('hop', x0, high(x0), 4.4 / SPEED / .92, .75, 0, high(x1) + top(0)).s1 = s0; x0 = x1; }
      const r = { name: 'ride', how, x0, x1: x0 + L, top, s0 }, count = Math.round(L / 1.12), d = L / count; plans.push(r); for (let i = 0; i < count; i++) lay(x0 + (i + .5) * d, r, d, !rail);
      return fly(name, r.x1, high(r.x1) + top(1), AIR[name], rail ? .75 + AIR[name] * .4 : 2.2, s0);
    }
    if (kind === 'pogo') { // three candles on springy wicks, each higher than the last
      let x0 = from + 9 + gap, y0 = high(x0); [1.4, 1.95, 2.5].forEach((up, i) => { const time = i ? .5 : .3, x1 = x0 + SPEED * time * .92, mid = x1 + .7, gy = high(mid), ty = gy + up, p = fly(i ? 'boing' : 'hop', x0, y0, time, i ? 1.2 : .8, 0, ty), q = prop('pogo', mid, gy, { w: 1, h: 1.15, d: .84, wr: 1.9, top: up, t: up, tv: 0 });
        if (i === 1) p.s1 = -TAU; if (i === 2) p.f1 = 1; plans.push({ name: 'ride', how: 'pogo', q, x0: x1, x1: x1 + 1.4, s0: 0, top: s => ty - .42 * Math.sin(Math.PI * s) - high(x1 + 1.4 * s) }); x0 = x1 + 1.4; y0 = ty; }); return fly(name, x0, y0, AIR[name], 1.5);
    }
    if (kind === 'wall') { // a bank of candles leaning back. He rides up across their faces
      const N = 11, d = 1.24, x0 = from + 8 + gap, L = N * d - .6, top = s => 1.5 * Math.sin(Math.PI * .58 * s); for (let i = 0; i < N; i++) prop('wall', x0 + (i + .3) * d, high(x0 + (i + .3) * d) - .35, { z: -.34, w: 1.1, h: 2.15 + i * .07 + (i * 37 % 10) * .07, d: .34, up: .35 + (i * 53 % 10) * .07, wr: 1.5, c: i % 3 === 1 ? 0 : 1, g: 0 });
      plans.push({ name: 'ride', how: 'wall', x0, x1: x0 + L, s0: 0, top }); return fly(name, x0 + L, high(x0 + L) + top(1), AIR[name], 1.5);
    }
    if (kind === 'grind') { // one huge candlestick on its side
      const x0 = from + 9 + gap, time = .3, X = x0 + SPEED * time * .92, L = 13.4, W0 = 4.2, s0 = how === 'back' ? -Math.PI / 2 : Math.PI / 2, drop2 = high(X + L) - high(X), line = s => high(X) + drop2 * s; let lift = .3; for (let s = 0; s <= 1; s += .05) lift = Math.max(lift, high(X + L * s) - line(s) + (s * L > W0 - .3 && s * L < L - W0 + .3 ? .36 : .14));
      const r = s => { const u = s * L; return .1 + .34 * (ease((u - W0 + .75) / .7) - ease((u - L + W0) / .6)); }, q = prop('grind', X + L / 2, line(.5) + lift, { w: .86, h: (L - W0 * 2) / Math.cos(Math.atan(drop2 / L)), d: .86, up: W0, dn: W0, wr: 2.4, rz: Math.atan(drop2 / L) - Math.PI / 2, c: 0 });
      fly('hop', x0, high(x0), time, .8, 0, line(0) + lift + r(0)).s1 = s0; plans.push({ name: 'ride', how: 'grind', q, x0: X, x1: X + L, s0, top: s => line(s) + lift + r(s) - high(X + L * s) }); return fly(name, X + L, line(1) + lift + r(1), AIR[name], 1.5 + AIR[name] * .35, s0);
    }
    if (kind === 'vault') { // his hands hold the tip of the wick, so the candle swings over as he goes
      const x0 = from + 9 + gap, time = .32, X = x0 + SPEED * time * .92, R = POLE; let a0 = -1.1, xp = 0, gy = 0; for (; a0 < -.5; a0 += .04) { xp = X + .4 - R * Math.sin(a0); gy = high(xp); if (gy + R * Math.cos(a0) - HANG > high(X) + .45) break; }
      const a1 = .32, L = R * (Math.sin(a1) - Math.sin(a0)), ty = s => gy + R * Math.cos(Math.asin(clamp(Math.sin(a0) + s * L / R, -1, 1))) - HANG, q = prop('vault', xp, gy, { w: .74, h: 1.9, d: .6, wr: 1.9, a: 0, a0, av: 0, free: false });
      fly('hop', x0, high(x0), time, .5, 0, ty(0)).q = q; plans.push({ name: 'ride', how: 'vault', q, x0: X, x1: X + L, s0: 0, top: s => ty(s) - high(X + L * s) }); return fly(name, X + L, ty(1), AIR[name] + .1, 1);
    }
    const x0 = from + RAMP + (kind === 'break' ? 18 : 11) + gap, p = fly(name, x0, high(x0) + lip(1), AIR[name], 1.05 + AIR[name] * .68); if (kind === 'break') { stand(from + 6); stand(from + 12); }
    const r = ramps[rampI++ % ramps.length]; r.position.set(x0, high(x0) - .02, 0); r.rotation.z = Math.atan(slope(x0 - RAMP / 2)); p.ramp = r;
    if (kind === 'slice') { p.side = true; [.33, .66].forEach(s => { const x = mix(x0, p.x1, s), gy = high(x) - .2; prop('slice', x, gy, { w: 1.02, d: .84, h: mix(p.y0, p.y1, s) + 4 * p.h * s * (1 - s) + 1.45 - gy, up: .75, wr: 1.3, c: 0 }); }); }
    if (name === 'super') for (let i = 0; i < 6; i++) { const s = .36 + i * .055; drop(1, mix(x0, p.x1, s) + 1, mix(p.y0, p.y1, s) + 4 * p.h * s * (1 - s) + .7 + (i % 2) * .16, .1); }
    return p;
  }

  // ── Candles he rides. Their tops line up under his board, each lights up as he crosses it and throws out its money
  const RN = 64, stepO = new T.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, .05), iceM, RN), rides = Array.from({ length: RN }, () => ({ on: false, x: 0, y: 0, h: 1, a: 0, d: 1, g: 1, lit: 0, paid: false, grow: false })), rc = new T.Color(), RIDE = new T.Color('#008f4f'), HOT = new T.Color('#00d670'); let rideI = 0; stepO.castShadow = stepO.receiveShadow = true; stepO.frustumCulled = false; for (let i = 0; i < RN; i++) stepO.setColorAt(i, UPC); scene.add(stepO);
  const over2 = (r, x) => high(x) + r.top(clamp((x - r.x0) / (r.x1 - r.x0)));
  function lay(x, r, d, grow) { const q = rides[rideI = (rideI + 1) % RN], y = over2(r, x); q.on = true; q.x = x; q.y = high(x) - .5; q.h = y - q.y; q.a = (over2(r, x + d / 2) - over2(r, x - d / 2)) / d; q.d = d; q.grow = grow; q.g = grow ? 0 : 1; q.lit = 0; q.paid = false; }
  function carry(dt) {
    rides.forEach((q, i) => {
      if (q.on && q.x < S.x - 40) q.on = false; const d = q.x - S.x; if (q.on && q.grow && q.g < 1 && d < 8.5) { if (q.g === 0) puff(q.x, high(q.x) + .1, .3, 16, 1, 3.4, 2, .5); q.g = Math.min(1, q.g + dt * 4.2); }
      if (q.on && !q.paid && d < 0) { q.paid = true; if (d > -2) { q.lit = 1; pay(1, q.x - .4, q.y + q.h + .1, -.35, 1, i); } } q.lit += ((q.paid ? .22 : 0) - q.lit) * Math.min(1, dt * 3.5);
      const u = q.g - 1, k = q.on ? 1 + 2.4 * u ** 3 + 1.4 * u * u : 0, h = Math.max(.001, q.h * k), w = q.on ? q.d * .7 : 0; m4.compose(at.set(q.x, q.y + h / 2, 0), q0, sc.set(w, h, q.on ? .8 : 0)); m4.elements[1] = q.a * w; stepO.setMatrixAt(i, m4); stepO.setColorAt(i, rc.copy(RIDE).lerp(HOT, q.lit));
    }); stepO.instanceMatrix.needsUpdate = stepO.instanceColor.needsUpdate = true;
  }
  // Money he has earned: thrown up around him, then pulled into the pack
  function pay(n, x, y, z, wide = 1, odd = 0) { for (let k = 0; k < n; k++) { const kind = (k + odd) % 2; drop(kind, x + .3, y + k * .06, z); const m = money[kind * MN + nextOf[kind]]; m.got = .001; m.long = .62 + k * .04; if (n > 1) m.v.set(S.v + (Math.random() - .3) * 7, 3.8 + Math.random() * 3, (Math.random() - .6) * 7 * wide); else m.v.set(S.v - 3.2, 5 + Math.random() * 1.6, -1.4 - Math.random()); } }

  // ── Candles he plays with. Each has a body and a wick, and moves in its own way
  const matM = new T.MeshStandardMaterial({ roughness: .5, metalness: 0, envMapIntensity: .35 }); lit(matM, .34);
  const PN = 48, propB = new T.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 3, .05), matM, PN), propW = new T.InstancedMesh(new T.CylinderGeometry(.04, .04, 1, 12), wickM, PN), props = Array.from({ length: PN }, () => ({ on: false, x: 0, y: 0 })), POLE = 5.1, HANG = 1.4, LEAN = .61, GOLD = new T.Color('#ffc53d'); let propI = 0; for (let i = 0; i < PN; i++) { propB.setColorAt(i, UPC); propW.setColorAt(i, UPC); } [propB, propW].forEach(o => { o.castShadow = true; o.frustumCulled = false; scene.add(o); }); propB.receiveShadow = true;
  function prop(kind, x, y, more) { const q = props[propI = (propI + 1) % PN]; for (const k in q) delete q[k]; return Object.assign(q, { on: true, kind, x, y, z: 0, w: 1, h: 1, d: .8, up: 0, dn: 0, wr: 1, rx: 0, rz: 0, c: 1, lit: 0, g: 1, was: false }, more); }
  const sparks = (x, y, z, k) => { while (k-- > 0) { const b = bits[bitI = (bitI + 1) % BN]; b.t = .25 + Math.random() * .35; b.s = .035 + Math.random() * .05; b.g = y; b.p.set(x, y, z); b.v.set(S.v * (.1 + Math.random() * .6), 1 + Math.random() * 4.5, (Math.random() - .3) * 5); b.r.set(0, 0, Math.random() * 6); b.w.set(0, 0, 9); bitO.setColorAt(bitI, GOLD); } bitO.instanceColor.needsUpdate = true; };
  function play(dt, ride) {
    props.forEach((q, i) => {
      if (q.on && q.x < S.x - 40) q.on = false; if (!q.on) { m4.makeScale(0, 0, 0); propB.setMatrixAt(i, m4); propW.setMatrixAt(i, m4); return; }
      const d = q.x - S.x, mine = ride?.q === q, left = q.was && !mine; q.was = mine; let { w, h, up, dn, rx, rz } = q, x = q.x, y = q.y, z = q.z; // x, y, z end up at the middle of the body
      if (q.kind === 'pogo') {
        if (mine) { q.t = S.y - q.y; q.tv = 0; q.lit = 1; } else { if (left) { q.tv = 7; pay(5, q.x, q.y + q.t, 0); puff(q.x, q.y + .1, 0, 30, 1, 3.2, 2.4, .5); } q.tv += ((q.top - q.t) * 420 - q.tv * 7) * dt; q.t += q.tv * dt; }
        w *= 1 + (q.top - q.t) * .28; y = q.y + q.t - h / 2; dn = Math.max(.05, q.t - h + .5); up = mine ? 0 : .7 * ease((Math.abs(d) - 1.6) / 2.2);
      } else if (q.kind === 'wall') {
        if (d < 10 && q.g < 1) { if (!q.g) puff(q.x, q.y + .4, -.3, 12, 1, 3, 2, .5); q.g = Math.min(1, q.g + dt * 3.6); } if (d < 0 && !q.hit) { q.hit = true; if (ride?.how === 'wall') { q.lit = 1; pay(1, q.x - .3, S.y + .3, -.6, 1, i); } } if (q.hit) q.c += (1 - q.c) * Math.min(1, dt * 9);
        const u = q.g - 1, k = Math.max(.01, 1 + 2.2 * u ** 3 + 1.2 * u * u) * (1 + q.lit * .07); h *= k; up *= k; rx = -LEAN; y += Math.cos(LEAN) * h / 2 - Math.sin(LEAN) * q.d / 2; z += -Math.sin(LEAN) * h / 2 - Math.cos(LEAN) * q.d / 2;
      } else if (q.kind === 'grind') {
        if (mine) { const s = clamp((S.x - ride.x0) / (ride.x1 - ride.x0)); q.c = ease((s - .46) * 7); q.lit = .35; sparks(S.x - .1, S.y + .02, .1, 5); const k = Math.floor(s * 7); if (k !== q.k) { q.k = k; pay(1, S.x - .5, S.y + .3, -.3, 1, k); } if (s > .68 && !q.won) { q.won = true; q.lit = 1; pay(5, S.x, S.y + .4, 0); } }
      } else if (q.kind === 'vault') {
        if (mine) { q.a = Math.asin(clamp((S.x + .4 - q.x) / POLE, -1, 1)); q.lit = Math.max(q.lit, .5); } else if (left) { q.free = true; q.av = 2.6; q.lit = 1; pay(8, S.x, S.y + .5, 0); } else if (q.free) { q.av += (-q.a * 55 - q.av * 2.4) * dt; q.a += q.av * dt; } else if (d < 15) q.a = q.a0 * ease((15 - d) / 7);
        rz = -q.a; const r = .55 + h / 2; x += Math.sin(q.a) * r; y += Math.cos(q.a) * r; up = POLE - r - h / 2; dn = 1;
      } else if (q.kind === 'slice') {
        if (d < .35 && !q.cut) { q.cut = true; const at2 = clamp(S.y + .35 - q.y, .6, h - .5), side = i % 2 ? 1 : -1; prop('half', q.x, q.y + at2 + (h - at2) / 2, { z: q.z, w, h: h - at2, d: q.d, up, wr: q.wr, c: 0, v: V(S.v * .5, 4.2, side * 3.4), wx: side * 3.2, wz: -3.4, life: 2, lit: .6 }); q.h = h = at2; q.up = up = 0; q.lit = .8; S.bash = .6; shake = Math.max(shake, .03); pay(5, S.x, S.y + .5, 0); for (let k = 0; k < 16; k++) { const b = bits[bitI = (bitI + 1) % BN]; b.t = .6 + Math.random() * .5; b.s = .05 + Math.random() * .12; b.g = q.y; b.p.set(q.x + Math.random() - .5, q.y + at2, (Math.random() - .5) * .8); b.v.set(S.v * (.4 + Math.random() * .5), 1 + Math.random() * 3, (Math.random() - .5) * 6); b.r.set(1, 2, 3); b.w.set(9, 7, 11); bitO.setColorAt(bitI, DNC); } bitO.instanceColor.needsUpdate = true; }
        y += h / 2;
      } else if (q.kind === 'half') {
        q.v.y -= 11 * dt; q.x += q.v.x * dt; q.y += q.v.y * dt; q.z += q.v.z * dt; q.rx += q.wx * dt; q.rz += q.wz * dt; const gy = ground(q.x, q.z) + q.d * .4; if (q.y < gy) { if (q.v.y < -2) puff(q.x, gy, q.z, 18, 2, 2.4, 1.4, .5); q.y = gy; q.v.y *= -.3; q.v.x *= .6; q.v.z *= .5; q.wx *= .5; q.wz *= .5; } q.life -= dt; if (q.life <= 0) { q.on = false; } const k = clamp(q.life * 3); w *= k; h *= k; up *= k; x = q.x; y = q.y; z = q.z; rx = q.rx; rz = q.rz;
      }
      if (!mine) q.lit *= Math.exp(-dt * 2.6); qa.setFromEuler(eu.set(rx, 0, rz)); m4.compose(at.set(x, y, z), qa, sc.set(w, h, q.d * Math.min(1, w / q.w + .001))); propB.setMatrixAt(i, m4);
      at.set(0, (up - dn) / 2, 0).applyQuaternion(qa); at.x += x; at.y += y; at.z += z; m4.compose(at, qa, sc.set(q.wr, h + up + dn, q.wr)); propW.setMatrixAt(i, m4); rc.copy(DNC).lerp(RIDE, clamp(q.c)).lerp(q.c > .5 ? HOT : DNH, clamp(q.lit) * .7); propB.setColorAt(i, rc); propW.setColorAt(i, rc);
    });
    [propB, propW].forEach(o => { o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; });
  }

  // ── Candles right across his line. He goes straight through them, and the money inside gets pulled into his pack
  const GN = 14, BN = 420, gateB = new T.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 3, .06), iceM, GN), gateC = new T.InstancedMesh(new T.SphereGeometry(1, 20, 8, 0, TAU, 0, Math.PI / 2), capM, GN), gateW = new T.InstancedMesh(new T.CylinderGeometry(.04, .04, 1, 10), wickM, GN), bitM = new T.MeshStandardMaterial({ roughness: .14, metalness: .1, envMapIntensity: 1.7 }); lit(bitM, .28);
  const chunk = new T.DodecahedronGeometry(.55, 0), cp = chunk.attributes.position; for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), k = .72 + .42 * Math.abs(Math.sin(x * 7.1 + y * 13.7 + z * 5.3)); cp.setXYZ(i, x * k, y * k, z * k); } chunk.computeVertexNormals();
  const bitO = new T.InstancedMesh(chunk, bitM, BN); [gateB, gateC, gateW, bitO].forEach(o => { o.frustumCulled = false; o.castShadow = o !== bitO; scene.add(o); }); gateB.receiveShadow = true;
  const gates = Array.from({ length: GN }, (_, i) => ({ on: false, x: 0, y: 0, z: 0, h: 2, up: 0 })), bits = Array.from({ length: BN }, () => ({ t: 0, g: 0, s: .1, p: V(0, 0, 0), v: V(0, 0, 0), r: V(0, 0, 0), w: V(0, 0, 0) })); let gateI = 0, bitI = 0;
  gates.forEach((q, i) => { gateB.setColorAt(i, q.up ? UPC : DNC); gateW.setColorAt(i, q.up ? UPC : DNC); }); for (let i = 0; i < BN; i++) bitO.setColorAt(i, UPC);
  function stand(x) { const q = gates[gateI = (gateI + 1) % GN]; q.on = true; q.x = x; q.z = path(x); q.y = high(x) - .15; q.h = 1.75 + (gateI * 29 % 10) * .085; }
  function smash(q, i) {
    q.on = false; S.bash = 1; shake = Math.max(shake, .045); const c = q.up ? UPC : DNC;
    for (let k = 0; k < 52; k++) { const b = bits[bitI = (bitI + 1) % BN], u = Math.random() - .5, h = Math.random(), w = Math.random() - .5; b.t = .7 + Math.random() * .6; b.s = .06 + Math.random() ** 2.4 * .36; b.g = q.y + .15; b.p.set(q.x + u * .9, q.y + h * q.h, q.z + w * .8); b.v.set(S.v * (.55 + Math.random() * .6), -.4 + h * 2.6 + Math.random() * 1.8, w * 8 + (Math.random() - .5) * 2.5); b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); b.w.set((Math.random() - .5) * 18, (Math.random() - .5) * 18, (Math.random() - .5) * 18); bitO.setColorAt(bitI, c); } bitO.instanceColor.needsUpdate = true;
    puff(q.x, q.y + q.h * .5, q.z, 40, S.v * .7, 3, 1.4, .8); pay(7, q.x, q.y + .7, q.z);
  }
  function glass(dt) {
    gates.forEach((q, i) => { const k = q.on ? 1 : 0; m4.compose(at.set(q.x, q.y + q.h / 2, q.z), q0, sc.set(.92 * k, q.h * k, .78 * k)); gateB.setMatrixAt(i, m4); m4.compose(at.set(q.x, q.y + q.h - .02, q.z), q0, sc.set(.5 * k, .17 * k, .42 * k)); gateC.setMatrixAt(i, m4); m4.compose(at.set(q.x, q.y + q.h + .25, q.z), q0, sc.set(k, .6 * k, k)); gateW.setMatrixAt(i, m4); });
    bits.forEach((b, i) => { let k = 0; if (b.t > 0) { b.t -= dt; b.v.y -= 11 * dt; b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.w, dt); if (b.v.y < 0 && b.p.y < high(b.p.x) + .06) { b.p.y = high(b.p.x) + .06; b.v.y *= -.32; b.v.x *= .72; b.v.z *= .7; b.w.multiplyScalar(.6); } k = b.s * Math.min(1, b.t * 3.5); } m4.compose(at.copy(b.p), qa.setFromEuler(eu.set(b.r.x, b.r.y, b.r.z)), sc.set(k * .62, k * 1.7, k * .5)); bitO.setMatrixAt(i, m4); });
    [gateB, gateC, gateW, bitO].forEach(o => { o.instanceMatrix.needsUpdate = true; });
  }

  // ── The line everyone takes: wide turns on the open snow, dead straight over the jumps
  const open = x => { let k = 1; for (const p of plans) { const d = x < p.x0 - RAMP - .4 ? p.x0 - RAMP - .4 - x : x > p.x1 + .8 ? x - p.x1 - .8 : 0; k = Math.min(k, ease(d / 6)); } return k; };
  const path = x => open(x) * 1.15 * Math.sin((x + S.off) * .33), turnAt = (x, f = path) => (f(x + .2) - f(x - .2)) / .4, bendAt = (x, f = path) => (f(x + .5) - 2 * f(x) + f(x - .5)) / .25;
  // The sled and dogs swing round beside the candles he is using
  const trail = x => { let k = 0; for (const p of plans) if (p.name === 'ride' || p.side) k = Math.max(k, ease((x - p.x0 + 7) / 6.5) * (1 - ease((x - p.x1 - .5) / 7))); return path(x) + k * 1.6; };
  // Anything heavy on the hill: rides the snow, flies off the ramps and comes down under its own weight
  const heavy = () => ({ y: null, vy: 0, a: 0, air: 0, fly: false, flew: false, hit: 0 }), pack = Array.from({ length: 5 }, heavy);
  function fall(o, x, dt) {
    const gy = high(x) + kick(x), vg = (slope(x) + (kick(x) - kick(x - .1)) / .1 * (kick(x) > 0 ? 1 : 0)) * S.v; if (o.y === null) { o.y = gy; o.vy = vg; o.a = Math.atan(vg / S.v); }
    o.vy -= 11 * dt; o.y += o.vy * dt; o.fly = o.y > gy + .05; o.hit = Math.max(0, o.hit - dt * 2.5); o.down = false;
    if (o.y <= gy) { if (o.flew && o.vy < vg - 1.5) { o.down = true; o.hit = 1; } o.y = gy; o.vy = Math.min(vg, 4); o.flew = false; } else if (o.fly) o.flew = true;
    o.air += ((o.fly ? 1 : 0) - o.air) * Math.min(1, dt * 12); o.a += ((o.fly ? Math.atan2(o.vy, S.v) * .7 : Math.atan(vg / S.v)) - o.a) * Math.min(1, dt * 14); return o;
  }

  // ── Motion
  const S = { low: 9, x: 0, y: 0, th: 0, hit: 0, gap: 7.3, slow: 1, v: SPEED, off: 0, bash: 0, w: 0, grip: 0 }; let clock = 0, shake = 0;
  // ── Two views. Far: the whole mountain, held still like a chart while he rides it top to bottom. Near: the tricks. Far first, then about a third of the time
  const C = V(0, 0, 0); let lap = 0, zp = 1, Z = 1, far = 1, big = 1, D0 = 19; // Z: 0 near, 1 far. far: how many times farther than near. big: the cast grows a little in the far view so you can follow them
  function direct(dt) { const K = Math.max(1, Math.round(77 / LEN)), N = K * 3, k = lap % N, want = k < K - 1 || k === N - 1 && S.x > LEN * .9 || k === K - 1 && S.x < LEN * .82, home = k === N - 1 ? 1.5 : .5, cx = LEN * home, cy = (TOP + LOW_Y) / 2 - (home > 1 ? DROP : 0); if (zp === 0) C.set(cx, cy, 0); else if (want) { const e = 1 - Math.exp(-dt * 3.2); C.x += (cx - C.x) * e; C.y += (cy - C.y) * e; } zp = S.near ? 0 : clamp(zp + (want ? dt : -dt) / 1.5); Z = ease(zp); big = 1 + Z * (W > 768 ? .8 : 1.5); }
  const slope = x => (high(x + .3) - high(x - .3)) / .6;
  const spring = (k, d) => { let v = null, u = 0; return (to, dt) => { if (v === null) v = to; u += ((to - v) * k - u * d) * dt; v += u * dt; return v; }; }, sC = spring(150, 16), sL = spring(70, 12), sH = spring(50, 11), sRoll = spring(40, 9), sArm = Array.from({ length: 6 }, () => spring(90, 13)), sCrew = Array.from({ length: 3 }, () => spring(60, 7)), sLean = spring(30, 9);
  function restart() { S.x = 8; S.off = 0; lap = 0; zp = Z = 1; first = true; C.set(LEN / 2, (TOP + LOW_Y) / 2, 0); plans = []; showI = act; gates.forEach(q => { q.on = false; }); rides.forEach(q => { q.on = false; }); props.forEach(q => { q.on = false; }); S.w = S.grip = 0; bits.forEach(q => { q.t = 0; }); money.forEach(q => { q.x = -1e6; }); tracks.forEach(t => t.clear()); let e = S.x - 4; while (e < S.x + 48) e = plan(e).x1; S.th = Math.atan(slope(S.x)); pack.forEach(o => { o.y = null; }); knots.forEach(k => k.set(S.x, high(S.x) + 1.3, 0)); }
  function wrap() { const dy = DROP; S.x -= LEN; S.off += LEN; lap++; C.x -= LEN; C.y += dy; { const o = paper.off.value, q = paper.cell.value; o.set(mod(o.x + LEN, q.x), mod(o.y - dy, q.y)); } pack.forEach(o => { o.y += dy; }); plans.forEach(p => { p.x0 -= LEN; p.x1 -= LEN; if (p.name !== 'ride') { p.y0 += dy; p.y1 += dy; } }); rides.forEach(q => { q.x -= LEN; q.y += dy; }); props.forEach(q => { q.x -= LEN; q.y += dy; }); ramps.forEach(r => { r.position.x -= LEN; r.position.y += dy; }); money.forEach(q => { q.x -= LEN; q.y += dy; }); sp.forEach(q => { q.p.x -= LEN; q.p.y += dy; }); gates.forEach(q => { q.x -= LEN; q.y += dy; }); bits.forEach(q => { q.p.x -= LEN; q.p.y += dy; q.g += dy; }); S.to += dy; knots.forEach(q => { q.x -= LEN; q.y += dy; }); tracks.forEach(t => t.shift(-LEN)); eye.x -= LEN; eye.y += dy; }

  function step(dt) {
    // Time stretches a little at the top of each trick, and he picks up speed where the hill is steep
    const up0 = plans.find(q => S.x >= q.x0 && S.x < q.x1); S.slow += ((up0 && up0.name !== 'hop' && up0.name !== 'boing' && up0.name !== 'ride' ? .9 : 1) - S.slow) * Math.min(1, dt * 5); dt *= S.slow; S.v += (SPEED * (1 + clamp(-slope(S.x) * .4 - .1, -.12, .14)) - S.v) * Math.min(1, dt * 1.5);
    clock += dt; S.x += S.v * dt; if (S.x > LEN) wrap(); direct(dt); if (plans[0] && S.x > plans[0].x1 + 24) plans.shift(); while ((plans.at(-1)?.x1 ?? S.x) < S.x + 48) plan(plans.at(-1)?.x1 ?? S.x);
    const now = plans.find(q => S.x >= q.x0 && S.x < q.x1), ride = now?.name === 'ride' ? now : null, p = ride ? null : now, s = now ? (S.x - now.x0) / (now.x1 - now.x0) : 0, on = ride ? Math.min(ease(s * 9), 1) : 0, how = ride?.how, t = p?.name, was = S.air; S.air = p; const next = plans.find(q => q.x0 > S.x && q.name !== 'ride'), near = next ? next.x0 - S.x : 9;
    if (p) { S.y = mix(p.y0, p.y1, s) + 4 * p.h * s * (1 - s); S.th = mix(p.a, p.b, ease(s)); }
    else if (ride) { S.y = over2(ride, S.x); S.th += (Math.atan((over2(ride, S.x + .3) - over2(ride, S.x - .3)) / .6) - S.th) * Math.min(1, dt * 22); if (was) { S.hit = .7; puff(S.x, S.y + .03, .1, 26, 1.5, 2.2, 1.6, .3); } }
    else { S.y = high(S.x) + kick(S.x); const k = (high(S.x + .3) + kick(Math.min(S.x + .3, near < .3 ? S.x + near : 1e9)) - high(S.x - .3) - kick(S.x - .3)) / .6; S.th += (Math.atan(k) - S.th) * Math.min(1, dt * 20); if (was) { S.hit = 1; shake = .035; puff(S.x, S.y + .03, .1, 60, 1.5, 3, 2, .4); pay(12, S.x, S.y + .15, .1); } }
    S.hit = Math.max(0, S.hit - dt * 2.6); S.bash = Math.max(0, S.bash - dt * 3); let brace = 0; gates.forEach((q, i) => { if (!q.on) return; const d = q.x - S.x; if (d < 1) smash(q, i); else if (d < 3.2) brace = Math.max(brace, ease((3.2 - d) / 2)); }); brace = Math.max(brace, S.bash); const tuck = p ? Math.sin(Math.PI * clamp(s * 1.03)) : 0, turn = ease((s - .08) / .8), carve = now ? 0 : clamp(bendAt(S.x) * -9.5, -1, 1), z = path(S.x), yaw = -Math.atan(turnAt(S.x));
    const mid = Math.sin(Math.PI * turn), rolls = { spin: [-1, 0], spin2: [-2, 0], out: [-1, 0], flip: [0, 1], front: [0, -1], cork: [-1, 1], double: [0, 2] }[t] || [0, 0];
    // Turning: he hops on sideways, holds it along the candles, and keeps turning the same way as he leaves
    const from2 = ride ? ride.s0 : p ? p.s0 : 0, spin = t === 'hop' || t === 'boing' ? (p.s1 || 0) * ease(s) : ride ? from2 : p ? mix(from2, rolls[0] * TAU * (from2 > 0 ? -1 : 1), turn) - (t === 'method' ? tuck * .75 : 0) : 0, press = how === 'press' ? Math.sin(Math.PI * clamp(s * 1.02)) ** .5 : 0;
    const flip = (rolls[1] * turn + (p?.f1 || 0) * ease(s)) * TAU - (t === 'super' ? 1.3 * ease(tuck * 1.25) : 0) + press * .24, roll = sRoll(carve * -.36 - (t === 'method' ? tuck * .5 : 0), dt) + (t === 'cork' ? mid * .55 : 0) + (S.w += ((how === 'wall' ? 1 : 0) - S.w) * Math.min(1, dt * 11)) * (Math.PI / 2 - LEAN); S.y += press * .13; rider.rotation.set(0, yaw, S.th + flip, 'YZX'); const cy = MID * big; rider.scale.setScalar(big); { const tip = S.w * (Math.PI / 2 - LEAN); rider.position.set(S.x - Math.sin(S.th) * cy, S.y + Math.cos(S.th) * cy * Math.cos(tip), z + cy * Math.sin(tip) - S.w * (.34 + (S.y - high(S.x)) * Math.tan(LEAN))); } play(dt, ride); spinner.rotation.set(roll, spin, 0); board.root.rotation.z = p ? Math.sin(Math.PI * clamp(s / .3)) * .16 : 0;
    // Him. Knees soak up the landing; he keeps looking back at the sled
    const back = (Math.sin(clock * .9) > .55 && !now && brace < .1) || how === 'back', cr = Math.min(1.12, sC(Math.min(1.05, .42 + S.hit * .45 + (ride ? .12 : 0) + tuck * (t === 'super' ? -.4 : t === 'method' ? .85 : rolls[1] ? .8 : .45) + (near < 2.6 && !p ? .35 : 0) + brace * .3 + Math.abs(carve) * .1), dt)), lean = sL(p ? .04 : .09 + brace * .14 + (near < 2.6 ? .05 : 0), dt), lift = tuck * (t === 'super' ? 0 : .24), foot = board.H + lift, hl = .86 - cr * .4; S.low = Math.min(S.low, hl); board.root.position.y = -MID + board.H + lift; const up = Math.sin(S.th) * (now ? 0 : .55);
    const hip = V(up * hl * .8 - .01 + lean * .2, foot + hl, -.09 - cr * .12), chest = V(hip.x + up * .35 + lean, hip.y + .455 - cr * .06, hip.z + .1 + cr * .2), grab = (t === 'method' || t === 'spin2' || t === 'cork') && tuck > .25;
    const A = grab ? [[chest.x - .5, chest.y + .36, -.05], [.2, foot + .03, .2]] : t === 'super' && tuck > .2 ? [[chest.x - .22, chest.y + .52, .14], [chest.x + .12, chest.y + .64, .2]] : ride ? [[chest.x - .54, chest.y + .16 + Math.sin(clock * 7) * .05, .1], [chest.x + .5, chest.y + .24 - Math.sin(clock * 7) * .05, .22]] : rolls[1] ? [[chest.x - .3, chest.y - .28, .3], [chest.x + .3, chest.y - .28, .32]] : p ? [[chest.x - .52, chest.y + .06 + tuck * .16, .08], [chest.x + .53, chest.y + .04 + tuck * .22, .18]] : [[mix(chest.x - .5, chest.x + .3, brace), mix(chest.y - .14 + carve * .1, chest.y + .2, brace), mix(.1, .3, brace)], [mix(chest.x + .5, chest.x + .42, brace), mix(chest.y - .04 - carve * .1, chest.y + .06, brace), .24]];
    const hands = [0, 1].map(i => V(sArm[i * 3](A[i][0], dt), sArm[i * 3 + 1](A[i][1], dt) + Math.cos(clock * 2.9 + i) * .015, sArm[i * 3 + 2](A[i][2], dt)));
    // Both hands on the tip of the wick
    { const q = how === 'vault' ? ride.q : t === 'hop' && p.q && s > .45 ? p.q : null; S.grip += ((q ? 1 : 0) - S.grip) * Math.min(1, dt * 24); if (q) S.pole = q; if (S.grip > .02 && S.pole) { rider.updateMatrixWorld(true); [.05, .34].forEach((e, i) => { const r = POLE - e; bot.root.worldToLocal(at.set(S.pole.x + Math.sin(S.pole.a) * r, S.pole.y + Math.cos(S.pole.a) * r, 0)); hands[1 - i].lerp(at, S.grip); }); } }
    bot.pose({ hip, chest, turn: .42, hipTurn: .12, look: [sH(back ? -1.05 : p ? .35 : .72, dt), .06 + tuck * .2, -up * .2], hands, feet: [V(-.27, foot, 0), V(.27, foot, 0)], footTurn: [-.12, .3], knees: [V(-.4, 0, 1), V(.45, 0, 1)] });
    if (how === 'vault' || how === 'grind') ; else if (how === 'wall') puff(S.x - .3, S.y + .05, rider.position.z - .6, 6, 4, 2.4, 3, .2); else if (ride) puff(S.x - .3, S.y + .02, .2, 5, 5, 1.8, 2.4, .3); else if (!p) { const e = Math.abs(carve); puff(S.x - .4, S.y + .02, z + Math.sign(carve) * .13, 4 + (e * 10 | 0), 3.4, 1.5 + e * 2.8, Math.sign(carve) * (.5 + e * 2.6), .14); }
    tracks[0].add(S.x - .5, path(S.x - .5), !now);

    // The sled swings through the same turns. The dogs close in, then he gets away again
    S.gap = 7.35 + Math.sin(clock * .45) * .75 + Math.sin(clock * .19 + 1) * .35; const sx = S.x - S.gap * big, o = fall(pack[4], sx, dt), sz = trail(sx), sy = -Math.atan(turnAt(sx, trail)), tip = sLean(clamp(bendAt(sx, trail) * 2.6, -.26, .26), dt);
    if (o.down) { puff(sx, o.y + .05, sz, 46, 2.4, 2.4, 1.2, .8); shake = Math.max(shake, .02); } sled.scale.setScalar(big); sled.position.set(sx, o.y, sz); sled.rotation.set(tip * .55 + Math.sin(clock * 3.1) * .015, sy, o.a, 'YZX');
    if (!o.fly) { puff(sx + .8, o.y + .02, sz + .3, 4, 3, 2, 1.8); puff(sx + .8, o.y + .02, sz - .3, 2, 3, 1.8, -1.6); puff(sx - 1.7, o.y + .02, sz, 1 + Math.abs(tip) * 14 | 0, 1.4, 1.6, -tip * 9, .5); } [.28, -.28].forEach((w, i) => tracks[i + 1].add(sx - 1.6, trail(sx - 1.6) + w, !o.fly));
    const jolt = o.hit * .06 - o.air * .05, near2 = ease((7.4 - S.gap) / .7), shout = ease((Math.sin(clock * .8 + .5) - .1) * 2.4);
    men.forEach((m, i) => {
      const k = sCrew[i](-jolt, dt), b = Math.sin(clock * (5 + i) + i * 2) * .012, w = clock * 6.5, yaw2 = Math.PI / 2, sway = tip * .5;
      if (i === 2) { // the driver, on the runners behind the bar, bending into every turn
        const H = V(-1.45 - o.air * .05, .87 + b + k - Math.abs(tip) * .35, -sway * .5), C = V(H.x + .24, H.y + .455, -sway * 1.3), f = [mix(-1.13, C.x + .42 + Math.sin(w) * .05, shout), mix(1.08, C.y + .4 + Math.cos(w) * .05, shout), mix(-.18, -.34, shout)];
        m.pose({ hip: H, chest: C, turn: yaw2, hipTurn: yaw2, look: [yaw2 - .12 + Math.sin(clock * 1.3) * .1, .1, tip * .4], hands: [V(-1.13, 1.08, .18), V(...f)], feet: [V(-1.5, .062, .28), V(-1.42, .062, -.28)], footTurn: [yaw2, yaw2], knees: [V(1, 0, .3), V(1, 0, -.3)] }); return;
      }
      const mx = i ? -.36 : .42, H = V(mx, .44 + b + k + o.air * .05, 0), C = V(mx + (i ? .1 : .16 + near2 * .1), H.y + .455, -sway * .8), aim = i ? 0 : near2;
      const reach = i ? [[mx + .34, H.y + .2, .3], [mx + .34, H.y + .2, -.3]] : [[mx + .3 + aim * .32, C.y - .12 + aim * (.26 + Math.sin(w) * .04), .26], [mx + .3, H.y + .16, -.3]];
      m.pose({ hip: H, chest: C, turn: yaw2, hipTurn: yaw2, look: [yaw2 - (i ? .45 : .12) + Math.sin(clock * 1.3 + i) * .12, .02, tip * .5 + Math.sin(clock * 2 + i) * .04], hands: reach.map(q => V(...q)), feet: [V(mx + .62, .35, .18), V(mx + .62, .35, -.18)], footTurn: [yaw2, yaw2], knees: [V(.4, 1, .35), V(.4, 1, -.35)] });
    });
    // The team. Every stride covers real ground, so no paw slides
    dogs.forEach((d, i) => {
      const ahead = DOGS[i][0] * big, side = DOGS[i][1] * big, x = sx + ahead + Math.sin(clock * 1.1 + i * 2.1) * .07, q = fall(pack[i], x, dt), h = Math.atan(turnAt(x, trail)), z = trail(x) + side * Math.cos(h); d.at.scale.setScalar(big); d.at.position.set(x - side * Math.sin(h), q.y, z); d.at.rotation.set(0, -h, q.a, 'YZX');
      d.run((x + S.off) * 1.55 + i * 1.7, q.air, clamp(bendAt(x, trail) * -1.9, -.35, .35) + (i < 2 ? Math.sin(clock * .9 + i) * .08 : Math.sin(clock * .6 + i) * .16), i < 2 ? Math.max(0, Math.sin(clock * 13 + i * 2)) * ease((Math.sin(clock * 1.1 + i * 1.6) - .3) * 3) : 0);
      if (q.down) puff(x + .4, q.y + .03, z, 12, 2, 1.8, 1.2, .3); else if (!q.fly) puff(x - .35, q.y + .02, z, Math.random() < .8 ? 2 : 1, 3, 1.9, side * 3, .1);
    });
    sled.updateMatrixWorld(true); let from = V(1.46, .4, 0).applyMatrix4(sled.matrixWorld), n2 = 0;
    for (const pair of [[2, 3], [0, 1]]) { const t = pair.map(i => { const d = dogs[i]; d.at.updateMatrixWorld(true); return d.bone.back.localToWorld(at.copy(d.tug)).clone(); }), mid = t[0].clone().add(t[1]).multiplyScalar(.5); mid.x -= .35 * big; mid.y -= .16 * big; tie(n2++, from, mid); t.forEach(q => tie(n2++, mid, q)); from = mid; } ropes.instanceMatrix.needsUpdate = true;

    // Scarf
    bot.torso.updateWorldMatrix(true, false); const neck = V(0, .54, -.05).applyMatrix4(bot.torso.matrixWorld), sp3 = sg.attributes.position; knots[0].copy(neck); for (let k = 1; k < SN; k++) { const a = knots[k - 1], b = knots[k], w = clock * 11 - k * .75; at.set(a.x - 1, a.y + .32 + Math.sin(w) * .42, a.z - .12 + Math.cos(w * .8) * .3).sub(a).normalize().multiplyScalar(.062 * big).add(a); b.lerp(at, .55); b.sub(a).setLength(.062 * big).add(a); } for (let k = 0; k < SN; k++) { const q = knots[k], w = (.055 + k * .0015) * big, tw = Math.sin(clock * 6 - k * .4) * .5; sp3.setXYZ(k * 2, q.x, q.y + w * Math.cos(tw), q.z + w * Math.sin(tw)); sp3.setXYZ(k * 2 + 1, q.x, q.y - w * Math.cos(tw), q.z - w * Math.sin(tw)); } sp3.needsUpdate = true; sg.computeVertexNormals();

    glass(dt); carry(dt); wind(dt);
    // Money
    money.forEach((q, i) => { const note = i >= MN, o = note ? notes : coins, j = i % MN; let k = 1; if (!q.got && q.x < S.x + .15 && q.x > S.x - 1) { q.got = .001; q.long = .34; q.v.set(SPEED - .6, 2.2 + Math.random(), -.6 - Math.random()); } if (q.got) { q.got += dt; const u = q.got / q.long; if (u >= 1) { q.x = -1e6; q.got = 0; } else { const px = rider.position.x - .15, py = rider.position.y + .35; q.v.y -= 9 * dt; q.x = mix(q.x + q.v.x * dt, px, u * u * .5); q.y = mix(q.y + q.v.y * dt, py, u * u * .5); q.z = mix(q.z + q.v.z * dt, z - .42, Math.min(1, u * 1.6) ** 2 * .4); k = (1.2 + Math.sin(u * Math.PI) * .35) * (1 - u ** 3); } }
      eu.set(note ? Math.sin(clock * 2 + q.s) * .3 : 0, note ? Math.sin(clock * 1.4 + q.s) * .5 : clock * 3.2 + q.x * .5, note ? Math.sin(clock * 1.7 + q.s) * .25 : 0); m4.compose(at.set(q.x, q.y + (q.got ? 0 : Math.sin(clock * 2.4 + q.s) * .03), q.z), qa.setFromEuler(eu), sc.setScalar(k * big)); o.setMatrixAt(j, m4); }); coins.instanceMatrix.needsUpdate = notes.instanceMatrix.needsUpdate = true;

    sp.forEach((q, i) => { if (q.t > 0) { q.t -= dt; q.v.y -= 6.5 * dt; q.v.multiplyScalar(1 - dt * 1.2); q.p.addScaledVector(q.v, dt); spray.p.set([q.p.x, q.p.y, q.p.z], i * 3); } else spray.p[i * 3 + 1] = -999; }); spray.g.attributes.position.needsUpdate = true;
    fl.forEach((q, i) => { q[1] -= q[3] * dt; q[0] -= (SPEED * .1 + q[3]) * dt; flakes.p.set([F.x + (-16 + mod(q[0] - (eye.x + S.off) * .85, 26)) * far, F.y + (-6 + mod(q[1] - eye.y * .85, 14)) * far, (-7 + q[2] + Math.sin(clock + q[4]) * .2) * far], i * 3); }); flakes.g.attributes.position.needsUpdate = true;
  }

  // ── Camera: ahead of him and off to the side, looking back up the hill at the sled
  const eye = V(0, 0, 0), F = V(0, 0, 0), look = V(0, 0, 0); let W = 1, H = 1, first = true, mx = 0, px = 0;
  if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; }, { passive: true });
  function film(dt) {
    const wide = W > 768, line = high(S.x - 3.2) + .9 + (S.sep || 0) * .8; if (first) { eye.set(S.x, line, 0); S.ey = S.tv = 0; S.to = line; first = false; } eye.x = S.x; { const to = mix(line, S.y + .9, .45), k = 30, h = Math.min(.05, dt); if (dt > 0) { S.tv += ((to - (S.to ?? to)) / dt - S.tv) * Math.min(1, dt * 4); S.to = to; } S.ey += ((to - eye.y) * k - (S.ey - S.tv) * 2 * Math.sqrt(k)) * h; eye.y += S.ey * h; if (Math.abs(to - eye.y) > 4) { eye.y = to; S.ey = S.tv; } }
    px += (mx - px) * Math.min(1, dt * 3); shake *= Math.exp(-dt * 7); const sw = Math.sin(clock * .17 - .6), j = Math.sin(clock * 47) * shake;
    // The far view backs up until the whole chart fits under the buttons
    // On the steepest part the sled is high above him, so the camera gives them more room
    S.sep = mix(S.sep ?? 0, clamp(((pack[4].y ?? S.y) - S.y - 1.8) / 2.4), Math.min(1, dt * 2.5)); D0 = (wide ? 19 : 22) * (1 + S.sep * .32); const D1 = Math.max((TOP - LOW_Y + 3) / (wide ? .42 : .36), LEN * 1.04 / cam.aspect) / (2 * Math.tan(cam.fov * Math.PI / 360)), D = D0 * (D1 / D0) ** Z, f = (D - D0) / (D1 - D0), n1 = 1 - f; far = D / D0; F.set(mix(eye.x, C.x, f), mix(eye.y, C.y, f), 0);
    if (wide) { cam.position.set(F.x + (-1.5 + sw * 1.2) * n1 + px * 2.4 * far, F.y + mix(2.7, D1 * .11, f) + j, D + sw * 2.1 * n1); look.set(F.x + (-3.3 + sw * .3) * n1, F.y + .1, 0); } else { cam.position.set(F.x + (9 + sw * .6) * n1, F.y + mix(3.3, D1 * .11, f) + j, D + sw * 1.2 * n1); look.set(F.x - 2.9 * n1, F.y - .1, 0); }
    paper.zoom.value = f; scene.fog.near = 24 + (D - 16); scene.fog.far = 82 + (D - 16) * 2.2; spray.o.material.size = spray.size * far ** .6; flakes.o.material.size = flakes.size * far ** .85;
    const reach = LEN * .5 + (wide ? 7 : 9), lo = F.x - Math.min((wide ? 31 : 35) * far, mix(99, reach, f)), hi2 = F.x + Math.min(28 * far, mix(99, reach, f)); parts.forEach(o => { o.visible = o.position.x < hi2 && o.position.x + LEN > lo; o.face.visible = Z > 0 && cam.aspect < 1.6; });
    lift(F.x, mix(30, LEN * .5 + 9, f)); const odo = F.x + S.off, ps = mix(1, 2.5, f), ws = mix(1, 1.9, f); peaks.scale.setScalar(ps); woods.forEach(g => g.scale.setScalar(ws)); peaks.position.set(F.x - mod(odo * .1, PW) * ps, F.y - 2.6 * ps, -44); woods[0].position.set(F.x - mod(odo * .3, FW) * ws, F.y - 2.5 * ws, -27); woods[1].position.set(F.x - mod(odo * .52 + 40, FW) * ws, F.y - 3.6 * ws, -16); heaven.uniforms.t.value = clock; heaven.uniforms.asp.value = W / H; heaven.uniforms.sx.value = odo * .0022; heaven.uniforms.top.value = wide ? .515 : .425;
    peaks.children.forEach(o => { const x = (peaks.position.x - F.x) / ps + o.position.x, r = 66 * Math.max(1, far * .6 / ps); o.visible = x < r && x + PW > -r; }); woods.forEach(g => g.children.forEach(o => { const x = (g.position.x - F.x) / ws + o.position.x, r = 52 * Math.max(1, far * .7 / ws); o.visible = x < r && x + FW > -r; }));
    cam.lookAt(look); cam.setViewOffset(W, H, 0, -H * (wide ? .2 : .235), W, H); { const s = far ** .95, t = sun.shadow.camera; sun.target.position.set(mix(S.x - 3.6, C.x, f), F.y - .6, 0); sun.position.set(sun.target.position.x - 9.4 * s, F.y - .6 + 12.6 * s, 6 * s); if (S.sh !== s) { S.sh = s; t.left = -11 * s; t.right = 10 * s; t.top = 10 * s; t.bottom = -9 * s; t.far = 46 * s; sun.shadow.normalBias = .03 * s; t.updateProjectionMatrix(); } } fill.target.position.copy(sun.target.position); fill.position.set(S.x + 6, S.y + 5, 9);
  }
  // Sharpness follows the screen, up to what this device can draw smoothly. It never drops below LOW, so it never looks blocky
  let budget = 2.5e6, slow = 0, warm = 30, pace = 1 / 60, trial = null, settled = false, seen = true, last = 0, even = 1 / 60, raf = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, real = () => devicePixelRatio || 1, LOW = () => Math.min(real(), 1.35), sharp = () => Math.max(LOW(), Math.min(real(), 2, Math.sqrt(budget / (W * H))));
  const draw = () => { paintSky(); renderer.render(scene, cam); }, fit = () => { W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; cam.aspect = W / H; cam.fov = W > 768 ? 32 : 40; renderer.setPixelRatio(sharp()); renderer.setSize(W, H, false); if (ready && !raf) { film(0); draw(); } };
  new ResizeObserver(fit).observe(box); fit();
  // When frames come late, try a little less sharpness, then a lot less. If neither helps (a browser saving battery caps every page at 30), put it back and stop trying
  function tune(dt) {
    if (settled || warm-- > 0) return; pace += (dt - pace) * .1;
    if (trial) { if (++trial.n < 28) return; if (pace > trial.pace * .96) { if (!trial.deep && sharp() > LOW() * 1.08) { trial.n = 0; trial.deep = true; budget = LOW() ** 2 * W * H; fit(); return; } budget = trial.budget; settled = true; fit(); } trial = null; slow = 0; return; }
    slow = pace > .0182 ? slow + 1 : Math.max(0, slow - 1); if (slow > 20 && sharp() > LOW() + .01) { trial = { n: 0, pace, budget }; budget = sharp() ** 2 * W * H * .87; fit(); }
  }
  function tick(now) { raf = 0; if (!seen || document.hidden) return; const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; even += (dt - even) * .15; if (ready) { const k = Math.max(1, Math.ceil(even / .021)); for (let i = 0; i < k; i++) step(even / k); film(even); draw(); } tune(dt); raf = requestAnimationFrame(tick); }
  const go = () => { if (calm || raf || !seen || document.hidden) return; last = performance.now(); raf = requestAnimationFrame(tick); }; document.addEventListener('visibilitychange', go);
  const run = (k, d = 1 / 60) => { for (let i = 0; i < k; i++) { step(d); film(d); } draw(); };
  const api = { course: async (d, q) => { course(d, q); if (calm) { run(150); return; } await breathe(); film(0); await renderer.compileAsync(scene, cam); go(); }, show: on => { seen = on; go(); }, run, run1: (k, d = 1 / 60) => { for (let i = 0; i < k; i++) { step(d); film(d); } }, quiet: k => { for (let i = 0; i < k; i++) step(1 / 60); }, hold: () => { seen = false; }, state: S, plans: () => plans, cam, draw, canvas }; return api;
}

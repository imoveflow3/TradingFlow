// The home page chase: a robot snowboards down a real price drop, picking up cash, with a masked crew and their huskies behind him.
// The candles are real hours. The snow he rides follows their average, so the hill is the chart.
import { T, RoundedBoxGeometry, canvasTex, makeRider, makeBoard, makeSled, makeDog, outdoors } from './cast.js';
export { dress } from './cast.js';

const STEP = 1.75, BARS = 44, FALL = .34, LIFT = .7, MID = .86, TAU = Math.PI * 2, SPEED = 7.6, RAMP = 2.6, DOGS = [[3.95, .3], [3.9, -.3], [2.5, .32], [2.55, -.32]], BIG = 1.22;
const V = (x, y, z) => new T.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = v => { v = clamp(v); return v * v * (3 - 2 * v); }, mod = (a, n) => ((a % n) + n) % n;
const SHOW = [['spin', 1.05], ['grab', 1.1], ['flip', 1.2], ['hop', .6], ['grab', 1.1], ['spin', 1.05], ['flip', 1.2]];

/** The cleanest fall among some markets' hourly candles: { k, a, n, from, to, pct } or null. */
export function steepest(rows) {
  for (const n of [BARS, 34, 24]) { let best = null; for (const { k, hour: d } of rows) { if (!d?.c || d.c.length < n) continue;
    for (let a = 0; a + n <= d.c.length; a += 2) { const w = d.c.slice(a, a + n), v = (w[0] - w.at(-1)) / (Math.max(...w) - Math.min(...w) || 1); if (!best || v > best.v) best = { k, a, n, v, from: d.t[a], to: d.t[a + n - 1], pct: (w.at(-1) / w[0] - 1) * 100 }; } }
    if (best?.v > .25) return best; }
  return null;
}

/** Built in small steps with a breath between them, so the page never freezes while it gets ready. */
const breathe = () => new Promise(r => setTimeout(r));
export async function startChase(box, { crew = 3, fine = .0155 } = {}) {
  const canvas = document.createElement('canvas'), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); canvas.setAttribute('aria-hidden', 'true'); box.append(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.03; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 1, 170); scene.environment = outdoors(renderer); scene.environmentIntensity = .6; scene.fog = new T.Fog('#6fa9c6', 24, 82);
  const sun = new T.DirectionalLight('#e6efff', 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .03; sun.shadow.radius = 3; Object.assign(sun.shadow.camera, { left: -10, right: 9, top: 9, bottom: -8, near: 1, far: 44 });
  const fill = new T.DirectionalLight('#ffb3c9', 1.1), glowUp = new T.HemisphereLight('#58e6c4', '#5b8fd0', .55); scene.add(sun, sun.target, fill, fill.target, glowUp);
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), qa = new T.Quaternion(), eu = new T.Euler(), sc = V(1, 1, 1), at = V(0, 0, 0), NO = V(0, 0, 0);

  // ── The hill. It repeats: where one copy of the chart ends, the next starts at the same height
  let Y = [], B = [], n = 0, LEN = 1, DROP = 0, ready = false;
  const curve = (A, f) => { const i = Math.floor(f), t = f - i, v = j => A[mod(j, n)] - Math.floor(j / n) * DROP, a = v(i - 1), b = v(i), c = v(i + 1), d = v(i + 2); return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }, high = x => curve(Y, x / STEP);
  const across = z => z < -4 ? -.34 * (-4 - z) ** 1.4 : z > 2.2 ? -.13 * (z - 2.2) ** 1.6 : 0;
  const lump = (x, z) => { const u = x / LEN * TAU, far = clamp((Math.abs(z) - 1) / 3); return (Math.sin(u * 9 + z * .8) * .07 + Math.sin(u * 23 - z * 1.7) * .035) * far + Math.sin(u * 61 + z * 5) * .008 + Math.sin(u * 97 - z * 9) * .005; };
  // Behind the run the snow climbs to the foot of every candle, so they stand in it
  const ground = (x, z) => { const a = high(x); return (z < -1.35 ? mix(a, clamp(curve(B, x / STEP - .5), a - .9, a + 3.4), ease((-1.35 - z) / 1.35)) : a) + across(z) + lump(x, z); };
  const hill = new T.Group(); scene.add(hill);
  const speck = canvasTex(256, 256, (c, w) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, w); for (let i = 0; i < 5200; i++) { const v = 70 + Math.random() * 130; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 2, 1 + Math.random() * 2); } }, false); speck.wrapS = speck.wrapT = T.RepeatWrapping;
  const snowM = new T.MeshStandardMaterial({ color: '#cfe0f8', roughness: .74, bumpMap: speck, bumpScale: 1.8, envMapIntensity: .8, vertexColors: true }), rampM = snowM.clone(), capM = new T.MeshStandardMaterial({ color: '#e9f3ff', roughness: .8 }); rampM.vertexColors = false;
  const iceM = new T.MeshPhysicalMaterial({ roughness: .16, metalness: .05, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.25 }), wickM = new T.MeshStandardMaterial({ roughness: .35, metalness: .3 });
  // The candles are lit from inside, and the light lands on the snow around them
  const lit = (mat, k) => { mat.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`); }; }; lit(iceM, .3); lit(wickM, .6);
  const haloM = new T.MeshBasicMaterial({ map: canvasTex(128, 128, c => { const f = c.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgba(255,255,255,.55)'); f.addColorStop(.4, 'rgba(255,255,255,.2)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(0, 0, 128, 128); }), transparent: true, opacity: .6, blending: T.AdditiveBlending, depthWrite: false, fog: false }), haloG = new T.PlaneGeometry(1, 1);
  const UPC = new T.Color('#00b56b'), DNC = new T.Color('#e5143c');
  function course(d, drop) {
    hill.traverse(o => o.geometry?.dispose()); hill.clear(); n = drop.n; LEN = n * STEP;
    const cut = k => d[k].slice(drop.a, drop.a + n), o = cut('o'), h = cut('h'), l = cut('l'), c = cut('c'), whole = c[0] - c[n - 1], line = c.map((v, i) => v + whole * i / n);
    // The average is taken around the loop so the join is smooth, then stretched to a slope he can ride, like zooming a chart
    const soft = line.map((_, i) => { let s = 0, w = 0; for (let j = -4; j <= 4; j++) { const k = 5 - Math.abs(j); s += line[mod(i + j, n)] * k; w += k; } return s / w - whole * i / n; });
    let k = FALL * LEN / whole, big = 0; for (let i = 1; i < n; i++) big = Math.max(big, (soft[i - 1] - soft[i]) * k / STEP, (soft[i] - soft[i - 1]) * k / STEP * 1.8); if (big > .52) k *= .52 / big;
    const y = v => (v - soft[0]) * k; Y = soft.map(y); DROP = whole * k; B = o.map((v, i) => y(Math.min(v, c[i])) + LIFT + .1);
    const NX = Math.round(LEN / .22), zs = []; for (let z = -11; z <= 14.01; z += Math.abs(z) < 2.6 ? .2 : .5) zs.push(z); const NZ = zs.length, P = new Float32Array((NX + 1) * NZ * 3), U = new Float32Array((NX + 1) * NZ * 2), I = [];
    for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) { const x = i / NX * LEN, z = zs[j], q = i * NZ + j; P.set([x, ground(x, z), z], q * 3); U.set([x * .55, z * .55], q * 2); if (i < NX && j < NZ - 1) I.push(q, q + 1, q + NZ, q + 1, q + NZ + 1, q + NZ); }
    const tint = new Float32Array(P.length), white = new T.Color('#fff'), tc = new T.Color(); for (let i = 0; i < P.length; i += 3) { const u = P[i] / STEP - .5, k = Math.round(u), j = mod(k, n), e = Math.exp(-((u - k) ** 2) * 3 - ((P[i + 2] + 2.7) / 1.25) ** 2); tc.copy(white).lerp(c[j] >= o[j] ? UPC : DNC, e * .62); tint.set([tc.r, tc.g, tc.b], i); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('color', new T.BufferAttribute(tint, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    { const N = g.attributes.normal; for (let j = 0; j < NZ; j++) { const b = NX * NZ + j, q = V(N.getX(j) + N.getX(b), N.getY(j) + N.getY(b), N.getZ(j) + N.getZ(b)).normalize(); N.setXYZ(j, q.x, q.y, q.z); N.setXYZ(b, q.x, q.y, q.z); } }
    const bodyG = new RoundedBoxGeometry(1, 1, 1, 2, .05), capG = new T.SphereGeometry(1, 20, 8, 0, TAU, 0, Math.PI / 2), wickG = new T.CylinderGeometry(.035, .035, 1, 10);
    for (let copy = -1; copy < 2; copy++) {
      const part = new T.Group(); part.position.set(copy * LEN, -copy * DROP, 0); hill.add(part); const s = new T.Mesh(g, snowM); s.receiveShadow = true; s.frustumCulled = false; part.add(s);
      const body = new T.InstancedMesh(bodyG, iceM, n), wick = new T.InstancedMesh(wickG, wickM, n), cap = new T.InstancedMesh(capG, capM, n * 2), halo = new T.InstancedMesh(haloG, haloM, n);
      for (let i = 0; i < n; i++) { const x = i * STEP + STEP / 2, a = y(o[i]) + LIFT, b = y(c[i]) + LIFT, tall = Math.max(.12, Math.abs(a - b)), top = Math.max(a, b), z = -3.1 - (i * 7 % 3) * .12, col = c[i] >= o[i] ? UPC : DNC, hi = y(h[i]) + LIFT, lo = y(l[i]) + LIFT;
        m4.compose(at.set(x, (a + b) / 2, z), q0, sc.set(1.02, tall, .72)); body.setMatrixAt(i, m4); body.setColorAt(i, col); m4.compose(at.set(x, (hi + lo) / 2, z), q0, sc.set(1, Math.max(.05, hi - lo), 1)); wick.setMatrixAt(i, m4); wick.setColorAt(i, col);
        m4.compose(at.set(x, (a + b) / 2, z - .5), q0, sc.set(3.4, tall + 2.6, 1)); halo.setMatrixAt(i, m4); halo.setColorAt(i, col); m4.compose(at.set(x, top - .015, z), q0, sc.set(.545, .13 + (i * 5 % 4) * .025, .39)); cap.setMatrixAt(i * 2, m4); m4.compose(at.set(x, hi - .02, z), q0, sc.set(.075, .075, .075)); cap.setMatrixAt(i * 2 + 1, m4); }
      [body, wick, cap].forEach(q => { q.castShadow = true; q.frustumCulled = false; part.add(q); }); body.receiveShadow = true; halo.frustumCulled = false; part.add(halo);
    }
    restart(); ready = true;
  }

  // ── The cast
  await breathe(); const rider = new T.Group(), spinner = new T.Group(), bot = makeRider('bot'), board = makeBoard(); scene.add(rider); rider.add(spinner); spinner.add(bot.root, board.root); bot.root.position.y = -MID; board.root.position.y = -MID + board.H;
  const sled = new T.Group(); sled.add(makeSled()); scene.add(sled); const men = []; for (let i = 0; i < crew; i++) { await breathe(); const m = makeRider('man', fine); sled.add(m.root); men.push(m); }
  const dogs = []; for (let i = 0; i < DOGS.length; i++) { await breathe(); const d = makeDog(i), g = new T.Group(); d.root.scale.setScalar(BIG); g.add(d.root); scene.add(g); d.at = g; d.tug.set(-.18, .1, 0); dogs.push(d); }
  const ropes = new T.InstancedMesh(new T.CylinderGeometry(.013, .013, 1, 7), new T.MeshStandardMaterial({ color: '#2b2f36', roughness: .9 }), 6), UPV = V(0, 1, 0), dir = V(0, 0, 0); ropes.castShadow = true; ropes.frustumCulled = false; scene.add(ropes);
  const tie = (i, a, b) => { dir.subVectors(b, a); const l = dir.length() || 1; m4.compose(at.addVectors(a, b).multiplyScalar(.5), qa.setFromUnitVectors(UPV, dir.divideScalar(l)), sc.set(1, l, 1)); ropes.setMatrixAt(i, m4); };
  // His scarf: a ribbon that follows his neck and streams out behind
  const SN = 16, knots = Array.from({ length: SN }, () => V(0, 0, 0)), sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(SN * 6), 3)); { const i = []; for (let k = 0; k < SN - 1; k++) { const a = k * 2; i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } sg.setIndex(i); }
  const redM = new T.MeshStandardMaterial({ color: '#e0341f', roughness: .85, side: T.DoubleSide }), scarf = new T.Mesh(sg, redM); scarf.castShadow = true; scarf.frustumCulled = false; scene.add(scarf); const ring = new T.Mesh(new T.TorusGeometry(.072, .032, 12, 28), redM); ring.rotation.x = Math.PI / 2; ring.position.set(0, .54, 0); ring.scale.set(1, 1, 1.5); bot.torso.add(ring);

  // ── The sky: twilight, stars and northern lights, painted behind everything
  const heaven = new T.ShaderMaterial({ depthWrite: false, depthTest: false, fog: false, toneMapped: false, uniforms: { t: { value: 0 }, asp: { value: 1.7 }, sx: { value: 0 }, top: { value: .5 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `
    varying vec2 u; uniform float t, asp, sx, top;
    float h(vec2 p){ uvec2 q = uvec2(ivec2(p)) * uvec2(1597334677u, 3812015801u); return float((q.x ^ q.y) * 1597334677u) / 4294967295.; }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float f2(vec2 p){ return n(p) * .6 + n(p * 2.1 + 4.) * .28 + n(p * 4.3 + 9.) * .12; }
    void main(){
      float y = clamp((u.y - top) / (1. - top), 0., 1.), x = (u.x - .5) * asp + sx;
      vec3 c = mix(vec3(.80, .62, .74), vec3(.36, .60, .74), smoothstep(0., .11, y)); c = mix(c, vec3(.07, .33, .50), smoothstep(.1, .42, y)); c = mix(c, vec3(.026, .125, .27), smoothstep(.34, .75, y)); c = mix(c, vec3(.012, .045, .13), smoothstep(.66, 1., y));
      vec2 g = vec2(x * 58., u.y * 58.), id = floor(g); float r = h(id); vec2 o = fract(g) - .5 - (vec2(h(id + 7.), h(id + 13.)) - .5) * .7;
      c += step(.915, r) * smoothstep(.10 * (.45 + fract(r * 91.)), 0., length(o)) * (.55 + .45 * sin(t * (1. + r * 3.) + r * 90.)) * smoothstep(.3, .7, y);
      for (int i = 0; i < 3; i++) { float k = float(i), q = x * (1.15 - k * .22) + k * 2.7, low = .30 + k * .13 + (f2(vec2(q * 1.25 + t * .035, k * 5.)) - .5) * .62, d = y - low;
        float ray = .45 + .55 * n(vec2(q * 21. + sin(d * 5. + t * .2), t * .22 + k * 9.)), fine = .8 + .2 * n(vec2(q * 80., t * .4)), patchy = smoothstep(.34, .68, f2(vec2(q * .85 - t * .024, 2. + k * 3.)));
        float a = smoothstep(-.035, .03, d) * exp(-max(d, 0.) * (4.6 - k * .7)) * ray * fine * patchy; vec3 l = mix(vec3(.20, 1., .62), vec3(.16, .72, .95), smoothstep(.0, .22, d)); l = mix(l, vec3(.62, .30, .98), smoothstep(.16, .5, d)); c += l * a * (.72 - k * .12); }
      c += (h(gl_FragCoord.xy) - .5) / 200.; gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`.replace('#include <colorspace_fragment>', '') });
  const dome = new T.Mesh(new T.PlaneGeometry(2, 2), heaven); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // ── The peaks: one long range of rock and snow, lit once and then left alone, so it costs almost nothing
  await breathe(); const PW = 150, FW = 96, peaks = new T.Group(), woods = [new T.Group(), new T.Group()], mist = []; scene.add(peaks, ...woods); {
    const cell = new Map(), hash = (a, b) => { const k = a * 4096 + b; let v = cell.get(k); if (v === undefined) { v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; v -= Math.floor(v); cell.set(k, v); } return v; }, noise = (x, y, w) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), a = mod(i, w), b = mod(i + 1, w); return mix(mix(hash(a, j), hash(b, j), u), mix(hash(a, j + 1), hash(b, j + 1), u), v); };
    const tall = (x, z) => { let h = 0, a = 1, f = 9; for (let k = 0; k < 6; k++) { h += a * (1 - Math.abs(noise(x / PW * f, z / PW * f + k * 7, f) * 2 - 1)) ** 1.7; a *= .5; f *= 2; } return h * 9.4 * Math.sin(Math.PI * clamp(z / 34 * .8 + .1)) - 4; };
    const NX = 400, NZ = 40, H = new Float32Array((NX + 1) * (NZ + 1)), C = [], P = [], I = [], sunD = V(-.5, .5, .55).normalize(), warm = V(.8, .25, .3).normalize(), a = V(0, 0, 0), k = new T.Color(), hi = new T.Color('#c4defa'), dim = new T.Color('#2f5f97'), rock = new T.Color('#22466f'), rose = new T.Color('#ffb9cc'), haze = new T.Color('#5a9dbd');
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) H[j * (NX + 1) + i] = i === NX ? H[j * (NX + 1)] : tall(i / NX * PW, j / NZ * 34); const q = (i, j) => H[clamp(j, 0, NZ) * (NX + 1) + mod(i, NX)];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = i / NX * PW, z = j / NZ * 34, h = j === NZ ? -30 : q(i, j); a.set((q(i - 1, j) - q(i + 1, j)) / (2 * PW / NX), 1, (q(i, j - 1) - q(i, j + 1)) / (2 * 34 / NZ)).normalize(); const l = clamp(a.dot(sunD) * 1.2 + .06), bare = ease((.62 - a.y) * 5) * ease((noise(x * .9, z * 2.3 + h, 135) - .3) * 3); P.push(x, h, z - 34); k.copy(dim).lerp(hi, ease(l)).lerp(rock, bare * .7 * (1 - l * .3)).lerp(rose, clamp(a.dot(warm)) * ease((h - 2) / 6) * .75).lerp(haze, clamp(.86 - h * .085, .1, .96)); C.push(k.r, k.g, k.b); if (i < NX && j < NZ) { const v = j * (NX + 1) + i; I.push(v, v + NX + 1, v + 1, v + 1, v + NX + 1, v + NX + 2); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); const mat = new T.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }); [-1, 0, 1].forEach(q => { const o = new T.Mesh(g, mat); o.position.x = q * PW; o.frustumCulled = false; peaks.add(o); });
    await breathe();
    // Two wooded ridges between the peaks and the run, each paler with distance
    const tree = (() => { const P = [], C = [], I = [], SEG = 7; [[0, .62, .95], [.5, .5, .85], [.95, .36, .8]].forEach(([y, r, h]) => { const b = P.length / 3; for (let i = 0; i <= SEG; i++) { const t = i / SEG * TAU; P.push(Math.cos(t) * r, y, Math.sin(t) * r); C.push(.62, .62, .62); } P.push(0, y + h, 0); C.push(1.5, 1.5, 1.5); for (let i = 0; i < SEG; i++) I.push(b + i + 1, b + i, b + SEG + 1); }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; })();
    [['#4b88ab', '#33708f', 1.25, 230, 3], ['#8bbad6', '#1d4f6c', 1.7, 190, 5]].forEach(([snow, pine, size, count, sd], w) => {
      const top = x => { const u = x / FW * TAU; return Math.sin(u * 2 + sd) * 1.1 + Math.sin(u * 5 + sd * 2) * .55 + Math.sin(u * 11 + sd) * .18; }, N = 160, P = [], C = [], I = [], cs = new T.Color(snow), cb = new T.Color(w ? '#a9cfe4' : '#6aa8c4'); for (let i = 0; i <= N; i++) { const x = i / N * FW, y = top(x); [[y, cs], [y - 2.2, cb], [y - 14, cb]].forEach(([v, c], j) => { P.push(x, v, j * 1.2); C.push(c.r, c.g, c.b); }); if (i < N) { const q = i * 3; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3, q + 1, q + 2, q + 4, q + 2, q + 5, q + 4); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); const mat = new T.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }), tm = new T.MeshBasicMaterial({ vertexColors: true, color: pine, fog: false, toneMapped: false }), spots = Array.from({ length: count }, (_, i) => { const x = hash(i + 50, sd) * FW, gap = noise(x / 6, sd, 16); return [x, hash(i, sd + 9) * 1.3, size * (.55 + hash(i, sd + 3) * .75) * (gap > .42 ? 1 : .001), hash(i, 4) * 3]; });
      [-1, 0, 1].forEach(q => { const o = new T.Mesh(g, mat), t = new T.InstancedMesh(tree, tm, count); spots.forEach(([x, d, z, ry], i) => { m4.compose(at.set(x, top(x) - d * 1.5 - .1, d + .1), qa.setFromEuler(eu.set(0, ry, 0)), sc.set(z * .8, z, z * .8)); t.setMatrixAt(i, m4); }); o.position.x = t.position.x = q * FW; o.frustumCulled = t.frustumCulled = false; woods[w].add(o, t); });
    }); sc.set(1, 1, 1); eu.set(0, 0, 0);
  }

  // ── Snow: spray off the edges, and flakes in the air
  const dot = canvasTex(64, 64, c => { const f = c.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.45, 'rgba(255,255,255,.55)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(0, 0, 64, 64); });
  const cloud = (N, size, op) => { const g = new T.BufferGeometry(), p = new Float32Array(N * 3).fill(-999); g.setAttribute('position', new T.BufferAttribute(p, 3)); const o = new T.Points(g, new T.PointsMaterial({ map: dot, size, transparent: true, opacity: op, depthWrite: false, color: '#ffffff' })); o.frustumCulled = false; scene.add(o); return { p, g }; };
  const SPN = 900, spray = cloud(SPN, .2, .85), sp = Array.from({ length: SPN }, () => ({ t: 0, p: V(0, 0, 0), v: V(0, 0, 0) })); let si = 0;
  const puff = (x, y, z, k, vx, vy, vz, wide = .08) => { while (k-- > 0) { const s = sp[si = (si + 1) % SPN]; s.t = .35 + Math.random() * .55; s.p.set(x + (Math.random() - .5) * wide * 3, y + Math.random() * .04, z + (Math.random() - .5) * wide); s.v.set(vx * (.4 + Math.random() * .8) + (Math.random() - .5), vy * (.35 + Math.random() * .9), vz * (.3 + Math.random()) + (Math.random() - .5) * .8); } };
  const FN = 700, flakes = cloud(FN, .085, .92), fl = Array.from({ length: FN }, () => [Math.random() * 26, Math.random() * 14, Math.random() * 18, .7 + Math.random() * 1.1, Math.random() * 7]);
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
  const kick = x => { for (const p of plans) if (x > p.x0 - RAMP && x <= p.x0) return lip((x - p.x0 + RAMP) / RAMP); return 0; };
  function plan(from) {
    const [name, time] = SHOW[showI++ % SHOW.length], x0 = from + RAMP + 8.5 + (showI * 37 % 10) * .4, x1 = x0 + SPEED * time, p = { name, x0, x1, y0: high(x0) + lip(1), y1: high(x1), h: name === 'hop' ? .45 : .72 + time * .5, a: Math.atan(slope(x0) + .42), b: Math.atan(slope(x1)) }; plans.push(p);
    const r = ramps[rampI++ % ramps.length]; r.position.set(x0, high(x0), 0); r.rotation.z = Math.atan(slope(x0 - RAMP / 2)); p.ramp = r; r.position.y = high(x0) - .02;
    for (let x = from + 1.4; x < x0 - .6; x += 1.15) drop(0, x, high(x) + kick(x) + .95, path(x) + .12); for (let s = .1; s < .95; s += name === 'hop' ? .3 : .135) drop((s * 100 | 0) % 2 || name === 'hop' ? 0 : 1, mix(x0, x1, s), mix(p.y0, p.y1, s) + 4 * p.h * s * (1 - s) + 1.05, .12); return p;
  }

  // ── The line everyone takes: wide turns on the open snow, dead straight over the jumps
  const open = x => { let k = 1; for (const p of plans) { const d = x < p.x0 - RAMP - .4 ? p.x0 - RAMP - .4 - x : x > p.x1 + .8 ? x - p.x1 - .8 : 0; k = Math.min(k, ease(d / 4.5)); } return k; };
  const path = x => open(x) * .92 * Math.sin((x + S.off) * .56), turnAt = x => (path(x + .2) - path(x - .2)) / .4, bendAt = x => (path(x + .5) - 2 * path(x) + path(x - .5)) / .25;
  // Anything heavy on the hill: rides the snow, flies off the ramps and comes down under its own weight
  const heavy = () => ({ y: null, vy: 0, a: 0, air: 0, fly: false, flew: false, hit: 0 }), pack = Array.from({ length: 5 }, heavy);
  function fall(o, x, dt) {
    const gy = high(x) + kick(x), vg = (slope(x) + (kick(x + .05) - kick(x - .05)) / .1) * S.v; if (o.y === null) { o.y = gy; o.vy = vg; o.a = Math.atan(vg / S.v); }
    o.vy -= 11 * dt; o.y += o.vy * dt; o.fly = o.y > gy + .05; o.hit = Math.max(0, o.hit - dt * 2.5); o.down = false;
    if (o.y <= gy) { if (o.flew && o.vy < vg - 1.5) { o.down = true; o.hit = 1; } o.y = gy; o.vy = Math.min(vg, 3.6); o.flew = false; } else if (o.fly) o.flew = true;
    o.air += ((o.fly ? 1 : 0) - o.air) * Math.min(1, dt * 9); o.a += ((o.fly ? Math.atan2(o.vy, S.v) * .7 : Math.atan(vg / S.v)) - o.a) * Math.min(1, dt * 9); return o;
  }

  // ── Motion
  const S = { low: 9, x: 0, y: 0, th: 0, hit: 0, gap: 7.3, slow: 1, v: SPEED, off: 0 }; let clock = 0, shake = 0;
  const slope = x => (high(x + .3) - high(x - .3)) / .6;
  const spring = (k, d) => { let v = null, u = 0; return (to, dt) => { if (v === null) v = to; u += ((to - v) * k - u * d) * dt; v += u * dt; return v; }; }, sC = spring(150, 16), sL = spring(70, 12), sH = spring(50, 11), sRoll = spring(40, 9), sArm = Array.from({ length: 6 }, () => spring(90, 13)), sCrew = Array.from({ length: 3 }, () => spring(60, 7)), sLean = spring(30, 9);
  function restart() { S.x = 14; S.off = 0; plans = []; money.forEach(q => { q.x = -1e6; }); tracks.forEach(t => t.clear()); let e = S.x; for (let i = 0; i < 3; i++) e = plan(e).x1; S.th = Math.atan(slope(S.x)); pack.forEach(o => { o.y = null; }); knots.forEach(k => k.set(S.x, high(S.x) + 1.3, 0)); }
  function wrap() { const dy = DROP; S.x -= LEN; S.off += LEN; pack.forEach(o => { o.y += dy; }); plans.forEach(p => { p.x0 -= LEN; p.x1 -= LEN; p.y0 += dy; p.y1 += dy; }); ramps.forEach(r => { r.position.x -= LEN; r.position.y += dy; }); money.forEach(q => { q.x -= LEN; q.y += dy; }); sp.forEach(q => { q.p.x -= LEN; q.p.y += dy; }); knots.forEach(q => { q.x -= LEN; q.y += dy; }); tracks.forEach(t => t.shift(-LEN)); eye.x -= LEN; eye.y += dy; }

  function step(dt) {
    // Time stretches a little at the top of each trick, and he picks up speed where the hill is steep
    const up0 = plans.find(q => S.x >= q.x0 && S.x < q.x1); S.slow += ((up0 && up0.name !== 'hop' ? .7 : 1) - S.slow) * Math.min(1, dt * 5); dt *= S.slow; S.v += (SPEED * (1 + clamp(-slope(S.x) * .4 - .1, -.12, .14)) - S.v) * Math.min(1, dt * 1.5);
    clock += dt; S.x += S.v * dt; if (S.x > LEN) wrap(); if (plans[0] && S.x > plans[0].x1 + 24) plans.shift(); while (plans.filter(q => q.x0 > S.x).length < 2) plan(plans.at(-1)?.x1 ?? S.x);
    const p = plans.find(q => S.x >= q.x0 && S.x < q.x1), s = p ? (S.x - p.x0) / (p.x1 - p.x0) : 0, t = p?.name, was = S.air; S.air = !!p; const next = plans.find(q => q.x0 > S.x), near = next ? next.x0 - S.x : 9;
    if (p) { S.y = mix(p.y0, p.y1, s) + 4 * p.h * s * (1 - s); S.th = mix(p.a, p.b, ease(s)); }
    else { S.y = high(S.x) + kick(S.x); const k = (high(S.x + .3) + kick(Math.min(S.x + .3, near < .3 ? S.x + near : 1e9)) - high(S.x - .3) - kick(S.x - .3)) / .6; S.th += (Math.atan(k) - S.th) * Math.min(1, dt * 16); if (was) { S.hit = 1; shake = .035; puff(S.x, S.y + .03, .1, 46, 1.5, 2.6, 1.6, .3); } }
    S.hit = Math.max(0, S.hit - dt * 2.6); const tuck = p ? Math.sin(Math.PI * clamp(s * 1.03)) : 0, turn = ease((s - .08) / .8), carve = p ? 0 : clamp(bendAt(S.x) * -4.2, -1, 1), z = path(S.x), yaw = -Math.atan(turnAt(S.x));
    const spin = t === 'spin' ? -turn * TAU : 0, flip = t === 'flip' ? turn * TAU : 0, roll = sRoll(carve * -.36, dt); rider.rotation.set(0, yaw, S.th + flip, 'YZX'); const cy = MID; rider.position.set(S.x - Math.sin(S.th) * cy, S.y + Math.cos(S.th) * cy, z); spinner.rotation.set(roll, spin, 0); board.root.rotation.z = p ? Math.sin(Math.PI * clamp(s / .3)) * .16 : 0;
    // Him. Knees soak up the landing; he keeps looking back at the sled
    const back = Math.sin(clock * .9) > .55 && !p, cr = Math.min(1.12, sC(Math.min(1.05, .42 + S.hit * .45 + tuck * (t === 'grab' ? .85 : t === 'flip' ? .8 : .45) + (near < 1.6 && !p ? .35 : 0) + Math.abs(carve) * .1), dt)), lean = sL(p ? .04 : .06 + (near < 1.6 ? .05 : 0), dt), lift = tuck * .24, foot = board.H + lift, hl = .86 - cr * .4; S.low = Math.min(S.low, hl); board.root.position.y = -MID + board.H + lift; const up = Math.sin(S.th) * (p ? 0 : .55);
    const hip = V(up * hl * .8 - .01 + lean * .2, foot + hl, -.09 - cr * .12), chest = V(hip.x + up * .35 + lean, hip.y + .455 - cr * .06, hip.z + .1 + cr * .2), grab = t === 'grab' && tuck > .25;
    const A = grab ? [[chest.x - .5, chest.y + .36, -.05], [.2, foot + .03, .2]] : t === 'flip' ? [[chest.x - .3, chest.y - .28, .3], [chest.x + .3, chest.y - .28, .32]] : p ? [[chest.x - .52, chest.y + .06 + tuck * .16, .08], [chest.x + .53, chest.y + .04 + tuck * .22, .18]] : [[chest.x - .5, chest.y - .14 + carve * .1, .1], [chest.x + .5, chest.y - .04 - carve * .1, .24]];
    const hands = [0, 1].map(i => V(sArm[i * 3](A[i][0], dt), sArm[i * 3 + 1](A[i][1], dt) + Math.cos(clock * 2.9 + i) * .015, sArm[i * 3 + 2](A[i][2], dt)));
    bot.pose({ hip, chest, turn: .42, hipTurn: .12, look: [sH(back ? -1.05 : p ? .35 : .72, dt), .06 + tuck * .2, -up * .2], hands, feet: [V(-.27, foot, 0), V(.27, foot, 0)], footTurn: [-.12, .3], knees: [V(-.4, 0, 1), V(.45, 0, 1)] });
    if (!p) { const e = Math.abs(carve); puff(S.x - .4, S.y + .02, z + Math.sign(carve) * .13, 2 + (e * 9 | 0), 1.6, 1.2 + e * 2.4, Math.sign(carve) * (.5 + e * 2.6), .14); }
    tracks[0].add(S.x - .5, path(S.x - .5), !p);

    // The sled swings through the same turns. The dogs close in, then he gets away again
    S.gap = 7.35 + Math.sin(clock * .45) * .75 + Math.sin(clock * .19 + 1) * .35; const sx = S.x - S.gap, o = fall(pack[4], sx, dt), sz = path(sx), sy = -Math.atan(turnAt(sx)), tip = sLean(clamp(bendAt(sx) * 1.1, -.24, .24), dt);
    if (o.down) { puff(sx, o.y + .05, sz, 46, 2.4, 2.4, 1.2, .8); shake = Math.max(shake, .02); } sled.position.set(sx, o.y, sz); sled.rotation.set(tip * .55 + Math.sin(clock * 3.1) * .015, sy, o.a, 'YZX');
    if (!o.fly) { puff(sx + .8, o.y + .02, sz + .3, 2, 1, 1.5, 1.4); puff(sx + .8, o.y + .02, sz - .3, 1, 1, 1.3, -1.2); puff(sx - 1.7, o.y + .02, sz, 1 + Math.abs(tip) * 14 | 0, 1.4, 1.6, -tip * 9, .5); } [.28, -.28].forEach((w, i) => tracks[i + 1].add(sx - 1.6, path(sx - 1.6) + w, !o.fly));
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
      const [ahead, side] = DOGS[i], x = sx + ahead + Math.sin(clock * 1.1 + i * 2.1) * .07, q = fall(pack[i], x, dt), h = Math.atan(turnAt(x)), z = path(x) + side * Math.cos(h); d.at.position.set(x - side * Math.sin(h), q.y, z); d.at.rotation.set(0, -h, q.a, 'YZX');
      d.run((x + S.off) * 2.15 + i * 1.7, q.air, clamp(bendAt(x) * -.8, -.35, .35) + (i < 2 ? Math.sin(clock * .9 + i) * .08 : Math.sin(clock * .6 + i) * .16), i < 2 ? Math.max(0, Math.sin(clock * 13 + i * 2)) * ease((Math.sin(clock * 1.1 + i * 1.6) - .3) * 3) : 0);
      if (q.down) puff(x + .4, q.y + .03, z, 12, 2, 1.8, 1.2, .3); else if (!q.fly) puff(x - .35, q.y + .02, z, Math.random() < .55 ? 1 : 0, 1.8, 1.5, side * 2, .1);
    });
    sled.updateMatrixWorld(true); let from = V(1.46, .4, 0).applyMatrix4(sled.matrixWorld), n2 = 0;
    for (const pair of [[2, 3], [0, 1]]) { const t = pair.map(i => { const d = dogs[i]; d.at.updateMatrixWorld(true); return d.bone.back.localToWorld(at.copy(d.tug)).clone(); }), mid = t[0].clone().add(t[1]).multiplyScalar(.5); mid.x -= .35; mid.y -= .16; tie(n2++, from, mid); t.forEach(q => tie(n2++, mid, q)); from = mid; } ropes.instanceMatrix.needsUpdate = true;

    // Scarf
    bot.torso.updateWorldMatrix(true, false); const neck = V(0, .54, -.05).applyMatrix4(bot.torso.matrixWorld), sp3 = sg.attributes.position; knots[0].copy(neck); for (let k = 1; k < SN; k++) { const a = knots[k - 1], b = knots[k], w = clock * 11 - k * .75; at.set(a.x - 1, a.y + .32 + Math.sin(w) * .42, a.z - .12 + Math.cos(w * .8) * .3).sub(a).normalize().multiplyScalar(.062).add(a); b.lerp(at, .55); b.sub(a).setLength(.062).add(a); } for (let k = 0; k < SN; k++) { const q = knots[k], w = .055 + k * .0015, tw = Math.sin(clock * 6 - k * .4) * .5; sp3.setXYZ(k * 2, q.x, q.y + w * Math.cos(tw), q.z + w * Math.sin(tw)); sp3.setXYZ(k * 2 + 1, q.x, q.y - w * Math.cos(tw), q.z - w * Math.sin(tw)); } sp3.needsUpdate = true; sg.computeVertexNormals();

    // Money
    money.forEach((q, i) => { const note = i >= MN, o = note ? notes : coins, j = i % MN; let k = 1; if (!q.got && q.x < S.x + .15 && q.x > S.x - 1) { q.got = .001; q.v.set(SPEED - .6, 2.2 + Math.random(), -.6 - Math.random()); } if (q.got) { q.got += dt; const u = q.got / .34; if (u >= 1) { q.x = -1e6; q.got = 0; } else { const px = rider.position.x - .15, py = rider.position.y + .35; q.v.y -= 9 * dt; q.x = mix(q.x + q.v.x * dt, px, u * u * .5); q.y = mix(q.y + q.v.y * dt, py, u * u * .5); q.z += q.v.z * dt; k = (1 + Math.sin(u * Math.PI) * .25) * (1 - u ** 2); } }
      eu.set(note ? Math.sin(clock * 2 + q.s) * .3 : 0, note ? Math.sin(clock * 1.4 + q.s) * .5 : clock * 3.2 + q.x * .5, note ? Math.sin(clock * 1.7 + q.s) * .25 : 0); m4.compose(at.set(q.x, q.y + (q.got ? 0 : Math.sin(clock * 2.4 + q.s) * .03), q.z), qa.setFromEuler(eu), sc.setScalar(k)); o.setMatrixAt(j, m4); }); coins.instanceMatrix.needsUpdate = notes.instanceMatrix.needsUpdate = true;

    sp.forEach((q, i) => { if (q.t > 0) { q.t -= dt; q.v.y -= 6.5 * dt; q.v.multiplyScalar(1 - dt * 1.2); q.p.addScaledVector(q.v, dt); spray.p.set([q.p.x, q.p.y, q.p.z], i * 3); } else spray.p[i * 3 + 1] = -999; }); spray.g.attributes.position.needsUpdate = true;
    fl.forEach((q, i) => { q[1] -= q[3] * dt; q[0] -= (SPEED * .1 + q[3]) * dt; flakes.p.set([eye.x - 16 + mod(q[0] - (eye.x + S.off) * .85, 26), eye.y - 6 + mod(q[1] - eye.y * .85, 14), -7 + q[2] + Math.sin(clock + q[4]) * .2], i * 3); }); flakes.g.attributes.position.needsUpdate = true;
  }

  // ── Camera: ahead of him and off to the side, looking back up the hill at the sled
  const eye = V(0, 0, 0), look = V(0, 0, 0); let W = 1, H = 1, first = true, mx = 0, px = 0;
  if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; }, { passive: true });
  function film(dt) {
    const wide = W > 768, line = high(S.x - 3.2) + .9; if (first) { eye.set(S.x, line, 0); S.ey = 0; first = false; } eye.x = S.x; { const to = mix(line, S.y + .9, .45), k = 26; S.ey += ((to - eye.y) * k - S.ey * 2 * Math.sqrt(k)) * Math.min(.05, dt); eye.y += S.ey * Math.min(.05, dt); if (Math.abs(to - eye.y) > 4) eye.y = to; }
    px += (mx - px) * Math.min(1, dt * 3); shake *= Math.exp(-dt * 7); const sw = Math.sin(clock * .17 - .6), j = Math.sin(clock * 47) * shake;
    if (wide) { cam.position.set(eye.x - 1.3 + sw * 1.1 + px * 2.2, eye.y + 2.3 + j, 16.2 + sw * 2.1); look.set(eye.x - 3 + sw * .3, eye.y + .1, 0); } else { cam.position.set(eye.x + 8.2 + sw * .6, eye.y + 3 + j, 18.6 + sw * 1.2); look.set(eye.x - 3.3, eye.y - .1, 0); }
    const odo = eye.x + S.off; peaks.position.set(eye.x - mod(odo * .1, PW), eye.y - 2.6, -44); woods[0].position.set(eye.x - mod(odo * .3, FW), eye.y - 2.5, -27); woods[1].position.set(eye.x - mod(odo * .52 + 40, FW), eye.y - 3.6, -16); heaven.uniforms.t.value = clock; heaven.uniforms.asp.value = W / H; heaven.uniforms.sx.value = odo * .0022; heaven.uniforms.top.value = wide ? .5 : .41;
    cam.lookAt(look); cam.setViewOffset(W, H, 0, -H * (wide ? .215 : .25), W, H); sun.target.position.set(S.x - 3.6, eye.y - .6, 0); sun.position.set(S.x - 13, eye.y + 12, 6); fill.target.position.copy(sun.target.position); fill.position.set(S.x + 6, S.y + 5, 9);
  }
  let dpr = Math.min(devicePixelRatio || 1, 1.75), slow = 0, seen = true, last = 0, even = 1 / 60, raf = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const draw = () => renderer.render(scene, cam), fit = () => { W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; cam.aspect = W / H; cam.fov = W > 768 ? 32 : 40; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); if (ready && !raf) { film(0); draw(); } };
  new ResizeObserver(fit).observe(box); fit();
  function tick(now) { raf = 0; if (!seen || document.hidden) return; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; even += (dt - even) * .15; if (ready) { const k = even > .022 ? 2 : 1; for (let i = 0; i < k; i++) step(even / k); film(even); draw(); } slow = dt > .027 ? slow + 1 : Math.max(0, slow - .5); if (slow > 40 && dpr > .75) { dpr = Math.max(.75, dpr * .8); slow = 0; fit(); } raf = requestAnimationFrame(tick); }
  const go = () => { if (calm || raf || !seen || document.hidden) return; last = performance.now(); raf = requestAnimationFrame(tick); }; document.addEventListener('visibilitychange', go);
  const run = (k, d = 1 / 60) => { for (let i = 0; i < k; i++) { step(d); film(d); } draw(); };
  return { course: async (d, q) => { course(d, q); if (calm) { run(150); return; } await breathe(); film(0); await renderer.compileAsync(scene, cam); go(); }, show: on => { seen = on; go(); }, run, hold: () => { seen = false; }, state: S, plans: () => plans, cam, draw, canvas };
}

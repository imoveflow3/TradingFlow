// The people in the home page chase: a snowboarding robot, and the masked crew on the sled behind him.
// Everything is modelled here in code. chase.js moves them.
import * as T from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
export { T, RoundedBoxGeometry };

const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
export const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ─── SURFACES ────────────────────────────────────────────────
let maps;
function surfaces() {
  if (maps) return maps;
  const rep = (t, x, y) => { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(x, y); return t; };
  return maps = {
    weave: rep(canvasTex(128, 128, (c, w) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, w); for (let y = 0; y < w; y += 4) for (let x = 0; x < w; x += 4) { const v = 96 + rnd() * 40 + ((x + y) / 4 % 2 ? 40 : 0); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, y, 3, 3); } }, false), 7, 7),
    worn: rep(canvasTex(256, 256, (c, w) => { c.fillStyle = '#8a8a8a'; c.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { const v = 90 + rnd() * 120; c.strokeStyle = `rgba(${v},${v},${v},.35)`; c.lineWidth = rnd() * 1.6; const x = rnd() * w, y = rnd() * w, a = rnd() * 6.3, l = rnd() * 26; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } }, false), 1, 1)
  };
}
/** Reflections: open sky over snow with a low warm sun, so metal looks like metal outside. */
export function outdoors(renderer) {
  const s = new T.Scene(), sky = new T.SphereGeometry(12, 32, 24), p = sky.attributes.position, col = new Float32Array(p.count * 3), c = new T.Color();
  const stops = [[-1, '#dfeaf2'], [-.05, '#f3e6d2'], [.08, '#ffd59a'], [.3, '#5cc0c6'], [.7, '#1b6f9c'], [1, '#0a3560']];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 12; let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++; const [y0, a] = stops[k], [y1, b] = stops[k + 1]; c.set(a).lerp(new T.Color(b), Math.min(1, Math.max(0, (y - y0) / (y1 - y0)))); col.set([c.r, c.g, c.b], i * 3); }
  sky.setAttribute('color', new T.BufferAttribute(col, 3)); s.add(new T.Mesh(sky, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  const sun = new T.Mesh(new T.SphereGeometry(1.3, 16, 12), new T.MeshBasicMaterial({ color: new T.Color('#fff0cf').multiplyScalar(26) })); sun.position.set(-6, 4.6, -7); s.add(sun);
  const g = new T.PMREMGenerator(renderer), t = g.fromScene(s, .02).texture; g.dispose(); return t;
}

// ─── CLOTHES ─────────────────────────────────────────────────
// Hoodie and trousers are each one closed surface, grown around the bones and then bent with them,
// so there are no seams at the shoulders, knees or hips.
const hyp = Math.hypot, sm = (a, b, k) => { const h = Math.max(0, Math.min(1, .5 + .5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); };
/** Distance to a tapered limb from a to b. t comes back as how far along it the point sits. */
let along = 0; const cone = (x, y, z, a, b, r0, r1) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, t = along = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz))); return hyp(px - dx * t, py - dy * t, pz - dz * t) - (r0 + (r1 - r0) * t); };
const crease = (x, y, z, f) => Math.sin(y * f + Math.sin(x * 11 + z * 7) * 1.7 + z * 9) * .55 + Math.sin(y * f * 1.83 - x * 17 + Math.sin(z * 15 + y * 6) * 1.4) * .45;
function grow(field, lo, hi, c) { // surface nets: one vertex per cell the surface passes through
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / c) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => i + nx * (j + ny * k), P = [], X = [];
  // Test one point per 4x4x4 block first, and only look closer where the surface could be
  const B = 4, far = B * c * 1.45; for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const h = (B - 1) / 2, m = field(lo[0] + (i + h) * c, lo[1] + (j + h) * c, lo[2] + (k + h) * c), near = Math.abs(m) < far;
    for (let w = k; w < Math.min(nz, k + B); w++) for (let v = j; v < Math.min(ny, j + B); v++) for (let u = i; u < Math.min(nx, i + B); u++) F[at(u, v, w)] = near ? field(lo[0] + u * c, lo[1] + v * c, lo[2] + w * c) : m; }
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0; for (let q = 0; q < 8; q++) { v[q] = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) s++; } if (!s || s === 8) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++; }
    id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / m) * c, lo[1] + (j + y / m) * c, lo[2] + (k + z / m) * c);
  }
  const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; flip ? X.push(a, d, b, a, e, d) : X.push(a, b, d, a, d, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[at(i, j, k)] < 0;
    if (a !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
    if (a !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
    if (a !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a); }
  const N = new Float32Array(P.length), e = c * .6; for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]], a = field(x + e, y, z) - field(x - e, y, z), b = field(x, y + e, z) - field(x, y - e, z), d = field(x, y, z + e) - field(x, y, z - e), l = hyp(a, b, d) || 1; N[i] = a / l; N[i + 1] = b / l; N[i + 2] = d / l; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setIndex(X); return g;
}

// ─── A BODY ──────────────────────────────────────────────────
let printTex; const R = (w, h, d, r, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);

/** kind 'bot' is the robot, 'man' is one of the crew. fine: size of the cloth triangles, smaller is smoother. */
let worn; const BIN = 20000;
/** The crew's clothes, grown once by tools/bake-crew.mjs and saved in crew.bin, so no visitor waits for it. */
export function dress(buf) {
  const h = new Uint32Array(buf, 0, 4); let at = 16;
  worn = [0, 2].map(k => { const n = h[k], m = h[k + 1], g = new T.BufferGeometry(), p = Float32Array.from(new Int16Array(buf, at, n * 3), v => v / BIN); at += n * 6 + (n * 6) % 4; g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(new T.BufferAttribute(new Uint16Array(buf, at, m), 1)); at += m * 2 + (m * 2) % 4; g.computeVertexNormals(); return g; });
}
/** The same clothes as bytes. Only the bake tool uses this. */
export function undress() {
  const sizes = worn.map(g => [g.attributes.position.count, g.index.count]), total = 16 + sizes.reduce((q, [n, m]) => q + n * 6 + (n * 6) % 4 + m * 2 + (m * 2) % 4, 0), buf = new ArrayBuffer(total); new Uint32Array(buf, 0, 4).set(sizes.flat()); let at = 16;
  worn.forEach((g, k) => { const [n, m] = sizes[k]; new Int16Array(buf, at, n * 3).set(Array.from(g.attributes.position.array, v => Math.round(v * BIN))); at += n * 6 + (n * 6) % 4; new Uint16Array(buf, at, m).set(g.index.array); at += m * 2 + (m * 2) % 4; });
  return buf;
}
export function makeRider(kind, fine = .0155) {
  const man = kind === 'man';
  const m = surfaces(), root = new T.Group(), std = o => new T.MeshStandardMaterial(o), phy = o => new T.MeshPhysicalMaterial(o);
  const fab = (c, b = 1.1) => std({ color: c, roughness: .95, bumpMap: m.weave, bumpScale: b });
  const M = { hood: fab('#17191e', 1), pant: fab('#101216', 1), knit: fab('#0d0e11', 2.2), skin: std({ color: '#b98465', roughness: .62 }), white: std({ color: '#f4f1ea', roughness: .3 }), pupil: std({ color: '#0a0806', roughness: .15 }), glove: std({ color: '#0f1013', roughness: .55 }), accent: phy({ color: '#ff6a13', roughness: .35, clearcoat: .7, clearcoatRoughness: .2 }), cash: std({ color: '#4f9a5f', roughness: .85 }), shell: phy({ color: '#e9edf1', roughness: .3, metalness: .15, clearcoat: .8, clearcoatRoughness: .18 }), graph: std({ color: '#2b3038', metalness: .75, roughness: .36 }), steel: std({ color: '#aab2bd', metalness: .95, roughness: .28 }),
    glass: phy({ color: '#ff8a2a', roughness: .06, metalness: .95, clearcoat: 1, clearcoatRoughness: .03, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [260, 420] }), shoe: fab('#15171b', .7), sole: std({ color: '#eceef0', roughness: .6 }), lace: std({ color: '#f3f4f6', roughness: .8 }), glow: new T.MeshBasicMaterial({ color: '#bff3ff', toneMapped: false }) };
  const add = (g, mat, p = root, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const grp = (p = root) => { const g = new T.Group(); p.add(g); return g; }, ball = (r, mat, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = add(new T.SphereGeometry(r, 28, 20), mat, p, x, y, z); o.scale.set(sx, sy, sz); return o; }, rod = (r0, r1, h, mat, p, x = 0, y = 0, z = 0) => add(new T.CylinderGeometry(r1, r0, h, 18), mat, p, x, y, z);

  const torso = grp(), head = grp(), neckTube = rod(.046, .04, .16, man ? M.knit : M.graph, torso, 0, .56);
  if (man) {
    // A ski mask: knitted black all over, with one narrow slit cut at an angry slant
    head.scale.setScalar(1.08); ball(1, M.skin, head, 0, .135, 0, .084, .121, .1);
    const cut = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#000'; [-1, 1].forEach(s => { c.beginPath(); c.moveTo(w / 4, h * .468); c.lineTo(w / 4 + s * 98, h * .418); c.quadraticCurveTo(w / 4 + s * 122, h * .455, w / 4 + s * 92, h * .488); c.lineTo(w / 4, h * .5); c.closePath(); c.fill(); }); }, false);
    const mask = ball(1, std({ color: '#0d0e11', roughness: 1, bumpMap: m.weave, bumpScale: 2.2, alphaMap: cut, alphaTest: .5, side: T.DoubleSide }), head, 0, .135, 0, .093, .13, .11); mask.rotation.y = 0;
    [-1, 1].forEach(s => { ball(.0165, M.white, head, s * .033, .152, .083); ball(.0085, M.pupil, head, s * .033 + .002, .152, .0955); });
    ball(1, M.knit, head, 0, .105, .098, .022, .02, .02); // nose under the wool
  } else {
    head.scale.setScalar(1.12); ball(1, M.shell, head, 0, .15, -.008, .092, .112, .108);
    const jaw = add(R(.108, .062, .11, .024), M.graph, head, 0, .052, .022); jaw.rotation.x = -.1; for (let i = 0; i < 5; i++) add(R(.006, .03, .006, .002), M.steel, head, -.026 + i * .013, .05, .078);
    // Ski goggles are his face: a wide mirrored lens in a dark frame, with the strap round the back
    const wrap = (r, h, z, mat, spread, sy = 1) => { const g = new T.CylinderGeometry(r, r, h, 40, 1, true, -spread, spread * 2), o = add(g, mat, head, 0, .158, z); mat.side = T.DoubleSide; o.scale.y = sy; return o; };
    const frame = add(new T.SphereGeometry(1, 48, 32, Math.PI / 2 - 1.12, 2.24, Math.PI / 2 - .5, 1), M.graph, head, 0, .158, .002); frame.scale.set(.104, .092, .122);
    const lens = add(new T.SphereGeometry(1, 48, 32, Math.PI / 2 - 1.02, 2.04, Math.PI / 2 - .4, .8), M.glass, head, 0, .158, .004); lens.scale.set(.109, .096, .128);
    wrap(.108, .036, -.006, M.accent, Math.PI); [-1, 1].forEach(s => { const e = rod(.032, .032, .02, M.graph, head, s * .1, .148, -.012); e.rotation.z = Math.PI / 2; const e2 = rod(.017, .017, .026, M.accent, head, s * .101, .148, -.012); e2.rotation.z = Math.PI / 2; });
    rod(.004, .003, .1, M.steel, head, .062, .29, -.04); ball(.0095, M.glow, head, .062, .344, -.04); add(R(.03, .014, .15, .006), M.accent, head, 0, .258, -.01);
    // Chest, waist and hips
    add(R(.25, .11, .17, .045), M.graph, torso, 0, -.03); for (let i = 0; i < 4; i++) rod(.088 - i * .003, .088 - i * .003, .026, i % 2 ? M.steel : M.graph, torso, 0, .055 + i * .034);
    const ch = add(new T.SphereGeometry(1, 40, 28), M.shell, torso, 0, .345, .004), cp = ch.geometry.attributes.position; for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), q = v => Math.sign(v) * Math.abs(v) ** .62; cp.setXYZ(i, q(x) * (.158 + .03 * y), q(y) * .15, q(z) * (.108 + .014 * y)); } ch.geometry.computeVertexNormals();
    add(R(.2, .012, .2, .005), M.graph, torso, 0, .262, .012); [-1, 1].forEach(s => add(R(.05, .012, .01, .004), M.accent, torso, s * .085, .42, .112)); rod(.034, .034, .012, M.graph, torso, 0, .36, .117).rotation.x = Math.PI / 2; const core = rod(.023, .023, .016, M.glow, torso, 0, .36, .119); core.rotation.x = Math.PI / 2; rod(.062, .056, .03, M.graph, torso, 0, .5);
    // The pack, stuffed with cash
    const pack = grp(torso); pack.position.set(0, .33, -.19); add(R(.27, .32, .15, .045), M.accent, pack); add(R(.19, .13, .04, .02), M.graph, pack, 0, -.05, -.085); for (let i = 0; i < 9; i++) { const n = add(new T.BoxGeometry(.13, .085, .008), M.cash, pack, -.08 + (i % 3) * .075, .175 + (i % 2) * .018, -.045 + (i / 3 | 0) * .042); n.rotation.set(rnd() - .5, rnd() - .5, (rnd() - .5) * 1.1); }
    [-1, 1].forEach(s => { const q = add(R(.032, .3, .012, .005), M.graph, torso, s * .098, .345, .113); q.rotation.z = s * .06; });
  }

  const limb = f => [-1, 1].map(s => { const g = grp(); f(g, s); return g; });
  const upArm = limb((g, s) => { if (man) { rod(.05, .046, .3, M.knit, g, 0, .155); return; } ball(.052, M.graph, g, 0, 0, 0); const c = ball(1, M.shell, g, s * .012, .012, 0, .078, .07, .078); c.rotation.z = -s * .2; rod(.028, .026, .27, M.graph, g, 0, .16); const p = add(new T.CapsuleGeometry(.043, .1, 6, 18), M.shell, g, 0, .17); p.scale.z = 1.08; add(R(.02, .07, .09, .006), M.accent, g, s * .036, .17); const e = rod(.036, .036, .078, M.steel, g, 0, .31); e.rotation.z = Math.PI / 2; });
  const loArm = limb(g => { if (man) { rod(.046, .04, .31, M.knit, g, 0, .15); return; } rod(.034, .026, .17, M.graph, g, 0, .185); const p = add(R(.052, .13, .03, .012), M.shell, g, 0, .18, .016); p.rotation.x = -.04; add(R(.044, .11, .026, .01), M.shell, g, 0, .18, -.02); rod(.024, .024, .02, M.steel, g, 0, .277); });
  const hands = limb((g, s) => {
    if (man) { const G = M.graph, S = M.shell; M.graph = M.shell = M.glove; g.scale.setScalar(1.22); fingers(g, s); M.graph = G; M.shell = S; } else fingers(g, s);
  });
  function fingers(g, s) {
    add(R(.066, .074, .03, .011), M.graph, g, 0, .04); add(R(.056, .056, .012, .005), M.shell, g, 0, .042, -.016);
    for (let i = 0; i < 4; i++) { const x = -.0245 + i * .0163, l = [.9, 1.05, 1, .82][i], f = grp(g); f.position.set(x, .078, 0); f.rotation.x = .22 + i * .05; add(new T.CapsuleGeometry(.0072, .024 * l, 4, 10), M.shell, f, 0, .017); const t = grp(f); t.position.y = .038 * l; t.rotation.x = .42; ball(.0074, M.graph, t, 0, 0, 0); add(new T.CapsuleGeometry(.0064, .022 * l, 4, 10), M.graph, t, 0, .018); }
    const th = grp(g); th.position.set(-s * .034, .026, .008); th.rotation.set(.35, 0, s * .75); add(new T.CapsuleGeometry(.008, .026, 4, 10), M.shell, th, 0, .02); add(new T.CapsuleGeometry(.007, .018, 4, 10), M.graph, th, 0, .05);
  }
  const thigh = limb((g, s) => { if (man) return; const k = rod(.05, .05, .094, M.steel, g, 0, .05); k.rotation.z = Math.PI / 2; const k2 = rod(.03, .03, .104, M.accent, g, 0, .05); k2.rotation.z = Math.PI / 2; rod(.034, .036, .38, M.graph, g, 0, .26); const p = add(new T.CapsuleGeometry(.064, .16, 8, 22), M.shell, g, 0, .285); p.scale.set(.98, 1, 1.12); ball(.062, M.graph, g, 0, .47, 0); });
  const shin = limb(g => { if (man) return; rod(.03, .028, .4, M.graph, g, 0, .24); const p = add(new T.CapsuleGeometry(.055, .19, 8, 22), M.shell, g, 0, .2, .008); p.scale.set(.96, 1, 1.12); add(R(.03, .13, .02, .008), M.accent, g, 0, .19, .064); [-1, 1].forEach(q => rod(.007, .007, .24, M.steel, g, q * .034, .22, -.056)); });
  const feet = limb(g => { // snow boots
    const B = man ? M.glove : M.graph, S = man ? M.glove : M.shell; add(R(.112, .034, .3, .015), man ? M.pupil : M.accent, g, 0, .017, .04); add(R(.106, .08, .22, .034, 4), S, g, 0, .066, .008); ball(.058, S, g, 0, .056, .115, .94, .82, 1.25); const t = add(R(.104, .16, .118, .04, 4), B, g, 0, .16, -.03); t.rotation.x = -.08;
    if (!man) [.06, .125].forEach((y, i) => { const q = add(R(.122, .026, i ? .13 : .1, .01), M.graph, g, 0, y + .02, i ? -.02 : .075); q.rotation.x = i ? .2 : .1; });
  });

  const o = { root, head, torso, hands, glow: M.glow, mats: M };
  // Stands g at a, pointing at b, with its front turned towards pole
  const X = V(), Y = V(), Z = V(), mx = new T.Matrix4();
  const aim = (g, a, b, pole) => { Y.subVectors(b, a).normalize(); X.crossVectors(Y, pole).normalize(); Z.crossVectors(X, Y); mx.makeBasis(X, Y, Z); g.quaternion.setFromRotationMatrix(mx); g.position.copy(a); };
  // Two-bone reach from a to b; the joint bends towards pole
  const d = V(), k = V(), joint = V();
  const reach = (a, b, l1, l2, pole) => { d.subVectors(b, a); let n = d.length(); if (n > (l1 + l2) * .995) { d.multiplyScalar((l1 + l2) * .995 / n); b.copy(a).add(d); n = d.length(); } const c = (l1 * l1 + n * n - l2 * l2) / (2 * n), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)); d.divideScalar(n); k.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return joint.copy(a).addScaledVector(d, c).addScaledVector(k, h).clone(); };
  const TH = .45, SH = .46, UA = .31, LA = .29;
  /** p: hip, chest (Vector3), turn (shoulder yaw), hipTurn, look [yaw,pitch,roll], hands[2], feet[2], footTurn[2], knee/elbow poles. Index 0 is the robot's right side (-x). */
  o.pose = p => {
    const front = V(Math.sin(p.turn || 0), 0, Math.cos(p.turn || 0));
    aim(torso, p.hip, p.chest, front); const side = V(1, 0, 0).applyQuaternion(torso.quaternion), hipSide = V(Math.cos(p.hipTurn ?? p.turn ?? 0), 0, -Math.sin(p.hipTurn ?? p.turn ?? 0)), hipFront = V(-hipSide.z, 0, hipSide.x);
    const neck = V(0, .6, 0).applyQuaternion(torso.quaternion).add(p.hip); head.position.copy(neck); const [ly, lp, lr] = p.look || [0, 0, 0]; head.rotation.set(lp, ly, lr, 'YXZ');
    [0, 1].forEach(i => {
      const s = i ? 1 : -1, hipJ = p.hip.clone().addScaledVector(hipSide, s * .095).add(V(0, -.05, 0)), foot = p.feet[i], ank = foot.clone().add(V(0, .13, 0)), kp = (p.knees?.[i] || hipFront.clone().addScaledVector(hipSide, s * .55));
      const kn = reach(hipJ, ank, TH, SH, kp); aim(thigh[i], kn, hipJ, kp); thigh[i].position.addScaledVector(Y, -.05); aim(shin[i], kn, ank, kp);
      feet[i].position.copy(ank).add(V(0, -.13, 0)); feet[i].rotation.set(p.footPitch?.[i] || 0, p.footTurn?.[i] ?? 0, p.footRoll?.[i] || 0, 'YXZ');
      const sh = V(s * .205, .47, -.005).applyQuaternion(torso.quaternion).add(p.hip), hd = p.hands[i].clone(), ep = p.elbows?.[i] || V(s * .7, -.8, -.5).applyQuaternion(torso.quaternion), el = reach(sh, hd, UA, LA, ep);
      aim(upArm[i], sh, el, front); aim(loArm[i], el, hd, front); hands[i].position.copy(hd); hands[i].quaternion.copy(loArm[i].quaternion); if (p.handRoll?.[i]) hands[i].rotateY(p.handRoll[i]);
    });
  };

  if (!man) return o;

  // Stand him with arms and legs slightly out, grow the clothes, then tie them to the bones
  const bones = [torso, ...upArm, ...loArm, ...thigh, ...shin];
  o.pose({ hip: V(0, .92, 0), chest: V(0, 1.4, 0), hands: [V(-.56, 1.0, .06), V(.56, 1.0, .06)], feet: [V(-.19, 0, 0), V(.19, 0, 0)], knees: [V(-.12, 0, 1), V(.12, 0, 1)] }); root.updateMatrixWorld(true);
  const J = bones.map(b => [b.position.clone(), V(0, b === torso ? .5 : upArm.includes(b) ? UA : loArm.includes(b) ? LA : thigh.includes(b) ? TH : SH, 0).applyQuaternion(b.quaternion).add(b.position)]), [tor, ua0, ua1, la0, la1, th0, th1, sh0, sh1] = J, HY = .92;
  const hoodie = (x, y, z) => {
    const fz = z / .68, f = y - HY; let d = cone(x, y, fz, { x: 0, y: HY - .12, z: 0 }, { x: 0, y: HY + .3, z: 0 }, .204, .196) * .84; const front = z > 0;
    d = sm(d, cone(x, y, z * 1.12, { x: -.13, y: HY + .425, z: 0 }, { x: .13, y: HY + .425, z: 0 }, .088, .088), .1); d = sm(d, cone(x, y, z, { x: 0, y: HY + .45, z: -.03 }, { x: 0, y: HY + .54, z: -.012 }, .108, .086), .05);
    const hang = hyp(hyp(x * .9, z + .012) - .1, (y - HY - .5 - z * .32) * 1.1) - .04; d = sm(d, hang, .03); d = sm(d, hyp(x * .85, (y - HY - .4) * .8, z + .125) - .085, .07);
    for (const [u, l] of [[ua0, la0], [ua1, la1]]) { let a = cone(x, y, z, u[0], u[1], .085, .073); const e = along; const b = cone(x, y, z, l[0], l[1], .073, .078), t = along; a = sm(a, b, .035); a = Math.max(a, (t - .42) * LA); a += crease(x * 1.4, y, z, 58) * (.0032 + .0062 * Math.max(0, 1 - Math.abs(e - 1) * 3) * (t < .5 ? 1 : 0) + (t > .02 ? .005 : 0)); d = sm(d, a, .055); }
    d += crease(x, y, z, 21) * (.0045 + .006 * Math.max(0, .12 - f) + .004 * Math.max(0, Math.abs(x) * 5 - .5)); if (f < -.09) d -= .006 * Math.min(1, (-.09 - f) * 40) - .004;
    if (front && Math.abs(x) < .13 - Math.max(0, f - .02) * .5 && f > -.05 && f < .1) d -= .007; return Math.max(d, HY - .165 - y);
  };
  const jeans = (x, y, z) => {
    let d = cone(x, y, z / .84, { x: -.05, y: HY - .02, z: 0 }, { x: .05, y: HY - .02, z: 0 }, .13, .13) * .9;
    for (const [t, h] of [[th0, sh0], [th1, sh1]]) { let a = cone(x, y, z, t[0], t[1], .098, .11); const k = along, b = cone(x, y, z, h[0], h[1], .098, .118), u = along; a = sm(a, b, .04); const low = Math.max(0, u - .45), knee = Math.max(0, 1 - u * 5) * Math.max(0, 1 - k * 4); a += crease(x, y, z, 34 + low * 40) * (.004 + .017 * low + .007 * knee); d = sm(d, a, .045); }
    return Math.max(d, .075 - y + Math.sin(x * 40 + z * 30) * .003);
  };
  const seg = (p, [a, b]) => { cone(p.x, p.y, p.z, a, b, 0, 0); return hyp(p.x - a.x - (b.x - a.x) * along, p.y - a.y - (b.y - a.y) * along, p.z - a.z - (b.z - a.z) * along); }, skel = new T.Skeleton(bones), pv = V();
  const wear = (g, mat, use, soft) => {
    const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { pv.fromBufferAttribute(p, i); const w = use.map(j => { if (j && (bones[j].position.x > 0) !== pv.x > 0 && j < 5) return [j, 0]; const d = Math.max(.02, seg(pv, J[j]) - (j ? 0 : .085)); return [j, Math.pow(d, -soft)]; }).sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((q, e) => q + e[1], 0); w.forEach(([j, q], k) => { si[i * 4 + k] = j; sw[i * 4 + k] = q / t; }); uv[i * 2] = (pv.x + pv.z) * 3.2; uv[i * 2 + 1] = pv.y * 3.2; }
    g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    const o = new T.SkinnedMesh(g, mat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; root.add(o); o.bind(skel, new T.Matrix4()); return o;
  };
  // Every man wears the same cut, so it is only grown once
  if (!worn) worn = [grow(hoodie, [-.62, HY - .19, -.26], [.62, HY + .62, .26], fine), grow(jeans, [-.42, .05, -.3], [.42, HY + .16, .46], fine)];
  wear(worn[0], M.hood, [0, 1, 2, 3, 4], 5); wear(worn[1], M.pant, [0, 5, 6, 7, 8], 5);
  return o;
}

// ─── THE SNOWBOARD ───────────────────────────────────────────
/** Deck top is at y=0. Length runs along x. */
export function makeBoard() {
  const g = new T.Group(), L = .78, W = .138, std = o => new T.MeshStandardMaterial(o);
  const rise = x => { const e = Math.max(0, Math.abs(x) - .52); return e * e * 1.9; }, wide = x => { const o = Math.max(0, Math.abs(x) - (L - W)); return Math.sqrt(Math.max(0, W * W - o * o)) * (1 - .12 * Math.cos(Math.min(1, Math.abs(x) / .6) * Math.PI / 2)); };
  const sheet = (y, up) => { const q = new T.PlaneGeometry(2 * L, 2, 80, 6); q.rotateX(-Math.PI / 2); const p = q.attributes.position, uv = q.attributes.uv; for (let i = 0; i < p.count; i++) { const x = L * Math.sin(p.getX(i) / L * Math.PI / 2), z = p.getZ(i) * wide(x); p.setXYZ(i, x, y + rise(x), z); uv.setXY(i, (x + L) / (2 * L), .5 - z / (2 * W)); } if (!up) { const k = q.index.array; for (let i = 0; i < k.length; i += 3) [k[i], k[i + 1]] = [k[i + 1], k[i]]; } q.computeVertexNormals(); return q; };
  const edge = () => { const pos = [], ix = [], n = 120; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = L * Math.sin(Math.sin(a) * Math.PI / 2), z = Math.sign(Math.cos(a)) * wide(x), y = rise(x); pos.push(x, y + .001, z, x, y - .014, z); if (i < n) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setIndex(ix); q.computeVertexNormals(); return q; };
  const art = canvasTex(1024, 192, (c, w, h) => { const f = c.createLinearGradient(0, 0, w, 0); f.addColorStop(0, '#08294a'); f.addColorStop(.55, '#12a5b4'); f.addColorStop(1, '#ffc46b'); c.fillStyle = f; c.fillRect(0, 0, w, h); for (let i = 0; i < 25; i++) { const x = 20 + i * 40, t = 92 - i * 1.6 + Math.sin(i * 1.1) * 26; c.fillStyle = i % 3 ? '#f7fbff' : '#ff6a13'; c.fillRect(x + 9, t - 20, 4, 74 + (i * 13 % 26)); c.fillRect(x, t, 22, 30 + (i * 37 % 28)); } });
  const lay = (q, mat) => { const o = new T.Mesh(q, mat); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  lay(edge(), std({ color: '#dfe6ee', metalness: .9, roughness: .3, side: T.DoubleSide })); lay(sheet(.0012, true), std({ map: art, roughness: .3 })); lay(sheet(-.014, false), std({ map: art, roughness: .3 }));
  [-.27, .27].forEach(x => { const b = lay(R(.17, .016, .25, .007), std({ color: '#15181d', roughness: .5 })); b.position.set(x, .009, .01); const h = lay(R(.12, .16, .02, .01), std({ color: '#15181d', roughness: .5 })); h.position.set(x, .1, -.125); h.rotation.x = -.18; });
  return { root: g, H: .018 };
}

// ─── THE SLED ────────────────────────────────────────────────
/** A long wooden sled, front towards +x. The seat is at y=.3. */
export function makeSled() {
  const g = new T.Group(), std = o => new T.MeshStandardMaterial(o), grain = canvasTex(512, 64, (c, w, h) => { c.fillStyle = '#9a5f2e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(${rnd() > .5 ? '60,30,10' : '220,160,95'},${.1 + rnd() * .22})`; c.lineWidth = .6 + rnd() * 1.6; const y = rnd() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * .3, y + rnd() * 8 - 4, w * .6, y + rnd() * 8 - 4, w, y + rnd() * 6 - 3); c.stroke(); } });
  const wood = std({ map: grain, roughness: .6 }), iron = std({ color: '#c92f22', metalness: .5, roughness: .35 }), rope = std({ color: '#d8c49a', roughness: 1 }), add = (q, mat, x = 0, y = 0, z = 0) => { const o = new T.Mesh(q, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  for (let i = 0; i < 5; i++) add(R(2.05, .026, .1, .009), wood, -.02, .285, -.24 + i * .12); [-.8, -.1, .62].forEach(x => { add(R(.07, .04, .6, .012), wood, x, .255); [-1, 1].forEach(s => { const p = add(new T.CylinderGeometry(.017, .017, .23, 10), iron, x, .13, s * .27); p.rotation.x = s * -.06; }); });
  [-1, 1].forEach(s => { const c = new T.CatmullRomCurve3([V(-1.1, .035, s * .28), V(-.6, .02, s * .28), V(.4, .02, s * .28), V(.95, .035, s * .28), V(1.24, .16, s * .275), V(1.27, .36, s * .26), V(1.1, .47, s * .24), V(.98, .4, s * .235)]); add(new T.TubeGeometry(c, 60, .019, 10), iron); });
  const bar = add(new T.CylinderGeometry(.018, .018, .5, 12), iron, 1.1, .47); bar.rotation.x = Math.PI / 2;
  const line = new T.CatmullRomCurve3([V(1.1, .47, -.2), V(.75, .62, -.12), V(.62, .7, 0), V(.75, .62, .12), V(1.1, .47, .2)]); add(new T.TubeGeometry(line, 30, .009, 6), rope);
  return g;
}

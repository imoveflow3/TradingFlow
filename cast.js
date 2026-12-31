// Everyone in the home page chase: a snowboarding robot, the masked crew on the sled behind him, and their huskies.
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
/** Reflections: a twilight sky over snow with one low bright light, so metal looks like metal outside. */
export function outdoors(renderer) {
  const s = new T.Scene(), sky = new T.SphereGeometry(12, 32, 24), p = sky.attributes.position, col = new Float32Array(p.count * 3), c = new T.Color();
  const stops = [[-1, '#bcd3ee'], [-.05, '#c3d6ea'], [.06, '#ffc3cf'], [.24, '#5fb4c4'], [.6, '#1f7f92'], [1, '#0f3f6e']];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 12; let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++; const [y0, a] = stops[k], [y1, b] = stops[k + 1]; c.set(a).lerp(new T.Color(b), Math.min(1, Math.max(0, (y - y0) / (y1 - y0)))); col.set([c.r, c.g, c.b], i * 3); }
  sky.setAttribute('color', new T.BufferAttribute(col, 3)); s.add(new T.Mesh(sky, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  const sun = new T.Mesh(new T.SphereGeometry(1.3, 16, 12), new T.MeshBasicMaterial({ color: new T.Color('#fff0cf').multiplyScalar(26) })); sun.position.set(-6, 5, 7); s.add(sun);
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

/** Joins every still part under a group into one piece per kind of material. Same look, a fraction of the drawing work. */
export function fuse(group, skip = [], deep = true) {
  group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), sets = new Map(), old = [], N = new T.Matrix3(), v = new T.Vector3();
  (deep ? f => group.traverse(f) : f => group.children.slice().forEach(f))(o => { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || skip.includes(o)) return; const m = o.material, k = [m.type, m.color?.getHexString(), m.roughness, m.metalness, m.map?.uuid, m.bumpMap?.uuid, m.alphaMap?.uuid, m.side, m.clearcoat, m.iridescence].join(); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); old.push(o); });
  const made = []; sets.forEach(list => {
    const P = [], NN = [], U = [], I = []; list.forEach(o => { const g = o.geometry, a = g.attributes, m = inv.clone().multiply(o.matrixWorld), at = P.length / 3; N.getNormalMatrix(m); for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(N).normalize(); NN.push(v.x, v.y, v.z); U.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0); } if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + at); else for (let i = 0; i < a.position.count; i++) I.push(i + at); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(NN, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); const o = new T.Mesh(g, list[0].material); o.castShadow = list.some(q => q.castShadow); o.receiveShadow = list.some(q => q.receiveShadow); made.push(o);
  }); old.forEach(o => o.removeFromParent()); made.forEach(o => group.add(o)); return group;
}

/** Softens the edge between two painted colors, so it reads as a clean line and not as steps. */
function soften(g, times = 1) {
  const a = g.attributes.color, ix = g.index.array, n = a.count; for (let t = 0; t < times; t++) { const s = new Float32Array(n * 3), w = new Float32Array(n), v = a.array; for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const p = ix[i + k], q = ix[i + (k + 1) % 3]; for (let c = 0; c < 3; c++) { s[p * 3 + c] += v[q * 3 + c]; s[q * 3 + c] += v[p * 3 + c]; } w[p]++; w[q]++; } for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) v[i * 3 + c] = v[i * 3 + c] * .4 + s[i * 3 + c] / (w[i] || 1) * .6; }
}
/** kind 'bot' is the robot, 'man' is one of the crew. fine: size of the cloth triangles, smaller is smoother. */
const worn = [], BIN = 20000;
/** Clothes and dog, grown once by tools/bake-crew.mjs and saved in crew.bin, so no visitor waits for them. */
export function dress(buf) {
  const h = new Uint32Array(buf, 0, 6); let at = 24;
  [0, 2, 4].forEach((k, w) => { const n = h[k], m = h[k + 1], g = new T.BufferGeometry(), p = Float32Array.from(new Int16Array(buf, at, n * 3), v => v / BIN); at += n * 6 + (n * 6) % 4; g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(new T.BufferAttribute(new Uint16Array(buf, at, m), 1)); at += m * 2 + (m * 2) % 4; g.computeVertexNormals(); worn[w] = g; });
}
/** The same shapes as bytes. Only the bake tool uses this. */
export function undress() {
  const sizes = worn.map(g => [g.attributes.position.count, g.index.count]), total = 24 + sizes.reduce((q, [n, m]) => q + n * 6 + (n * 6) % 4 + m * 2 + (m * 2) % 4, 0), buf = new ArrayBuffer(total); new Uint32Array(buf, 0, 6).set(sizes.flat()); let at = 24;
  worn.forEach((g, k) => { const [n, m] = sizes[k]; new Int16Array(buf, at, n * 3).set(Array.from(g.attributes.position.array, v => Math.round(v * BIN))); at += n * 6 + (n * 6) % 4; new Uint16Array(buf, at, m).set(g.index.array); at += m * 2 + (m * 2) % 4; });
  return buf;
}
export function makeRider(kind, fine = .0155) {
  const man = kind === 'man';
  const m = surfaces(), root = new T.Group(), std = o => new T.MeshStandardMaterial(o), phy = o => new T.MeshPhysicalMaterial(o);
  const fab = (c, b = 1.1) => std({ color: c, roughness: .95, bumpMap: m.weave, bumpScale: b });
  const M = { hood: fab('#17191e', 1), pant: fab('#101216', 1), knit: fab('#0d0e11', 2.2), skin: std({ color: '#b98465', roughness: .62 }), white: std({ color: '#f4f1ea', roughness: .3 }), pupil: std({ color: '#0a0806', roughness: .15 }), glove: std({ color: '#0f1013', roughness: .55 }), accent: phy({ color: '#ff6a13', roughness: .35, clearcoat: .7, clearcoatRoughness: .2 }), cash: std({ color: '#4f9a5f', roughness: .85 }), shell: phy({ color: '#e9edf1', roughness: .3, metalness: .15, clearcoat: .8, clearcoatRoughness: .18 }), graph: std({ color: '#2b3038', metalness: .75, roughness: .36 }), steel: std({ color: '#aab2bd', metalness: .95, roughness: .28 }),
    glass: phy({ color: '#ff8a2a', roughness: .06, metalness: .95, clearcoat: 1, clearcoatRoughness: .03, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [260, 420] }), shoe: fab('#15171b', .7), sole: std({ color: '#eceef0', roughness: .6 }), lace: std({ color: '#f3f4f6', roughness: .8 }), glow: new T.MeshBasicMaterial({ color: '#bff3ff', toneMapped: false }),
    helmet: phy({ color: '#12263f', roughness: .5, clearcoat: .35, clearcoatRoughness: .4 }), navy: fab('#152c4a', .8), mitt: std({ color: '#16191f', roughness: .7 }) };
  const add = (g, mat, p = root, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const grp = (p = root) => { const g = new T.Group(); p.add(g); return g; }, ball = (r, mat, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = add(new T.SphereGeometry(r, r < .03 ? 12 : 26, r < .03 ? 8 : 18), mat, p, x, y, z); o.scale.set(sx, sy, sz); return o; }, rod = (r0, r1, h, mat, p, x = 0, y = 0, z = 0) => add(new T.CylinderGeometry(r1, r0, h, 18), mat, p, x, y, z);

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
    wrap(.121, .034, -.012, M.accent, Math.PI); [-1, 1].forEach(s => { const e = rod(.032, .032, .02, M.graph, head, s * .1, .148, -.012); e.position.x = s * .118; e.rotation.z = Math.PI / 2; const e2 = rod(.017, .017, .026, M.accent, head, s * .12, .148, -.012); e2.rotation.z = Math.PI / 2; });
    rod(.004, .003, .1, M.steel, head, .062, .29, -.04); ball(.0095, M.glow, head, .062, .344, -.04); 
    // Helmet: a matte shell over the crown, with the goggle strap round it and the aerial through the top
    const dome = add(new T.SphereGeometry(1, 44, 26, 0, Math.PI * 2, 0, Math.PI * .56), M.helmet, head, 0, .168, -.018); dome.scale.set(.111, .122, .126); dome.rotation.x = -.2;
    const rim = add(new T.TorusGeometry(1, .06, 10, 48), M.graph, head, 0, .15, -.02); rim.scale.set(.111, .126, .11); rim.rotation.x = Math.PI / 2 - .2; [-1, 1].forEach(s => { const v = add(R(.014, .012, .07, .005), M.graph, head, s * .034, .283, -.02); v.rotation.z = -s * .3; });
    // The pack, stuffed with cash
    const pack = grp(torso); pack.position.set(0, .3, -.235); add(R(.27, .34, .15, .05), M.navy, pack); add(R(.19, .13, .045, .02), M.accent, pack, 0, -.06, -.08); add(R(.275, .022, .155, .008), M.white, pack, 0, .07, 0); for (let i = 0; i < 9; i++) { const n = add(new T.BoxGeometry(.13, .085, .008), M.cash, pack, -.08 + (i % 3) * .075, .185 + (i % 2) * .018, -.045 + (i / 3 | 0) * .042); n.rotation.set(rnd() - .5, rnd() - .5, (rnd() - .5) * 1.1); }
  }

  const limb = f => [-1, 1].map(s => { const g = grp(); f(g, s); return g; });
  const under = man ? M.knit : M.graph, upArm = limb(g => rod(.05, .046, .3, under, g, 0, .155)), loArm = limb(g => rod(.046, .04, .31, under, g, 0, .15));
  const hands = limb((g, s) => {
    const G = M.graph, S = M.shell; M.graph = M.shell = man ? M.glove : M.mitt; g.scale.setScalar(man ? 1.22 : 1.5); fingers(g, s); M.graph = G; M.shell = S; if (!man) { rod(.036, .04, .05, M.accent, g, 0, .004); add(R(.05, .04, .008, .003), M.accent, g, 0, .045, -.02); }
  });
  function fingers(g, s) {
    add(R(.066, .074, .03, .011), M.graph, g, 0, .04); add(R(.056, .056, .012, .005), M.shell, g, 0, .042, -.016);
    for (let i = 0; i < 4; i++) { const x = -.0245 + i * .0163, l = [.9, 1.05, 1, .82][i], f = grp(g); f.position.set(x, .078, 0); f.rotation.x = .22 + i * .05; add(new T.CapsuleGeometry(.0072, .024 * l, 4, 10), M.shell, f, 0, .017); const t = grp(f); t.position.y = .038 * l; t.rotation.x = .42; ball(.0074, M.graph, t, 0, 0, 0); add(new T.CapsuleGeometry(.0064, .022 * l, 4, 10), M.graph, t, 0, .018); }
    const th = grp(g); th.position.set(-s * .034, .026, .008); th.rotation.set(.35, 0, s * .75); add(new T.CapsuleGeometry(.008, .026, 4, 10), M.shell, th, 0, .02); add(new T.CapsuleGeometry(.007, .018, 4, 10), M.graph, th, 0, .05);
  }
  const thigh = limb(() => {}), shin = limb(() => {});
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

  // Stand him with arms and legs slightly out, grow the clothes, then tie them to the bones
  const bones = [torso, ...upArm, ...loArm, ...thigh, ...shin];
  o.pose({ hip: V(0, .92, 0), chest: V(0, 1.4, 0), hands: [V(-.56, 1.0, .06), V(.56, 1.0, .06)], feet: [V(-.19, 0, 0), V(.19, 0, 0)], knees: [V(-.12, 0, 1), V(.12, 0, 1)] }); root.updateMatrixWorld(true);
  const J = bones.map(b => [b.position.clone(), V(0, b === torso ? .5 : upArm.includes(b) ? UA : loArm.includes(b) ? LA : thigh.includes(b) ? TH : SH, 0).applyQuaternion(b.quaternion).add(b.position)]), [tor, ua0, ua1, la0, la1, th0, th1, sh0, sh1] = J, HY = .92;
  const hoodie = (x, y, z) => {
    const fz = z / .68, f = y - HY; let d = cone(x, y, fz, { x: 0, y: HY - .12, z: 0 }, { x: 0, y: HY + .3, z: 0 }, .204, .196) * .84; const front = z > 0;
    d = sm(d, cone(x, y, z * 1.12, { x: -.13, y: HY + .425, z: 0 }, { x: .13, y: HY + .425, z: 0 }, .088, .088), .1); d = sm(d, cone(x, y, z, { x: 0, y: HY + .45, z: -.03 }, { x: 0, y: HY + .54, z: -.012 }, .108, .086), .05);
    const hang = hyp(hyp(x * .9, z + .012) - .1, (y - HY - .5 - z * .32) * 1.1) - .04; d = sm(d, hang, .03); d = sm(d, hyp(x * .85, (y - HY - .4) * .8, z + .125) - .085, .07);
    for (const [u, l] of [[ua0, la0], [ua1, la1]]) { let a = cone(x, y, z, u[0], u[1], .085, .073); const e = along; const b = cone(x, y, z, l[0], l[1], .073, .078), t = along; a = sm(a, b, .035); a = Math.max(a, (t - .84) * LA); a += crease(x * 1.4, y, z, 58) * (.0032 + .0062 * Math.max(0, 1 - Math.abs(e - 1) * 3) * (t < .5 ? 1 : 0) + (t > .02 ? .005 : 0)); d = sm(d, a, .055); }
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
    if (!g.attributes.skinIndex) tie(g, use, soft);
    const o = new T.SkinnedMesh(g, mat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; root.add(o); o.bind(skel, new T.Matrix4()); return o;
  };
  const tie = (g, use, soft) => {
    const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { pv.fromBufferAttribute(p, i); const w = use.map(j => { if (j && (bones[j].position.x > 0) !== pv.x > 0 && j < 5) return [j, 0]; const d = Math.max(.02, seg(pv, J[j]) - (j ? 0 : .085)); return [j, Math.pow(d, -soft)]; }).sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((q, e) => q + e[1], 0); w.forEach(([j, q], k) => { si[i * 4 + k] = j; sw[i * 4 + k] = q / t; }); uv[i * 2] = (pv.x + pv.z) * 3.2; uv[i * 2 + 1] = pv.y * 3.2; }
    g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  };
  // Everyone wears the same cut, so it is only grown once
  worn[0] ||= grow(hoodie, [-.62, HY - .19, -.26], [.62, HY + .62, .26], fine); worn[1] ||= grow(jeans, [-.42, .05, -.3], [.42, HY + .16, .46], fine);
  [torso, head, ...upArm, ...loArm, ...hands, ...feet].forEach(g => fuse(g));
  if (man) { wear(worn[0], M.hood, [0, 1, 2, 3, 4], 5); wear(worn[1], M.pant, [0, 5, 6, 7, 8], 5); return o; }
  // The robot's version is snow gear: a padded jacket in panels, and bright snow trousers
  const gear = (from, puff, paint) => {
    const g = from.clone(), p = g.attributes.position, N = g.attributes.normal, col = new Float32Array(p.count * 3), c = new T.Color(); ['skinIndex', 'skinWeight', 'uv'].forEach(k => g.deleteAttribute(k));
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); c.set(paint(x, y, z, N.getX(i), N.getZ(i))); col.set([c.r, c.g, c.b], i * 3); const k = puff(x, y, z); if (k) p.setXYZ(i, x + N.getX(i) * k, y + N.getY(i) * k, z + N.getZ(i) * k); }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); soften(g); g.computeVertexNormals(); return g;
  };
  const TEAL = '#0fa3ad', NAVY = '#17304f', CREAM = '#f6f1e4', ORANGE = '#ff7417', DARK = '#1a1d23', shellM = phy({ vertexColors: true, roughness: .62, bumpMap: m.weave, bumpScale: .5, sheen: .4, sheenRoughness: .5 });
  const jacket = gear(worn[0], (x, y) => y > HY - .13 && Math.abs(x) < .53 ? .015 * Math.abs(Math.sin(y * 36)) ** .55 : 0, (x, y, z) => Math.abs(x) > .515 ? DARK : y < HY - .1 ? NAVY : y > HY + .375 ? NAVY : y > HY + .335 ? CREAM : TEAL);
  const pants = gear(worn[1], () => 0, (x, y, z, nx) => y < .2 ? DARK : y > .5 && y < .64 && z > .03 ? '#d95a08' : ORANGE);
  wear(jacket, shellM, [0, 1, 2, 3, 4], 5); wear(pants, shellM, [0, 5, 6, 7, 8], 5);
  // Zip and a lit badge, laid on the front of the jacket
  const jp = jacket.attributes.position, face = (x, y) => { let z = 0; for (let i = 0; i < jp.count; i++) if (Math.abs(jp.getX(i) - x) < .024 && Math.abs(jp.getY(i) - y) < .024) z = Math.max(z, jp.getZ(i)); return z; }, ty = torso.position.y;
  for (let i = 0; i < 13; i++) { const y = HY - .12 + i * .045; add(R(.016, .05, .014, .004), M.graph, torso, 0, y - ty, face(0, y) - torso.position.z); }
  const bx = -.085, by = HY + .24, badge = grp(torso); badge.position.set(bx, by - ty, face(bx, by) + .004); rod(.03, .03, .012, M.graph, badge).rotation.x = Math.PI / 2; rod(.02, .02, .018, M.glow, badge).rotation.x = Math.PI / 2;
  return o;
}

// ─── THE HUSKIES ─────────────────────────────────────────────
// One dog, grown like the clothes and bent by its bones. It faces +x with its paws at y=0.
// name: parent, where the bone starts, where it ends, how thick the dog is there
const BONES = { back: [null, [-.02, .5, 0], [-.27, .5, 0], .11], chest: ['back', [-.02, .5, 0], [.24, .47, 0], .14], neck: ['chest', [.26, .54, 0], [.44, .7, 0], .095], head: ['neck', [.45, .715, 0], [.68, .7, 0], .07], tailA: ['back', [-.34, .55, 0], [-.48, .66, 0], .045], tailB: ['tailA', [-.48, .66, 0], [-.44, .83, 0], .045] };
[['R', -1], ['L', 1]].forEach(([n, s]) => {
  Object.assign(BONES, { ['f1' + n]: ['chest', [.21, .43, s * .085], [.155, .29, s * .085], .05], ['f2' + n]: ['f1' + n, [.155, .29, s * .085], [.195, .13, s * .085], .03], ['f3' + n]: ['f2' + n, [.195, .13, s * .085], [.225, .03, s * .085], .03] });
  Object.assign(BONES, { ['h1' + n]: ['back', [-.25, .46, s * .08], [-.17, .29, s * .085], .065], ['h2' + n]: ['h1' + n, [-.17, .29, s * .085], [-.315, .155, s * .085], .035], ['h3' + n]: ['h2' + n, [-.315, .155, s * .085], [-.28, .03, s * .085], .03] });
});
const pt = a => ({ x: a[0], y: a[1], z: a[2] });
function dogShape(x, y, z) {
  const az = Math.abs(z), c = (a, b, r0, r1, sx = 1, sz = 1) => cone(x * sx, y, az * sz, { x: a[0] * sx, y: a[1], z: (a[2] || 0) * sz }, { x: b[0] * sx, y: b[1], z: (b[2] || 0) * sz }, r0, r1);
  let d = c([-.24, .505], [.18, .485], .112, .15, 1, 1.1); d = sm(d, hyp(x - .24, y - .455, z * 1.08) - .142, .06); d = sm(d, c([.24, .53], [.44, .705], .122, .094), .07);
  d += crease(x * .7, y + x * .5, z, 40) * .0045;
  let h = hyp((x - .487) * .95, y - .742, z * .97) - .09; h = sm(h, hyp(x - .462, y - .705, az - .055) - .05, .04); h = sm(h, c([.53, .728], [.648, .703], .052, .036, 1, 1.05), .028); h = Math.min(h, c([.52, .685], [.606, .634], .03, .02, 1, .85));
  const e = c([.452, .795, .052], [.44, .905, .066], .04, .008, 1.7); d = sm(d, sm(h, e, .014), .04);
  d = sm(d, sm(c([-.33, .545], [-.48, .66], .04, .06), c([-.48, .66], [-.44, .83], .06, .026), .03) + crease(x, y, z, 60) * .004, .04);
  let l = sm(c([.21, .43, .085], [.155, .29, .085], .07, .042), c([.155, .29, .085], [.195, .13, .085], .04, .028), .015); l = sm(l, sm(c([.195, .13, .085], [.215, .035, .085], .027, .03), hyp((x - .235) * .75, y - .026, az - .085) - .03, .015), .01);
  let q = sm(c([-.25, .46, .07], [-.17, .29, .085], .098, .056), c([-.17, .29, .085], [-.315, .155, .085], .05, .029), .02); q = sm(q, sm(c([-.315, .155, .085], [-.29, .035, .085], .027, .03), hyp((x + .27) * .75, y - .026, az - .085) - .03, .015), .01);
  return Math.max(sm(d, Math.min(l, q), .035), .002 - y);
}
const COATS = [['#22252b', '#59606b'], ['#6d7480', '#9aa1ab'], ['#7b4726', '#b07a50'], ['#343a44', '#6d7480']], FUR = '#f1eee8'; let furTex;
function coat(x, y, z, [dark, mid]) {
  const az = Math.abs(z), n = crease(x * 2, y, z, 70) * .014; let k;
  if (x > .43 && y > .62) { k = y + n * .5 > .775 - Math.max(0, x - .5) * .3 ? 1 : 0; if (x > .5 && hyp(x - .553, y - .792, az - .034) < .02) k = 0; if (az < .012 && x > .53) k = y > .76 ? 0 : k; if (az > .066 && y > .72 && y < .79) k = .6; }
  else if (x < -.33 && y > .52) k = y > .8 ? 0 : x < -.45 ? .55 : 1;
  else if (x > .3 && y < .66 - (x - .3) * .3) k = 0;
  else k = y + n > .5 ? 1 : y + n > .455 ? .55 : 0;
  return k === 1 ? dark : k > 0 ? mid : FUR;
}
/** kind picks the coat. fine: size of the triangles. */
export function makeDog(kind = 0, fine = .0135) {
  const names = Object.keys(BONES), root = new T.Group(), std = o => new T.MeshStandardMaterial(o), bone = {};
  worn[2] ||= grow(dogShape, [-.58, -.02, -.24], [.76, .94, .24], fine); const base = worn[2], p = base.attributes.position, n = p.count;
  if (!base.attributes.skinIndex) {
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), uv = new Float32Array(n * 2), seg = names.map(k => [pt(BONES[k][1]), pt(BONES[k][2]), BONES[k][3], /^[fh]\d/.test(k) ? Math.sign(BONES[k][1][2]) : 0, k]);
    for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = seg.map(([a, b, r, s, k], j) => { if ((s && s * z < -.005) || (s && y > .5) || (k[0] === 't' && x > -.3) || (k === 'head' && y < .6) || (!s && y < .3)) return [j, 0]; const d = Math.max(.006, cone(x, y, z, a, b, 0, 0) - r * .8); return [j, d ** -3]; }).sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((q, e) => q + e[1], 0) || 1; w.forEach(([j, q], k) => { si[i * 4 + k] = j; sw[i * 4 + k] = q / t; }); uv[i * 2] = (x + z) * 5; uv[i * 2 + 1] = (y - x * .4) * 5; }
    base.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); base.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); base.setAttribute('uv', new T.BufferAttribute(uv, 2));
  }
  const g = new T.BufferGeometry(); g.setIndex(base.index); ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].forEach(k => g.setAttribute(k, base.attributes[k])); const col = new Float32Array(n * 3), c = new T.Color(); for (let i = 0; i < n; i++) { c.set(coat(p.getX(i), p.getY(i), p.getZ(i), COATS[kind % 4])); col.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new T.BufferAttribute(col, 3)); soften(g, 2);  furTex ||= (() => { const t = canvasTex(256, 256, (c, w) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, w); for (let i = 0; i < 5200; i++) { const v = 60 + rnd() * 150, x = rnd() * w, y = rnd() * w; c.strokeStyle = `rgba(${v},${v},${v},.5)`; c.lineWidth = .7 + rnd(); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 9 - rnd() * 9, y + rnd() * 7 - 1); c.stroke(); } }, false); t.wrapS = t.wrapT = T.RepeatWrapping; return t; })();
  names.forEach(k => { const [up, a] = BONES[k], b = bone[k] = new T.Bone(), q = up ? BONES[up][1] : [0, 0, 0]; b.position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); (up ? bone[up] : root).add(b); }); root.updateMatrixWorld(true);
  const skin = new T.SkinnedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, bumpMap: furTex, bumpScale: 3 })); skin.castShadow = skin.receiveShadow = true; skin.frustumCulled = false; root.add(skin); skin.bind(new T.Skeleton(names.map(k => bone[k])), new T.Matrix4());
  // Parts are placed where they sit on the standing dog, then ride on a bone
  const put = (geo, mat, on, x, y, z) => { const o = new T.Mesh(geo, mat), q = BONES[on][1]; o.position.set(x - q[0], y - q[1], z - q[2]); o.castShadow = true; bone[on].add(o); return o; }, ball = r => new T.SphereGeometry(r, 16, 12), black = std({ color: '#0b0b0d', roughness: .3 }), strap = std({ color: kind % 2 ? '#e2401f' : '#1f6fd1', roughness: .7 });
  put(ball(.017), black, 'head', .682, .713, 0).scale.set(.8, .8, 1.1); [-1, 1].forEach(s => { put(ball(.0125), std({ color: '#8fd3ff', roughness: .1 }), 'head', .562, .762, s * .036); put(ball(.0075), black, 'head', .5715, .763, s * .038); const i = put(new T.ConeGeometry(.02, .06, 10), std({ color: '#c99a92', roughness: .9 }), 'head', .468, .85, s * .058); i.scale.x = .35; });
  const tongue = put(new T.CapsuleGeometry(.0155, .05, 4, 10), std({ color: '#e8697a', roughness: .45 }), 'head', .608, .65, .012); tongue.rotation.z = 1.1; tongue.scale.z = .9;
  [[.1, .482, .149, .137, .05], [.315, .588, .131, .125, .72]].forEach(([x, y, ry, rz, tilt]) => { const o = put(new T.TorusGeometry(1, .075, 8, 36), strap, 'chest', x, y, 0); o.scale.set(rz, ry, .17); o.rotation.set(0, Math.PI / 2, 0); o.rotateOnWorldAxis(new T.Vector3(0, 0, 1), tilt); });
  put(R(.3, .014, .03, .006), strap, 'back', -.12, .617, 0); put(R(.2, .014, .03, .006), strap, 'chest', .17, .648, 0).rotation.z = .28;
  ['head', 'chest', 'back'].forEach(k => fuse(bone[k], [tongue], false)); names.forEach(k => bone[k].children.forEach(o => { if (o.isMesh && !o.isSkinnedMesh) o.castShadow = false; }));
  const B = (k, v) => { bone[k].rotation.z = v; };
  /** ph: where in the stride, air: 0 running to 1 leaping, pull: how hard it leans in, turn: head yaw. */
  function run(ph, air = 0, turn = 0, bark = 0) {
    const m = (a, b) => a + (b - a) * air, S = Math.sin, K = Math.cos, gather = S(ph + .4);
    B('back', m(-.13 * gather, .04)); B('chest', m(.24 * gather, 0)); B('neck', m(-.2 - .16 * gather, -.12)); B('head', m(.12 + .06 * gather, .1) + bark * .22); bone.neck.rotation.y = turn * .5; bone.head.rotation.y = turn * .6;
    B('tailA', m(.55 + .2 * S(ph + 1), .3)); B('tailB', m(.5 + .3 * S(ph), .2)); bone.tailA.rotation.y = .22 * S(ph * .5 + kind);
    [['R', 0], ['L', .55]].forEach(([n, off]) => {
      const f = ph + off, u = S(f), fold = Math.max(0, K(f)) ** 1.2; B('f1' + n, m(.12 + .82 * u, .95)); B('f2' + n, m(-.12 - 1.25 * fold, -.15)); B('f3' + n, m(-.15 - .95 * fold + .3 * Math.max(0, -K(f)), -.35));
      const h = ph + 2.75 + off * .8, v = S(h), bend = Math.max(0, K(h)) ** 1.2; B('h1' + n, m(.02 + .78 * v, -.8)); B('h2' + n, m(.1 - .75 * bend, -.1)); B('h3' + n, m(-.1 + .75 * bend, -.5));
    });
    tongue.rotation.x = .35 * S(ph + 1.5); root.position.y = m(.035 + .045 * S(ph - 1.1), .02);
  }
  run(0); return { root, run, tug: new T.Vector3(-.2, .62, 0), bone, mats: { skin: skin.material } };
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
/** A wooden dog sled, front towards +x. Two ride in the basket (seat at y=.3), the driver stands on the runners behind the bar. */
export function makeSled() {
  const g = new T.Group(), std = o => new T.MeshStandardMaterial(o), grain = canvasTex(512, 64, (c, w, h) => { c.fillStyle = '#9a5f2e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(${rnd() > .5 ? '60,30,10' : '220,160,95'},${.1 + rnd() * .22})`; c.lineWidth = .6 + rnd() * 1.6; const y = rnd() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * .3, y + rnd() * 8 - 4, w * .6, y + rnd() * 8 - 4, w, y + rnd() * 6 - 3); c.stroke(); } });
  const wood = std({ map: grain, roughness: .6 }), ash = std({ color: '#b8793f', roughness: .55 }), iron = std({ color: '#c92f22', metalness: .5, roughness: .35 }), hide = std({ color: '#5b1f1a', roughness: .95 }), add = (q, mat, x = 0, y = 0, z = 0) => { const o = new T.Mesh(q, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const bend = (pts, r, mat, n = 48) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q => V(...q))), n, r, 9), mat);
  for (let i = 0; i < 5; i++) add(R(1.95, .026, .1, .009), wood, .07, .285, -.24 + i * .12); [-.8, -.1, .62].forEach(x => add(R(.07, .04, .6, .012), wood, x, .255)); add(R(1.5, .05, .5, .024), hide, 0, .315);
  [-1, 1].forEach(s => {
    bend([[-1.85, .03, s * .28], [-1.2, .02, s * .28], [.4, .02, s * .28], [.95, .035, s * .28], [1.24, .16, s * .275], [1.3, .36, s * .24]], .02, iron); add(R(.62, .018, .075, .008), wood, -1.5, .052, s * .28);
    [-.82, -.1, .62].forEach(x => { const q = add(new T.CylinderGeometry(.017, .017, .25, 10), ash, x, .14, s * .27); q.rotation.x = s * -.06; });
    bend([[1.28, .36, s * .24], [.6, .47, s * .3], [-.3, .56, s * .3], [-1.02, .78, s * .28]], .016, ash); bend([[-.86, .03, s * .28], [-.95, .5, s * .28], [-1.08, 1.0, s * .25]], .019, ash); [.35, -.35].forEach(x => { const q = add(new T.CylinderGeometry(.012, .012, .25, 8), ash, x, .42, s * .3); q.rotation.z = .1; });
  });
  bend([[1.28, .36, -.25], [1.42, .39, -.14], [1.46, .4, 0], [1.42, .39, .14], [1.28, .36, .25]], .022, iron, 30); bend([[-1.08, 1.0, -.25], [-1.12, 1.08, -.17], [-1.13, 1.1, 0], [-1.12, 1.08, .17], [-1.08, 1.0, .25]], .021, ash, 30);
  return g;
}

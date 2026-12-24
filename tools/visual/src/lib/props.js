import * as THREE from "three/webgpu";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, deform, lathe, lerp, merge, noise3, profile, rbox, rng, sd, sdfMesh, sstep, tube, weld } from "./geo.js";
import { bottle, can, sheet } from "./items.js";
import * as mat from "./mats.js";
import { canvasTex, cardboard, flute } from "./tex.js";

// Satuan diorama: 1 = 1 meter. Benda dari items.js (1 = 10 cm) diskalakan 0,1.
const TAU = Math.PI * 2;
export const C = { green: "#0a9f5c", deep: "#0f4d4c", lime: "#b6d433", white: "#f7f8f6", wood: "#c79a63", steel: "#c9ced1", dark: "#22302f", soil: "#6d5138" };

const mesh = (g, m) => new THREE.Mesh(g, m);
export const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
export const box = (w, h, d, m, r = 0.03) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), m);
const boxAt = (g, w, h, d, m, x, y, z, r = 0.03) => { const b = box(w, h, d, m, r); b.position.set(x, y, z); g.add(b); return b; };

/** Kumpulan InstancedMesh dari daftar matriks. */
export function instanced(geo, material, mats) {
  const im = new THREE.InstancedMesh(geo, material, mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.instanceMatrix.needsUpdate = true;
  return im;
}

const compose = (p, q, s) => new THREE.Matrix4().compose(p, q, typeof s === "number" ? new THREE.Vector3(s, s, s) : s);

// ---------- alam ----------

function leafGeo(len = 0.17, w = 0.085, fold = 0.35) {
  const g = new THREE.BufferGeometry();
  const p = [], ix = [];
  const N = 4;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const hw = w * Math.sin(Math.PI * Math.pow(t, 0.75)) * 0.5 + 0.002;
    const y = -0.18 * len * t * t;
    p.push(-hw, y + hw * fold, t * len, 0, y, t * len, hw, y + hw * fold, t * len);
  }
  for (let i = 0; i < N; i++) { const a = i * 3; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

const leafMat = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, side: THREE.DoubleSide, transmission: 0.18, thickness: 0 });
const LEAF = leafGeo();
const PETAL = leafGeo(0.13, 0.12, 0.15);

/** Pohon: batang bercabang + ribuan daun di permukaan beberapa gumpalan. */
export function tree({ h = 4.2, seed = 1, tones = ["#6f9f4c", "#8bb85e", "#5a8a42"], leaves = 5200, spread = 1.25, trunk = "#94765a", blossom = null, size = 0.6, dense = 2.6 } = {}) {
  leaves = Math.round(leaves * dense);
  const g = new THREE.Group();
  const r = rng(seed);
  const n = noise3(seed);
  const top = h * 0.44;
  const lean = [r.range(-0.18, 0.18), r.range(-0.18, 0.18)];
  const bark = mat.matte(trunk, 0.95);
  const stem = tube([[0, -0.1, 0], [lean[0] * 0.3, top * 0.4, lean[1] * 0.3], [lean[0], top, lean[1]], [lean[0] * 1.3, h * 0.74, lean[1] * 1.3]], 0.105 * (h / 4), 40, 12);
  deform(stem, (v) => { const k = 1.3 - 0.8 * clamp(v.y / (h * 0.74)) + 0.55 * Math.pow(1 - clamp(v.y / 0.5), 2); const cx = lean[0] * clamp(v.y / top), cz = lean[1] * clamp(v.y / top); v.x = cx + (v.x - cx) * k; v.z = cz + (v.z - cz) * k; });
  stem.computeVertexNormals();
  g.add(mesh(stem, bark));
  const blobs = [];
  const count = 13;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + r.range(-0.3, 0.3);
    const ring = i < 4 ? 0.4 : 1;
    const y = i < 4 ? h * r.range(0.78, 0.95) : h * r.range(0.45, 0.78);
    blobs.push({ x: lean[0] + Math.cos(a) * spread * ring * r.range(0.7, 1), y, z: lean[1] + Math.sin(a) * spread * ring * r.range(0.7, 1), r: spread * r.range(0.4, 0.6) });
    if (i >= 4) g.add(mesh(tube([[lean[0] * 0.9, top * r.range(0.75, 1), lean[1] * 0.9], [blobs[i].x * 0.6, y - 0.35, blobs[i].z * 0.6], [blobs[i].x, y, blobs[i].z]], 0.03, 16, 6), bark));
  }
  const groups = tones.map(() => []);
  const petals = [];
  const up = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < leaves; i++) {
    const b = blobs[Math.floor(r() * blobs.length)];
    const z = r.range(-0.75, 1), a = r() * TAU, s = Math.sqrt(Math.max(0, 1 - z * z));
    const d = new THREE.Vector3(s * Math.cos(a), z, s * Math.sin(a));
    const rad = b.r * (0.72 + 0.34 * r()) * (1 + 0.28 * n(d.x * 2 + b.x, d.y * 2 + b.y, d.z * 2));
    const p = new THREE.Vector3(b.x + d.x * rad, b.y + d.y * rad * 0.82, b.z + d.z * rad);
    q.setFromUnitVectors(up, new THREE.Vector3(d.x, d.y * 0.4 - 0.35, d.z).normalize());
    e.set(r.range(-0.9, 0.9), r.range(-0.9, 0.9), r() * TAU);
    q2.setFromEuler(e);
    const sc = r.range(0.75, 1.35) * size;
    const m = compose(p, q.clone().multiply(q2), sc);
    if (blossom && r() < blossom.amount) petals.push(m);
    else groups[Math.floor(r() * tones.length)].push(m);
  }
  groups.forEach((list, i) => list.length && g.add(instanced(LEAF, leafMat(tones[i]), list)));
  if (petals.length) {
    const half = Math.floor(petals.length / 2);
    g.add(instanced(PETAL, leafMat(blossom.colors[0]), petals.slice(0, half)), instanced(PETAL, leafMat(blossom.colors[1]), petals.slice(half)));
  }
  return g;
}

/** Tabebuya, pohon khas jalan-jalan Surabaya. */
export const tabebuya = (o = {}) => tree({ h: 3.6, tones: ["#86b05c", "#98c06a"], leaves: 5600, spread: 1.12, trunk: "#7c6552", ...o, blossom: { amount: 0.84, colors: ["#f7b9d1", "#f19cc0"] } });

export function bush({ r = 0.5, seed = 1, tones = ["#6b9f4b", "#8ab95f"], count = 900, squash = 0.75, flowers = null } = {}) {
  const g = new THREE.Group();
  const q0 = rng(seed);
  const n = noise3(seed);
  const lists = tones.map(() => []);
  const fl = [];
  const up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < count; i++) {
    const y = q0.range(0, 1), a = q0() * TAU, s = Math.sqrt(1 - y * y);
    const d = new THREE.Vector3(s * Math.cos(a), y, s * Math.sin(a));
    const rad = r * (0.7 + 0.35 * q0()) * (1 + 0.25 * n(d.x * 2, d.y * 2, d.z * 2));
    const q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(d.x, d.y * 0.7 + 0.25, d.z).normalize()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(q0.range(-0.7, 0.7), q0.range(-0.7, 0.7), q0() * TAU)));
    const m = compose(new THREE.Vector3(d.x * rad, d.y * rad * squash, d.z * rad), q, q0.range(0.38, 0.7));
    if (flowers && q0() < 0.12) fl.push(m);
    else lists[Math.floor(q0() * tones.length)].push(m);
  }
  lists.forEach((l, i) => l.length && g.add(instanced(LEAF, leafMat(tones[i]), l)));
  if (fl.length) g.add(instanced(PETAL, leafMat(flowers), fl));
  return g;
}

function tuftGeo(seed, blades = 26, spread = 0.13) {
  const r = rng(seed);
  const p = [], ix = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * TAU, d = Math.sqrt(r()) * spread;
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const h = r.range(0.055, 0.13), w = r.range(0.006, 0.0105), yaw = r() * TAU, bend = r.range(0.01, 0.06), by = r() * TAU;
    const cx = Math.cos(yaw) * w, cz = Math.sin(yaw) * w, ox = Math.cos(by) * bend, oz = Math.sin(by) * bend;
    const o = p.length / 3;
    for (let i = 0; i <= 3; i++) {
      const t = i / 3, k = 1 - t * 0.92;
      const x = bx + ox * t * t, y = h * t, z = bz + oz * t * t;
      if (i < 3) p.push(x - cx * k, y, z - cz * k, x + cx * k, y, z + cz * k);
      else p.push(x, y, z);
    }
    ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  // normal diarahkan ke atas supaya hamparan rumput terang merata
  const n = new Float32Array(p.length);
  for (let i = 0; i < n.length; i += 3) { n[i] = (r() - 0.5) * 0.5; n[i + 1] = 0.9; n[i + 2] = (r() - 0.5) * 0.5; }
  g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  g.setIndex(ix);
  return g;
}

/** Hamparan rumput: `where(x, z)` memberi kepadatan 0..1, `ground(x, z)` memberi tinggi tanah. */
export function grass({ w, d, step = 0.15, where, ground = () => 0, seed = 1, tones = ["#93bb62", "#a6ca72", "#82ad54"], tall = 1 }) {
  const g = new THREE.Group();
  const r = rng(seed);
  const n = noise3(seed + 3);
  const geos = [tuftGeo(seed), tuftGeo(seed + 1), tuftGeo(seed + 2)];
  const lists = tones.map(() => geos.map(() => []));
  for (let x = -w / 2; x < w / 2; x += step) for (let z = -d / 2; z < d / 2; z += step) {
    const px = x + r.range(-0.5, 0.5) * step, pz = z + r.range(-0.5, 0.5) * step;
    const k = where(px, pz);
    if (k <= 0.02 || r() > k * 1.4) continue;
    const s = (0.7 + 0.55 * r()) * lerp(0.45, 1, k) * tall * (1 + 0.3 * n(px * 0.4, 0, pz * 0.4));
    const t = clamp(Math.floor((0.5 + 0.5 * n(px * 0.25, 7, pz * 0.25) + r.range(-0.3, 0.3)) * tones.length), 0, tones.length - 1);
    lists[t][Math.floor(r() * 3)].push(compose(new THREE.Vector3(px, ground(px, pz) - 0.008, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * TAU, 0)), new THREE.Vector3(1.15, s, 1.15)));
  }
  lists.forEach((byGeo, i) => byGeo.forEach((l, j) => l.length && g.add(instanced(geos[j], new THREE.MeshPhysicalMaterial({ color: tones[i], roughness: 0.6, side: THREE.DoubleSide }), l))));
  return g;
}

export function rock({ r = 0.3, seed = 1, color = "#b9b8b0" } = {}) {
  const g = new THREE.IcosahedronGeometry(1, 18);
  const n = noise3(seed), q = rng(seed);
  const planes = Array.from({ length: 16 }, () => { const z = q.range(-1, 1), a = q() * TAU, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), z, s * Math.sin(a), q.range(0.68, 1)]; });
  deform(g, (v) => { const u = v.clone().normalize(); let m = 1.2; for (const p of planes) { const d = u.x * p[0] + u.y * p[1] + u.z * p[2]; if (d > 0.1) m = Math.min(m, p[3] / d); } v.copy(u).multiplyScalar(r * m * (1 + 0.04 * n(u.x * 6, u.y * 6, u.z * 6))); v.y *= 0.7; });
  return mesh(weld(g), mat.matte(color, 0.95));
}

// ---------- truk ----------

function wheel(r = 0.4, w = 0.24, dual = false) {
  const g = new THREE.Group();
  const tire = weld(lathe(profile([[r * 0.6, -w / 2], [r * 0.82, -w / 2 - 0.006], [r * 0.96, -w * 0.42], [r, -w * 0.28], [r, w * 0.28], [r * 0.96, w * 0.42], [r * 0.82, w / 2 + 0.006], [r * 0.6, w / 2]], 60), 72));
  const rim = weld(lathe(profile([[0, w * 0.3], [r * 0.16, w * 0.32], [r * 0.2, w * 0.2], [r * 0.48, w * 0.12], [r * 0.56, w * 0.36], [r * 0.62, w * 0.42], [r * 0.62, -w * 0.4], [0, -w * 0.4]], 60), 60));
  const place = (o, z) => { const t = mesh(tire, mat.matte("#1d2022", 0.82)), m = mesh(rim, mat.plastic("#eef0ef", 0.35)); t.position.y = z; m.position.y = z; o.add(t, m); for (let i = 0; i < 6; i++) { const b = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), mat.metal("#9aa1a5", 0.4)); const a = (i / 6) * TAU; b.position.set(Math.cos(a) * r * 0.32, z + w * 0.17, Math.sin(a) * r * 0.32); o.add(b); } };
  place(g, 0);
  if (dual) place(g, -w * 1.12);
  g.rotation.x = Math.PI / 2;
  const o = new THREE.Group();
  o.add(g);
  return o;
}

/** Truk bak ringan menghadap +x. `load` diisi benda muatan di atas bak. */
export function truck({ cab = C.white, bed = C.green, stripe = C.green, load = null, plate = true, closed = false, logo = null } = {}) {
  const g = new THREE.Group();
  const white = mat.paint(cab, 0.3), dark = mat.plastic("#262b2d", 0.5);
  const glassM = new THREE.MeshPhysicalMaterial({ color: "#15262b", roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.5 });
  boxAt(g, 5.0, 0.16, 0.74, dark, -0.1, 0.66, 0, 0.03);
  // kabin: siluet samping diekstrusi
  const s = new THREE.Shape();
  s.moveTo(0, 0.52); s.lineTo(0, 2.12); s.quadraticCurveTo(0, 2.24, 0.12, 2.25); s.lineTo(0.92, 2.27); s.quadraticCurveTo(1.1, 2.27, 1.17, 2.12);
  s.lineTo(1.46, 1.42); s.quadraticCurveTo(1.6, 1.36, 1.62, 1.22); s.lineTo(1.66, 0.62); s.quadraticCurveTo(1.66, 0.52, 1.56, 0.52); s.lineTo(1.4, 0.52);
  s.absarc(0.98, 0.5, 0.46, 0.05, Math.PI - 0.05, false); s.lineTo(0, 0.52);
  const cabG = new THREE.ExtrudeGeometry(s, { depth: 1.66, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 6, curveSegments: 24 });
  cabG.translate(0.72, 0, -0.83);
  g.add(mesh(cabG, white));
  // kaca depan dan samping
  const ws = box(0.02, 0.74, 1.52, glassM, 0.009);
  ws.position.set(0.72 + 1.375, 1.79, 0);
  ws.rotation.z = Math.atan2(0.29, 0.7);
  g.add(ws);
  const side = new THREE.Shape();
  side.moveTo(0.2, 1.36); side.lineTo(0.2, 2.0); side.quadraticCurveTo(0.2, 2.08, 0.28, 2.08); side.lineTo(0.94, 2.08); side.lineTo(1.24, 1.36); side.closePath();
  for (const z of [0.905, -0.925]) {
    const w = mesh(new THREE.ExtrudeGeometry(side, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.012, bevelSegments: 2 }), glassM);
    w.position.set(0.72, 0, z);
    g.add(w);
  }
  // garis pintu, gagang, strip warna
  for (const z of [0.905, -0.905]) {
    boxAt(g, 1.4, 0.12, 0.02, mat.paint(stripe, 0.35), 0.72 + 0.72, 1.08, z, 0.008);
    boxAt(g, 0.16, 0.035, 0.03, dark, 0.72 + 0.36, 1.24, z, 0.01);
    boxAt(g, 0.012, 1.3, 0.012, mat.matte("#b9c0be"), 0.72 + 0.16, 1.45, z + Math.sign(z) * -0.004, 0.004);
  }
  // muka: gril, bumper, lampu, pelat
  boxAt(g, 0.05, 0.22, 1.1, dark, 0.72 + 1.7, 1.06, 0, 0.02);
  for (let i = 0; i < 4; i++) boxAt(g, 0.02, 0.018, 1.04, mat.metal("#c9ced1", 0.3), 0.72 + 1.732, 0.985 + i * 0.05, 0, 0.004);
  boxAt(g, 0.18, 0.2, 1.84, mat.plastic("#3a4042", 0.45), 0.72 + 1.7, 0.6, 0, 0.06);
  for (const z of [0.7, -0.7]) {
    boxAt(g, 0.06, 0.2, 0.3, new THREE.MeshPhysicalMaterial({ color: "#f5f8fa", roughness: 0.08, clearcoat: 1, metalness: 0.1 }), 0.72 + 1.695, 1.05, z, 0.03);
    boxAt(g, 0.05, 0.07, 0.24, mat.plastic("#ff9d2e", 0.25), 0.72 + 1.71, 0.88, z, 0.02);
  }
  if (plate) boxAt(g, 0.02, 0.1, 0.42, mat.plastic("#ffffff", 0.4), 0.72 + 1.8, 0.62, 0, 0.008);
  // spion
  for (const z of [1.12, -1.12]) {
    g.add(mesh(tube([[0.72 + 1.12, 1.9, z * 0.82], [0.72 + 1.22, 1.92, z * 0.95], [0.72 + 1.24, 1.84, z]], 0.014, 20, 8), dark));
    boxAt(g, 0.06, 0.3, 0.16, dark, 0.72 + 1.25, 1.74, z, 0.025);
  }
  // bak
  const bm = mat.paint(bed, 0.38);
  if (closed) {
    boxAt(g, 3.3, 1.78, 1.92, mat.paint(C.white, 0.35), -1.12, 1.7, 0, 0.05);
    for (const z of [0.965, -0.965]) { boxAt(g, 3.3, 0.16, 0.02, bm, -1.12, 0.98, z, 0.008); if (logo) { const p = mesh(new THREE.PlaneGeometry(2.0, 0.62), new THREE.MeshPhysicalMaterial({ map: logo, transparent: true, roughness: 0.4 })); p.position.set(-1.12, 1.78, z + Math.sign(z) * 0.012); if (z < 0) p.rotation.y = Math.PI; g.add(p); } }
  } else {
    boxAt(g, 3.3, 0.12, 1.92, bm, -1.12, 0.84, 0, 0.03);
    for (const z of [0.93, -0.93]) {
      boxAt(g, 3.3, 0.42, 0.06, bm, -1.12, 1.09, z, 0.02);
      for (let i = 0; i < 5; i++) boxAt(g, 0.07, 0.95, 0.08, bm, -2.7 + i * 0.79, 1.36, z, 0.015);
      for (const y of [1.45, 1.66]) boxAt(g, 3.3, 0.07, 0.045, bm, -1.12, y, z, 0.012);
    }
    boxAt(g, 0.06, 0.42, 1.86, bm, -2.75, 1.09, 0, 0.02);
    boxAt(g, 0.08, 1.35, 1.88, bm, 0.52, 1.5, 0, 0.02);
    for (let i = 0; i < 4; i++) boxAt(g, 0.06, 1.1, 0.06, mat.paint("#0b7f4b", 0.4), 0.57, 1.52, -0.66 + i * 0.44, 0.01);
  }
  for (const z of [0.98, -0.98]) boxAt(g, 0.9, 0.06, 0.1, dark, -1.75, 0.92, z * 0.92, 0.02);
  for (const [x, dual] of [[1.7, false], [-1.75, true]]) for (const z of [0.76, -0.76]) {
    const w = wheel(0.4, 0.23, dual);
    w.position.set(x, 0.4, z);
    if (z < 0) w.rotation.y = Math.PI;
    g.add(w);
  }
  if (load) { load.position.set(-1.12, 0.9, 0); g.add(load); }
  return g;
}

// ---------- bal, karung jumbo, palet, keranjang ----------

const lowBottles = new Map();
function bottleLow(seed, tint) {
  const k = `${seed}:${tint}`;
  if (!lowBottles.has(k)) {
    const b = bottle({ kind: seed % 2 ? "air" : "kecil", seed, crush: 0.75, seg: 26, capOff: false, cap: "#2a6cc4" });
    const shell = b.children[0].geometry, cap = b.children[1].geometry;
    shell.translate(0, -b.userData.h / 2, 0); cap.translate(0, -b.userData.h / 2, 0);
    lowBottles.set(k, { shell, cap });
  }
  return lowBottles.get(k);
}

/** Sebar benda di permukaan balok agar tampak seperti bal padat. */
function shellPlacements(w, h, d, sx, sy, r, jitter = 0.03) {
  const out = [];
  const face = (u, v, fn) => { for (let a = -u / 2 + sx / 2; a <= u / 2 - sx / 4; a += sx) for (let b = -v / 2 + sy / 2; b <= v / 2 - sy / 4; b += sy) out.push(fn(a + r.range(-jitter, jitter), b + r.range(-jitter, jitter))); };
  face(w, h, (a, b) => [[a, b, d / 2 - 0.03], [0, 0]]);
  face(w, h, (a, b) => [[a, b, -d / 2 + 0.03], [0, 0]]);
  face(d, h, (a, b) => [[w / 2 - 0.03, b, a], [0, Math.PI / 2]]);
  face(d, h, (a, b) => [[-w / 2 + 0.03, b, a], [0, Math.PI / 2]]);
  face(w, d, (a, b) => [[a, h / 2 - 0.03, b], [Math.PI / 2, 0]]);
  return out;
}

function straps(g, w, h, d, n = 3, color = "#1e2a2a") {
  const m = mat.plastic(color, 0.5);
  for (let i = 0; i < n; i++) {
    const x = (-0.5 + (i + 1) / (n + 1)) * w;
    boxAt(g, 0.02, h + 0.035, 0.012, m, x, h / 2, d / 2 + 0.014, 0.005);
    boxAt(g, 0.02, h + 0.035, 0.012, m, x, h / 2, -d / 2 - 0.014, 0.005);
    boxAt(g, 0.02, 0.012, d + 0.035, m, x, h + 0.012, 0, 0.005);
  }
}

export function balePet({ w = 1.15, h = 0.95, d = 0.9, seed = 1, tints = ["#e8f3f3", "#dff0ee", "#cfe6ea"], caps = "#2a6cc4" } = {}) {
  const g = new THREE.Group();
  const r = rng(seed);
  boxAt(g, w * 0.93, h * 0.93, d * 0.93, mat.matte("#a9bfc0", 0.9), 0, h / 2, 0, 0.04);
  const pl = shellPlacements(w, h, d, 0.15, 0.062, r);
  const lists = Array.from({ length: 4 }, () => []);
  for (const [p, [rx, ry]] of pl) {
    const roll = r() < 0.72 ? Math.PI / 2 + r.range(-0.3, 0.3) : r.range(-0.6, 0.6);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(-0.25, 0.25), r.range(-0.25, 0.25), roll)));
    lists[Math.floor(r() * 4)].push(compose(new THREE.Vector3(p[0], p[1] + h / 2, p[2]), q, new THREE.Vector3(0.1, 0.092, 0.075)));
  }
  lists.forEach((l, i) => {
    const b = bottleLow(i + 1);
    const m = new THREE.MeshPhysicalMaterial({ color: tints[i % tints.length], roughness: 0.12, transmission: 0.55, thickness: 0, ior: 1.45, side: THREE.DoubleSide });
    g.add(instanced(b.shell, m, l), instanced(b.cap, mat.plastic(i === 2 ? "#ffffff" : i === 1 ? "#1fa55f" : caps, 0.4), l.filter((_, j) => j % 2 === 0)));
  });
  straps(g, w, h, d);
  return g;
}

export function baleCan({ w = 0.95, h = 0.75, d = 0.8, seed = 1 } = {}) {
  const g = new THREE.Group();
  const r = rng(seed);
  boxAt(g, w * 0.92, h * 0.92, d * 0.92, mat.metal("#8d9497", 0.6), 0, h / 2, 0, 0.03);
  const cols = ["#dfe3e6", "#cf3a34", "#1b63c4", "#dfe3e6", "#17935c", "#e8a01c"];
  const geo = can({ crush: 0.85, seed: 5 }).children[0].geometry;
  geo.translate(0, -0.33, 0);
  const lists = cols.map(() => []);
  for (const [p, [rx, ry]] of shellPlacements(w, h, d, 0.075, 0.07, r, 0.015)) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(-0.6, 0.6), r.range(-0.6, 0.6), r() * TAU)));
    lists[Math.floor(r() * cols.length)].push(compose(new THREE.Vector3(p[0], p[1] + h / 2, p[2]), q, 0.105));
  }
  lists.forEach((l, i) => g.add(instanced(geo, new THREE.MeshPhysicalMaterial({ color: cols[i], metalness: 0.9, roughness: 0.32, side: THREE.DoubleSide }), l)));
  straps(g, w, h, d, 2);
  return g;
}

const cardTex = new Map();
export function baleCard({ w = 1.15, h = 0.95, d = 0.9, seed = 1 } = {}) {
  const g = new THREE.Group();
  const r = rng(seed);
  if (!cardTex.size) for (let i = 0; i < 4; i++) cardTex.set(i, { f: mat.tex(cardboard({ seed: i + 2, base: [[199, 161, 117], [186, 146, 102], [207, 172, 130], [178, 138, 96]][i], w: 256, h: 256 }), 0.95), e: mat.tex(flute(30), 0.95) });
  let y = 0;
  while (y < h) {
    const t = r.range(0.02, 0.034);
    const m = cardTex.get(Math.floor(r() * 4));
    const b = mesh(new THREE.BoxGeometry(w - r() * 0.07, t, d - r() * 0.07), [m.e, m.e, m.f, m.f, m.e, m.e]);
    b.position.set(r.range(-0.022, 0.022), y + t / 2, r.range(-0.022, 0.022));
    b.rotation.y = r.range(-0.02, 0.02);
    g.add(b);
    y += t + 0.003;
  }
  straps(g, w, y, d, 2, "#e8ece9");
  g.userData.h = y;
  return g;
}

export function jumbo({ s = 0.95, h = 1.0, seed = 1, fill = null, color = "#f6f6f2", band = C.green } = {}) {
  const g = new THREE.Group();
  const n = noise3(seed);
  const f = (x, y, z) => {
    const t = clamp(y / h);
    const bulge = 0.055 * Math.sin(Math.PI * t) + 0.018 * n(x * 3, y * 3, z * 3);
    let d = sd.box(x, y - h / 2, z, s / 2 + bulge, h / 2, s / 2 + bulge, 0.11);
    if (fill) d = sd.cut(d, sd.box(x, y - h, z, s / 2 - 0.05, 0.13, s / 2 - 0.05, 0.05), 0.02);
    return d;
  };
  g.add(mesh(sdfMesh(f, [-s * 0.68, -0.06, -s * 0.68], [s * 0.68, h + 0.08, s * 0.68], 72), mat.matte(color, 0.78)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = (s / 2 - 0.03) * sx, z = (s / 2 - 0.03) * sz;
    g.add(mesh(tube([[x, h * 0.55, z + 0.035 * sz], [x, h, z + 0.01 * sz], [x - 0.02 * sx, h + 0.17, z - 0.09 * sz], [x - 0.02 * sx, h + 0.15, z - 0.17 * sz], [x, h - 0.02, z - 0.22 * sz]], 0.017, 50, 8), mat.matte(band, 0.8)));
  }
  if (fill) { fill.position.y = h - 0.14; g.add(fill); }
  return g;
}

/** Gundukan benda kecil (cacahan, tutup, botol) untuk isi wadah. */
export function mound({ w = 0.8, d = 0.8, h = 0.2, geo, scale = 0.1, colors = ["#ffffff"], count = 400, seed = 1, make = (c) => mat.plastic(c, 0.35) } = {}) {
  const g = new THREE.Group();
  const r = rng(seed);
  const lists = colors.map(() => []);
  boxAt(g, w * 0.94, 0.06, d * 0.94, mat.matte("#9aa7a3"), 0, -0.01, 0, 0.02);
  for (let i = 0; i < count; i++) {
    const x = r.range(-0.5, 0.5), z = r.range(-0.5, 0.5);
    const k = Math.max(0, 1 - Math.pow(Math.max(Math.abs(x), Math.abs(z)) * 2, 2.4));
    const y = h * k * r.range(0.55, 1.02);
    lists[Math.floor(r() * colors.length)].push(compose(new THREE.Vector3(x * w, y, z * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * TAU, r() * TAU, r() * TAU)), scale * r.range(0.85, 1.15)));
  }
  lists.forEach((l, i) => l.length && g.add(instanced(geo, make(colors[i]), l)));
  return g;
}

export const flakeGeo = () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(1, 0.2); s.lineTo(0.8, 0.9); s.lineTo(0.2, 0.75); const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }); g.center(); return g; };

export function pallet({ w = 1.2, d = 1.0 } = {}) {
  const g = new THREE.Group();
  const wood = mat.matte("#cfa873", 0.85), wood2 = mat.matte("#bf955f", 0.88);
  for (let i = 0; i < 6; i++) boxAt(g, w, 0.022, 0.12, i % 2 ? wood : wood2, 0, 0.125, -d / 2 + 0.06 + i * ((d - 0.12) / 5), 0.006);
  for (const z of [-d / 2 + 0.06, 0, d / 2 - 0.06]) { boxAt(g, w, 0.02, 0.1, wood2, 0, 0.012, z, 0.005); for (const x of [-w / 2 + 0.07, 0, w / 2 - 0.07]) boxAt(g, 0.13, 0.09, 0.1, wood, x, 0.067, z, 0.008); }
  return g;
}

/** Keranjang plastik terbuka dengan rusuk dan pegangan. */
export function crate({ w = 0.62, h = 0.36, d = 0.44, color = C.green, fill = null, label = null } = {}) {
  const g = new THREE.Group();
  const m = mat.plastic(color, 0.36);
  const t = 0.022;
  boxAt(g, w, t, d, m, 0, t / 2, 0, 0.008);
  for (const s of [-1, 1]) {
    boxAt(g, w, h, t, m, 0, h / 2, (s * (d - t)) / 2, 0.009);
    boxAt(g, t, h, d, m, (s * (w - t)) / 2, h / 2, 0, 0.009);
    boxAt(g, w + 0.045, 0.034, 0.04, m, 0, h - 0.008, (s * (d + 0.008)) / 2, 0.012);
    boxAt(g, 0.04, 0.034, d + 0.045, m, (s * (w + 0.008)) / 2, h - 0.008, 0, 0.012);
    for (let i = 0; i < 4; i++) boxAt(g, 0.018, h * 0.86, 0.016, m, -w / 2 + ((i + 0.5) * w) / 4 + (i < 2 ? -0.03 : 0.03), h * 0.47, (s * (d + 0.012)) / 2, 0.006);
  }
  if (label) { const p = mesh(new THREE.PlaneGeometry(w * 0.36, h * 0.42), mat.tex(label, 0.5)); p.position.set(0, h * 0.5, d / 2 + 0.018); g.add(p); }
  if (fill) { fill.position.y = h - 0.09; g.add(fill); }
  return g;
}

// ---------- layar, meja, timbangan, HP ----------

export function screenTex(draw, w = 512, h = 288) {
  return canvasTex(w, h, draw, { aniso: 4 });
}

export function scaleHeadTex(text = "12,45", unit = "kg") {
  return screenTex((g, w, h) => {
    g.fillStyle = "#0b2420"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#79f2b0"; g.textBaseline = "alphabetic"; g.textAlign = "right";
    g.font = `700 ${h * 0.5}px "Segoe UI", Arial`; g.fillText(text, w * 0.77, h * 0.72);
    g.font = `600 ${h * 0.22}px "Segoe UI", Arial`; g.textAlign = "left"; g.fillText(unit, w * 0.8, h * 0.72);
    g.fillStyle = "rgba(121,242,176,0.55)"; g.fillRect(w * 0.06, h * 0.86, w * 0.88, 5);
    g.beginPath(); g.arc(w * 0.09, h * 0.17, 11, 0, 7); g.fillStyle = "#79f2b0"; g.fill();
  });
}

/** Timbangan lantai digital dengan tiang dan layar. */
export function floorScale({ size = 0.78, text = "12,45", glow = 1.5 } = {}) {
  const g = new THREE.Group();
  const steel = mat.metal("#d3d8da", 0.3), dark = mat.plastic("#2b3335", 0.45), white = mat.plastic("#f4f6f5", 0.32);
  boxAt(g, size, 0.055, size, dark, 0, 0.055, 0, 0.02);
  boxAt(g, size - 0.03, 0.022, size - 0.03, steel, 0, 0.093, 0, 0.009);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const f = mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.03, 24), dark); f.position.set((x * size) / 2.5, 0.015, (z * size) / 2.5); g.add(f); }
  g.add(mesh(tube([[0, 0.06, -size / 2 - 0.02], [0, 0.6, -size / 2 - 0.025], [0, 1.0, -size / 2 - 0.02]], 0.022, 30, 14), steel));
  const head = new THREE.Group();
  head.add(box(0.36, 0.23, 0.07, white, 0.03));
  const scr = mesh(new THREE.PlaneGeometry(0.29, 0.13), new THREE.MeshPhysicalMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: scaleHeadTex(text), emissiveIntensity: glow, roughness: 0.12 }));
  scr.position.set(0, 0.028, 0.0362);
  head.add(scr);
  for (let i = 0; i < 4; i++) { const b = box(0.045, 0.022, 0.012, mat.plastic(i === 3 ? C.green : "#cfd6d3", 0.4), 0.006); b.position.set(-0.1 + i * 0.066, -0.077, 0.036); head.add(b); }
  head.position.set(0, 1.09, -size / 2);
  head.rotation.x = -0.3;
  g.add(head);
  return g;
}

export function counter({ w = 1.7, h = 0.92, d = 0.7, front = C.white, top = C.wood, logo = null } = {}) {
  const g = new THREE.Group();
  boxAt(g, w, h - 0.05, d, mat.plastic(front, 0.5), 0, (h - 0.05) / 2, 0, 0.03);
  boxAt(g, w + 0.12, 0.055, d + 0.1, mat.matte(top, 0.6), 0, h - 0.025, 0, 0.018);
  boxAt(g, w, 0.09, 0.02, mat.plastic(C.green, 0.4), 0, 0.12, d / 2 + 0.004, 0.006);
  if (logo) { const p = mesh(new THREE.PlaneGeometry(0.62, 0.4), new THREE.MeshPhysicalMaterial({ map: logo, transparent: true, roughness: 0.5 })); p.position.set(0, h * 0.55, d / 2 + 0.006); g.add(p); }
  return g;
}

export function phone({ tex = null, w = 0.72, h = 1.5, color = "#12201f", glow = 1.0 } = {}) {
  const g = new THREE.Group();
  g.add(box(w, h, 0.075, mat.plastic(color, 0.25, { coat: 0.6 }), 0.036));
  const s = mesh(new THREE.PlaneGeometry(w - 0.05, h - 0.05), new THREE.MeshPhysicalMaterial(tex ? { color: 0x050505, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow, roughness: 0.08 } : { color: "#0b2420", roughness: 0.08 }));
  s.position.z = 0.0385;
  g.add(s);
  return g;
}

// ---------- bangunan ----------

export function solar({ cols = 4, rows = 2, w = 0.62, h = 1.0 } = {}) {
  const g = new THREE.Group();
  const t = canvasTex(256, 384, (c, W, H) => { c.fillStyle = "#142c52"; c.fillRect(0, 0, W, H); c.strokeStyle = "rgba(190,214,240,0.55)"; c.lineWidth = 2; for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo((i * W) / 6, 0); c.lineTo((i * W) / 6, H); c.stroke(); } for (let i = 0; i <= 9; i++) { c.beginPath(); c.moveTo(0, (i * H) / 9); c.lineTo(W, (i * H) / 9); c.stroke(); } });
  const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
  const fr = mat.metal("#dfe3e5", 0.35);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = (i - (cols - 1) / 2) * (w + 0.035), z = (j - (rows - 1) / 2) * (h + 0.035);
    boxAt(g, w, 0.035, h, fr, x, 0, z, 0.008);
    const p = mesh(new THREE.PlaneGeometry(w - 0.045, h - 0.045).rotateX(-Math.PI / 2), m);
    p.position.set(x, 0.0185, z);
    g.add(p);
  }
  return g;
}

export function corrugated(w, d, { step = 0.16, amp = 0.022, color = C.deep, t = 0.03 } = {}) {
  const n = Math.round(w / step) * 8;
  const g = new THREE.BoxGeometry(w, t, d, n, 1, 1);
  deform(g, (v) => { v.y += amp * Math.pow(Math.abs(Math.sin((v.x / step) * Math.PI)), 0.6); });
  g.computeVertexNormals();
  return mesh(g, mat.paint(color, 0.45));
}

export function signTex(text, { bg = "#0f4d4c", fg = "#ffffff", w = 1600, h = 260, size = 0.56, mark = null } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = `800 ${h * size}px "Segoe UI", Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.letterSpacing = "6px";
    if (mark) { const m = g.measureText(text).width, mh = h * 0.6, mw = (mark.width / mark.height) * mh; g.drawImage(mark, w / 2 - (m + mw + 40) / 2, (h - mh) / 2, mw, mh); g.fillText(text, w / 2 + (mw + 40) / 2, h * 0.53); }
    else g.fillText(text, w / 2, h * 0.53);
  }, { aniso: 8 });
}

export const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

/** Gedung bank sampah: dinding putih, kisi kayu, atap miring dengan panel surya, muka terbuka. Lebar sepanjang x, muka ke +z. */
export function depot({ w = 8.2, d = 4.6, hf = 3.0, hb = 3.95, sign = "BANK SAMPAH", mark = null, inside = null } = {}) {
  const g = new THREE.Group();
  const wall = mat.matte("#f4f5f1", 0.9), wood = mat.matte("#c4935a", 0.75), frame = mat.paint(C.deep, 0.4);
  boxAt(g, w + 0.7, 0.16, d + 1.1, mat.matte("#d9dad4", 0.92), 0, 0.08, 0.2, 0.04);
  boxAt(g, w, hb, 0.14, wall, 0, 0.16 + hb / 2, -d / 2 + 0.07, 0.02);
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape();
    sh.moveTo(-d / 2, 0); sh.lineTo(-d / 2, hb); sh.lineTo(d / 2 - 0.5, lerp(hb, hf, (d - 0.5) / d)); sh.lineTo(d / 2 - 0.5, 0); sh.closePath();
    const wg = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false });
    wg.rotateY(-Math.PI / 2);
    const m = mesh(wg, wall);
    m.position.set((s * w) / 2 + (s < 0 ? 0.14 : 0), 0.16, 0);
    g.add(m);
  }
  // kisi kayu di kiri muka
  for (let i = 0; i < 13; i++) boxAt(g, 0.07, hf - 0.55, 0.09, wood, -w / 2 + 0.2 + i * 0.135, 0.16 + (hf - 0.55) / 2, d / 2 - 0.55, 0.012);
  // kolom
  for (const x of [-w / 2 + 1.95, w / 2 - 0.12, w / 2 - 3.1]) boxAt(g, 0.14, hf - 0.2, 0.14, frame, x, 0.16 + (hf - 0.2) / 2, d / 2 - 0.3, 0.02);
  // atap miring
  const L = Math.hypot(d + 1.3, hf - hb), ang = Math.atan2(hf - hb, d + 0.2);
  const roof = new THREE.Group();
  roof.add(corrugated(w + 0.9, L, { color: "#12605a" }));
  const pv = solar({ cols: 8, rows: 3, w: 0.8, h: 1.22 });
  pv.position.set(0.15, 0.085, -0.1);
  roof.add(pv);
  boxAt(roof, w + 0.96, 0.2, 0.09, frame, 0, -0.05, L / 2, 0.02);
  roof.position.set(0, 0.16 + (hf + hb) / 2 + 0.12, 0.15);
  roof.rotation.x = -ang;
  g.add(roof);
  // papan nama
  const sg = new THREE.Group();
  boxAt(sg, 4.3, 0.62, 0.08, frame, 0, 0, 0, 0.03);
  const st = mesh(new THREE.PlaneGeometry(4.16, 0.52), mat.tex(signTex(sign, { mark, w: 2080, h: 260 }), 0.45));
  st.position.z = 0.043;
  sg.add(st);
  sg.position.set(w / 2 - 2.45, hf - 0.5, d / 2 + 0.04);
  g.add(sg);
  if (inside) { inside.position.y = 0.16; g.add(inside); }
  return g;
}

/** Rak besi berisi keranjang warna. */
export function shelf({ w = 2.4, h = 1.9, d = 0.55, levels = 3, colors = [C.green, "#2a6cc4", "#f2b21b", "#ffffff"], fills = [] } = {}) {
  const g = new THREE.Group();
  const m = mat.metal("#aab2b4", 0.4);
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) boxAt(g, 0.045, h, 0.045, m, x, h / 2, z, 0.008);
  let k = 0;
  for (let l = 0; l < levels; l++) {
    const y = 0.2 + (l * (h - 0.35)) / (levels - 0.35);
    boxAt(g, w, 0.035, d, mat.matte("#d8c09a", 0.8), 0, y, 0, 0.008);
    const n = Math.floor(w / 0.72);
    for (let i = 0; i < n; i++) { const c = crate({ color: colors[k % colors.length], fill: fills.length ? fills[k % fills.length]() : null }); c.position.set(-w / 2 + (i + 0.5) * (w / n), y + 0.018, 0); g.add(c); k++; }
  }
  return g;
}

export function lamp({ h = 2.6 } = {}) {
  const g = new THREE.Group();
  g.add(mesh(tube([[0, 0, 0], [0, h * 0.8, 0], [0.1, h, 0], [0.45, h + 0.02, 0]], 0.03, 40, 10), mat.paint("#2c3a39", 0.4)));
  boxAt(g, 0.36, 0.045, 0.13, mat.plastic("#f6f7f5", 0.3), 0.55, h, 0, 0.018);
  return g;
}

export function cone() {
  const g = new THREE.Group();
  g.add(mesh(weld(lathe(profile([[0, 0.5], [0.03, 0.5], [0.12, 0.05], [0.13, 0.03], [0, 0.03]], 40), 48)), mat.plastic("#f2672a", 0.45)));
  boxAt(g, 0.34, 0.03, 0.34, mat.plastic("#f2672a", 0.45), 0, 0.015, 0, 0.01);
  const b = mesh(weld(lathe([new THREE.Vector2(0.083, 0.24), new THREE.Vector2(0.063, 0.34)], 48)), mat.plastic("#ffffff", 0.4));
  g.add(b);
  return g;
}

/** Rumah kecil polos untuk latar kota. */
export function house({ w = 1.6, d = 1.4, h = 1.2, roof = "#c9694a", wall = "#f3f1ea", seed = 1 } = {}) {
  const g = new THREE.Group();
  const r = rng(seed);
  boxAt(g, w, h, d, mat.matte(wall, 0.9), 0, h / 2, 0, 0.02);
  const s = new THREE.Shape();
  s.moveTo(-d / 2 - 0.12, 0); s.lineTo(0, 0.55); s.lineTo(d / 2 + 0.12, 0); s.closePath();
  const rg = new THREE.ExtrudeGeometry(s, { depth: w + 0.24, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  rg.rotateY(Math.PI / 2);
  rg.translate(-w / 2 - 0.12, h, 0);
  g.add(mesh(rg, mat.matte(roof, 0.8)));
  const glass = new THREE.MeshPhysicalMaterial({ color: "#2b4350", roughness: 0.08, clearcoat: 1 });
  boxAt(g, 0.3, 0.62, 0.03, mat.matte("#9a6b42", 0.7), r.range(-0.2, 0.2), 0.31, d / 2 + 0.005, 0.01);
  for (const x of [-w * 0.32, w * 0.32]) boxAt(g, 0.3, 0.28, 0.03, glass, x, h * 0.58, d / 2 + 0.005, 0.01);
  return g;
}

/** Gedung kota dengan jendela kisi. */
export function tower({ w = 1.6, d = 1.4, h = 4, color = "#f2f4f2", glass = "#4f7f86", floors = 8, green = false } = {}) {
  const g = new THREE.Group();
  boxAt(g, w, h, d, mat.matte(color, 0.85), 0, h / 2, 0, 0.04);
  const gm = new THREE.MeshPhysicalMaterial({ color: glass, roughness: 0.08, clearcoat: 1 });
  const fh = (h - 0.3) / floors;
  for (let i = 0; i < floors; i++) {
    const y = 0.25 + fh * (i + 0.5);
    for (const [ww, dd, x, z] of [[w * 0.84, 0.02, 0, d / 2 + 0.003], [w * 0.84, 0.02, 0, -d / 2 - 0.003], [0.02, d * 0.82, w / 2 + 0.003, 0], [0.02, d * 0.82, -w / 2 - 0.003, 0]]) boxAt(g, ww, fh * 0.52, dd, gm, x, y, z, 0.006);
  }
  boxAt(g, w * 0.9, 0.05, d * 0.9, mat.matte(green ? "#6cae48" : "#dfe3e0", 0.9), 0, h + 0.02, 0, 0.02);
  return g;
}

/** Penanda peta. */
export function pin({ color = C.green, h = 0.9, r = 0.24 } = {}) {
  const g = new THREE.Group();
  const f = (x, y, z) => {
    const s = Math.hypot(x, y - h, z) - r;
    const t = clamp(y / h);
    const c = Math.hypot(x, z) - r * 0.94 * Math.pow(t, 1.15);
    return sd.union(s, Math.max(c * 0.8, y - h, -y), 0.05);
  };
  g.add(mesh(sdfMesh(f, [-r * 1.3, -0.03, -r * 1.3], [r * 1.3, h + r * 1.25, r * 1.3], 70), mat.plastic(color, 0.22, { coat: 0.7 })));
  const dot = mesh(new THREE.SphereGeometry(r * 0.44, 32, 24), mat.plastic("#ffffff", 0.3));
  dot.scale.z = 0.35;
  dot.position.set(0, h, r * 0.93);
  g.add(dot);
  return g;
}

export { merge, sheet, rbox, sstep };

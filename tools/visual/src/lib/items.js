import * as THREE from "three/webgpu";
import { clamp, deform, lathe, lerp, merge, noise3, profile, rbox, rng, sd, sdfMesh, smoothNormals, sstep, tube, weld } from "./geo.js";
import * as mat from "./mats.js";
import { canvasTex, cardboard, flute, recycleMark, weave } from "./tex.js";

// Satuan: 1 = 10 cm.
const TAU = Math.PI * 2;

/** Penyok botol bekas: lipatan tajam + lekuk halus, leher tetap kaku. */
function crusher(seed, amount, h, bend = 0) {
  const n = noise3(seed);
  const r = rng(seed + 7);
  const a0 = r() * TAU, f = 1.5 + r() * 0.8;
  return (v) => {
    const t = v.y / h;
    const k = amount * sstep(0.02, 0.2, t) * (1 - sstep(0.66, 0.8, t));
    const ridge = 1 - Math.abs(n(v.x * 1.6 + 3, v.y * f, v.z * 1.6));
    const soft = n(v.x * 1.1, v.y * 0.9 + 9, v.z * 1.1);
    const flat = Math.max(0, Math.cos(Math.atan2(v.x, v.z) - a0));
    const s = 1 - k * (0.42 * Math.pow(ridge, 3) + 0.2 * soft + 0.35 * flat * flat);
    v.x *= s;
    v.z *= s;
    if (bend) {
      const b = bend * t * t;
      v.x += Math.sin(a0) * b;
      v.z += Math.cos(a0) * b;
      v.y -= Math.abs(b) * 0.25 * t;
    }
  };
}

function capGeo(r, h, ridges = 60) {
  const pts = profile([[0, h], [r * 0.7, h], [r * 0.93, h - 0.004], [r, h - 0.03], [r, h * 0.5], [r, 0.02], [r * 0.985, 0], [r * 0.8, 0]], 46);
  return weld(lathe(pts, ridges * 4, (rr, y, a) => [rr > r * 0.96 && y > 0.03 && y < h - 0.035 ? rr - 0.0055 * (0.5 + 0.5 * Math.cos(a * ridges)) : rr, y]));
}

const BOTTLE = {
  // air mineral 600 ml: rusuk rapat, pinggang di tengah
  air: { h: 2.28, r: 0.33, neck: 0.118, label: [1.02, 1.42], outer: [[0, 0.075], [0.14, 0.055], [0.25, 0.012], [0.3, 0.006], [0.327, 0.05], [0.33, 0.12], [0.33, 0.5], [0.33, 0.95], [0.326, 1.0], [0.326, 1.42], [0.33, 1.47], [0.322, 1.6], [0.27, 1.79], [0.185, 1.93], [0.128, 2.0], [0.118, 2.05]], rib: [0.14, 0.94, 0.115, 0.022] },
  // soda 1 liter: bahu panjang, dasar berkelopak
  soda: { h: 2.72, r: 0.4, neck: 0.125, label: [1.12, 1.66], outer: [[0, 0.1], [0.13, 0.07], [0.26, 0.012], [0.33, 0.03], [0.385, 0.16], [0.4, 0.3], [0.4, 0.72], [0.385, 0.95], [0.392, 1.08], [0.392, 1.68], [0.385, 1.78], [0.35, 1.98], [0.26, 2.22], [0.165, 2.4], [0.128, 2.47], [0.125, 2.52]], petal: 0.075 },
  // botol kecil 330 ml
  kecil: { h: 1.72, r: 0.31, neck: 0.115, label: [0.62, 1.0], outer: [[0, 0.07], [0.14, 0.05], [0.24, 0.01], [0.285, 0.008], [0.308, 0.05], [0.31, 0.12], [0.31, 0.58], [0.305, 0.62], [0.305, 1.0], [0.31, 1.05], [0.29, 1.2], [0.2, 1.37], [0.128, 1.45], [0.115, 1.5]], rib: [0.12, 0.56, 0.1, 0.018] },
};

/** Botol PET. Mengembalikan Group: cangkang bening, tutup, label. */
export function bottle({ kind = "air", tint, density, cap = "#1f6fd1", label = null, crush = 0, bend = 0, seed = 1, seg = 96, capOff = false, rough, detail = 170 } = {}) {
  const b = BOTTLE[kind];
  const wall = 0.013;
  const fn = crusher(seed, crush, b.h, bend);
  const outer = profile(b.outer, detail);
  const lip = [new THREE.Vector2(b.neck, b.h - 0.2), new THREE.Vector2(b.neck, b.h - 0.02), new THREE.Vector2(b.neck - 0.02, b.h - 0.012)];
  const ring = [new THREE.Vector2(b.neck + 0.042, b.h - 0.232), new THREE.Vector2(b.neck + 0.044, b.h - 0.215), new THREE.Vector2(b.neck + 0.04, b.h - 0.2)];
  const out = [...outer, ...ring, ...lip];
  const inner = [...outer, new THREE.Vector2(b.neck, b.h - 0.03)].reverse().map((p) => new THREE.Vector2(Math.max(0, p.x - wall), p.y + (p.x < 0.3 && p.y < 0.2 ? wall : 0)));
  const shape = (r, y, a) => {
    if (b.rib && y > b.rib[0] && y < b.rib[1]) {
      const e = sstep(b.rib[0], b.rib[0] + 0.05, y) * (1 - sstep(b.rib[1] - 0.05, b.rib[1], y));
      r -= e * b.rib[3] * Math.pow(0.5 + 0.5 * Math.cos((y / b.rib[2]) * TAU), 2.2);
    }
    if (b.petal && y < 0.34 && r > 0.02) {
      const e = 1 - sstep(0.1, 0.34, y);
      const w = Math.pow(Math.abs(Math.cos(a * 2.5)), 1.6);
      y += e * b.petal * w * sstep(0.03, 0.2, r);
      r -= e * 0.035 * w * sstep(0.2, 0.36, r);
    }
    return [r, y];
  };
  const shell = weld(deform(lathe([...out, ...inner], seg, shape), fn), 2e-4);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(shell, mat.pet(tint, density, rough)));
  if (!capOff) {
    const c = capGeo(b.neck + 0.032, 0.19);
    c.translate(0, b.h - 0.185, 0);
    deform(c, fn);
    c.computeVertexNormals();
    g.add(new THREE.Mesh(c, mat.plastic(cap, 0.36)));
  }
  if (label) {
    const [y0, y1] = b.label;
    const lr = b.outer.find((p) => p[1] >= y0)[0] + 0.004;
    const pts = Array.from({ length: 24 }, (_, i) => new THREE.Vector2(lr, lerp(y0 + 0.01, y1 - 0.01, i / 23)));
    const lg = deform(lathe(pts, seg), fn);
    smoothNormals(lg);
    g.add(new THREE.Mesh(lg, mat.tex(labelTex(label, seed), 0.3, { side: THREE.DoubleSide })));
  }
  g.userData = { r: b.r, h: b.h };
  return g;
}

/** Label polos tanpa merek: pita warna, titik air, dan garis. */
export function labelTex({ bg = "#2c7be5", band = "#ffffff", accent = "#bfe0ff" } = {}, seed = 1) {
  return canvasTex(1024, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = band;
    g.fillRect(0, h * 0.8, w, h * 0.07);
    g.fillStyle = accent;
    g.fillRect(0, h * 0.9, w, h * 0.03);
    for (const o of [0, w / 2]) {
      g.fillStyle = band;
      g.beginPath();
      g.moveTo(o + 180, h * 0.14);
      g.bezierCurveTo(o + 240, h * 0.4, o + 236, h * 0.68, o + 180, h * 0.68);
      g.bezierCurveTo(o + 124, h * 0.68, o + 120, h * 0.4, o + 180, h * 0.14);
      g.fill();
      g.fillStyle = accent;
      g.fillRect(o + 270, h * 0.3, 150, 14);
      g.fillStyle = band;
      g.fillRect(o + 270, h * 0.42, 190, 26);
      g.fillStyle = accent;
      g.fillRect(o + 270, h * 0.6, 90 + r() * 60, 12);
    }
  }, { aniso: 4 });
}

/** Label tegak polos: lingkaran, tetes, dan dua garis. */
export function tagTex({ bg = "#ffffff", band = "#17a567", accent = "#0f4d4c" } = {}) {
  return canvasTex(480, 560, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = band; g.beginPath(); g.arc(w / 2, h * 0.38, 130, 0, 7); g.fill();
    g.fillStyle = bg; g.beginPath(); g.moveTo(w / 2, h * 0.22); g.bezierCurveTo(w / 2 + 84, h * 0.4, w / 2 + 74, h * 0.53, w / 2, h * 0.53); g.bezierCurveTo(w / 2 - 74, h * 0.53, w / 2 - 84, h * 0.4, w / 2, h * 0.22); g.fill();
    g.fillStyle = accent; g.fillRect(w * 0.22, h * 0.74, w * 0.56, 26); g.fillRect(w * 0.32, h * 0.84, w * 0.36, 16);
  });
}

// ---------- plastik keras (HDPE) ----------

export function jerrycan({ color = "#2f73c9", cap = "#e23b3b", seed = 1 } = {}) {
  const f = (x, y, z) => {
    let d = sd.box(x, y - 0.92, z, 0.72, 0.92, 0.42, 0.16);
    // bahu miring dan lekuk pegangan
    d = sd.cut(d, sd.box(x + 0.05, y - 1.72, z, 0.36, 0.17, 0.8, 0.12), 0.12);
    d = sd.union(d, sd.capsule(x, y, z, [-0.52, 1.92, 0], [0.34, 1.92, 0], 0.105), 0.1);
    d = sd.union(d, sd.capsule(x, y, z, [-0.52, 1.6, 0], [-0.52, 1.92, 0], 0.13), 0.09);
    d = sd.union(d, sd.capsule(x, y, z, [0.36, 1.55, 0], [0.36, 1.92, 0], 0.12), 0.09);
    d = sd.union(d, sd.cyl(x - 0.52, y - 1.95, z, 0.17, 0.16, 0.02), 0.06);
    // panel samping cekung
    d = sd.cut(d, sd.box(x, y - 0.8, Math.abs(z) - 0.47, 0.5, 0.55, 0.06, 0.05), 0.05);
    return d;
  };
  const g = new THREE.Group();
  g.add(new THREE.Mesh(sdfMesh(f, [-0.95, -0.08, -0.6], [0.95, 2.25, 0.6], 150), mat.plastic(color, 0.38)));
  const c = capGeo(0.2, 0.2, 40);
  c.translate(0.52, 2.06, 0);
  g.add(new THREE.Mesh(c, mat.plastic(cap, 0.35)));
  g.userData = { box: [0.74, 1.05, 0.44] };
  return g;
}

export function detergent({ color = "#f2b21b", cap = "#ffffff", label = null, seed = 1 } = {}) {
  const f = (x, y, z) => {
    const w = lerp(0.62, 0.36, sstep(1.0, 2.0, y));
    const cx = lerp(0, -0.1, sstep(1.0, 2.0, y));
    let d = sd.box(x - cx, y - 1.02, z, w, 1.02, lerp(0.34, 0.24, sstep(1.1, 2, y)), 0.2) * 0.85;
    d = sd.cut(d, sd.capsule(x, y, z, [0.3, 1.05, -0.6], [0.3, 1.05, 0.6], 0.0) - 0.155 - 0.0 * y, 0.08);
    d = sd.cut(d, sd.box(x - 0.29, y - 1.22, z, 0.12, 0.26, 0.8, 0.1), 0.1);
    d = sd.union(d, sd.cyl(x + 0.12, y - 2.08, z, 0.17, 0.12, 0.02), 0.08);
    return d;
  };
  const g = new THREE.Group();
  g.add(new THREE.Mesh(sdfMesh(f, [-0.85, -0.08, -0.55], [0.85, 2.3, 0.55], 150), mat.plastic(color, 0.34)));
  const c = capGeo(0.215, 0.34, 34);
  c.translate(-0.12, 2.12, 0);
  g.add(new THREE.Mesh(c, mat.plastic(cap, 0.34)));
  if (label) {
    const p = new THREE.PlaneGeometry(0.6, 0.7, 2, 2);
    const m = new THREE.Mesh(p, mat.tex(tagTex(label), 0.35));
    m.position.set(-0.18, 0.66, 0.347);
    g.add(m);
  }
  g.userData = { box: [0.63, 1.2, 0.35] };
  return g;
}

export function shampoo({ color = "#e8f0ee", cap = "#0f7d5a", h = 1.75, r = 0.3, label = null, seed = 1 } = {}) {
  const pts = profile([[0, 0.02], [r * 0.8, 0.0], [r * 0.97, 0.05], [r, 0.16], [r * 1.02, h * 0.45], [r * 0.98, h * 0.72], [r * 0.8, h * 0.85], [r * 0.5, h * 0.89], [r * 0.42, h * 0.92], [0, h * 0.92]], 90);
  const g = new THREE.Group();
  const sq = (v) => { v.z *= 0.72; };
  g.add(new THREE.Mesh(weld(deform(lathe(pts, 96), sq)), mat.plastic(color, 0.28)));
  const cp = profile([[0, 0.34], [r * 0.46, 0.34], [r * 0.52, 0.31], [r * 0.54, 0.05], [r * 0.54, 0], [0, 0]], 40);
  const cg = weld(lathe(cp, 72));
  cg.translate(0, h * 0.91, 0);
  g.add(new THREE.Mesh(cg, mat.plastic(cap, 0.3)));
  if (label) {
    const lp = Array.from({ length: 20 }, (_, i) => new THREE.Vector2(r * 1.024, lerp(h * 0.2, h * 0.62, i / 19)));
    g.add(new THREE.Mesh(smoothNormals(deform(lathe(lp, 96), sq)), mat.tex(labelTex(label, seed), 0.35)));
  }
  g.userData = { r, h: h * 0.91 + 0.34 };
  return g;
}

// ---------- kaleng & logam ----------

export function can({ color = "#d63a3a", band = "#ffffff", crush = 0, seed = 1, plain = false } = {}) {
  const h = 1.22, r = 0.33;
  const n = noise3(seed);
  const rr = rng(seed);
  const twist = rr.range(-0.5, 0.5), lean = rr() * TAU;
  const fn = (v) => {
    if (!crush) return;
    const t = clamp(v.y / h);
    const mid = Math.sin(t * Math.PI);
    const a = Math.atan2(v.x, v.z);
    const fold = Math.abs(Math.sin(a * 2 + t * 5 + twist * 6));
    const k = 1 - crush * mid * (0.28 * fold + 0.22 * Math.abs(n(v.x * 3, v.y * 3, v.z * 3)));
    v.x *= k;
    v.z *= k;
    const c = Math.cos(twist * crush * t * 2), s = Math.sin(twist * crush * t * 2);
    const x = v.x * c - v.z * s;
    v.z = v.x * s + v.z * c;
    v.x = x + Math.sin(lean) * crush * 0.22 * t;
    v.z += Math.cos(lean) * crush * 0.22 * t;
    v.y *= 1 - crush * (0.42 + 0.08 * Math.cos(a - lean) * t);
  };
  const body = Array.from({ length: 70 }, (_, i) => new THREE.Vector2(r, lerp(0.1, h - 0.12, i / 69)));
  const bg = smoothNormals(deform(lathe(body, 128), fn));
  const bot = weld(deform(lathe(profile([[0, 0.1], [0.14, 0.085], [0.215, 0.03], [0.235, 0.0], [0.25, 0.005], [0.29, 0.05], [0.325, 0.09], [r, 0.1]], 60), 128), fn));
  const top = weld(deform(lathe(profile([[r, h - 0.12], [0.325, h - 0.1], [0.285, h - 0.045], [0.268, h - 0.02], [0.272, h], [0.262, h + 0.006], [0.25, h - 0.01], [0.245, h - 0.055], [0.2, h - 0.05], [0, h - 0.05]], 80), 128), fn));
  const g = new THREE.Group();
  const print = canvasTex(1024, 512, (c, w, hh) => {
    c.fillStyle = color;
    c.fillRect(0, 0, w, hh);
    c.fillStyle = band;
    for (const o of [0, w / 2]) {
      c.save();
      c.translate(o + 200, hh / 2);
      c.rotate(-0.42);
      c.fillRect(-360, -26, 720, 52);
      c.fillRect(-360, 44, 720, 12);
      c.restore();
    }
  }, { aniso: 4 });
  g.add(new THREE.Mesh(bg, new THREE.MeshPhysicalMaterial(plain ? { color: "#dfe3e6", metalness: 1, roughness: 0.22 } : { map: print, metalness: 0.75, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.12 })));
  const alu = mat.metal("#dfe3e6", 0.22);
  g.add(new THREE.Mesh(bot, alu), new THREE.Mesh(top, alu));
  const tab = merge([rbox(0.13, 0.014, 0.2, 0.006).translate(0, 0, 0.02), rbox(0.1, 0.02, 0.05, 0.008).translate(0, 0.004, -0.09)]);
  const tm = new THREE.Mesh(tab, alu);
  const pv = new THREE.Vector3(0, h - 0.035, 0);
  fn(pv);
  tm.position.copy(pv);
  tm.rotation.y = rr() * TAU;
  g.add(tm);
  g.userData = { r: r * (1 - crush * 0.1), h: h * (1 - crush * 0.42) };
  return g;
}

export function tin({ r = 0.42, h = 1.15, open = true, wrap = null, seed = 1 } = {}) {
  const g = new THREE.Group();
  const wall = [[0, 0.03], [r * 0.9, 0.03], [r * 0.93, 0], [r + 0.012, 0], [r + 0.014, 0.03], [r, 0.05]];
  const ribs = [];
  for (let i = 0; i <= 60; i++) {
    const y = lerp(0.05, h - 0.05, i / 60);
    const e = sstep(0.2, 0.32, y) * (1 - sstep(h - 0.32, h - 0.2, y));
    ribs.push([r - e * 0.014 * (0.5 + 0.5 * Math.cos((y / 0.075) * TAU)), y]);
  }
  const rim = [[r + 0.014, h - 0.03], [r + 0.012, h], [r - 0.004, h], [r - 0.012, h - 0.04]];
  const ins = open ? [[r - 0.014, h - 0.1], [r - 0.016, 0.06], [0, 0.05]] : [[r - 0.02, h - 0.05], [r * 0.5, h - 0.045], [0, h - 0.045]];
  const pts = [...wall, ...ribs, ...rim, ...ins].map(([a, b]) => new THREE.Vector2(a, b));
  const geo = lathe(pts, 128);
  g.add(new THREE.Mesh(weld(geo), mat.metal("#cfd3d6", 0.26)));
  if (wrap) {
    const lp = Array.from({ length: 12 }, (_, i) => new THREE.Vector2(r + 0.005, lerp(0.14, h - 0.14, i / 11)));
    g.add(new THREE.Mesh(smoothNormals(lathe(lp, 128)), mat.tex(labelTex(wrap, seed), 0.55)));
  }
  g.userData = { r: r + 0.014, h };
  return g;
}

export function lid({ r = 0.42 } = {}) {
  const pts = profile([[0, 0.02], [r * 0.45, 0.02], [r * 0.5, 0.028], [r * 0.7, 0.02], [r * 0.76, 0.03], [r * 0.95, 0.02], [r, 0.03], [r * 1.01, 0.012], [r * 0.98, 0], [0, 0.006]], 80);
  return new THREE.Mesh(weld(lathe(pts, 128)), mat.metal("#d8dcdf", 0.2));
}

// ---------- kardus ----------

const flat = (w, d, t, seed, mats, bow = 0) => {
  const g = new THREE.BoxGeometry(w, t, d, 24, 1, 24);
  const n = noise3(seed);
  deform(g, (v) => { v.y += bow * (Math.pow(v.x / (w / 2), 2) - 0.5) + 0.018 * n(v.x * 0.7, 0, v.z * 0.7); });
  g.computeVertexNormals();
  return new THREE.Mesh(g, mats);
};

/** Lembar kardus lipat: sisi memakai tekstur gelombang. */
export function sheet({ w = 3, d = 2.2, t = 0.055, seed = 1, print = false, bow = 0, tone = 0 } = {}) {
  const base = [199 + tone, 161 + tone, 117 + tone];
  const face = mat.tex(cardboard({ seed, base, print: print ? (g, W, H) => { recycleMark(g, W * 0.3, H * 0.45, 90); g.fillStyle = "rgba(70,44,20,0.62)"; g.fillRect(W * 0.46, H * 0.38, 220, 22); g.fillRect(W * 0.46, H * 0.44, 150, 16); } : null }), 0.92);
  const e1 = mat.tex(flute(w * 6), 0.95), e2 = mat.tex(flute(d * 6), 0.95);
  return flat(w, d, t, seed, [e2, e2, face, face, e1, e1], bow);
}

/** Kotak kardus terbuka dengan empat sayap. */
export function openBox({ w = 2, h = 1.5, d = 1.6, seed = 1, open = 1, closed = false, qr = null } = {}) {
  const t = 0.05;
  const g = new THREE.Group();
  const side = mat.tex(cardboard({ seed, print: (c, W, H) => { recycleMark(c, W * 0.24, H * 0.7, 92); c.fillStyle = "rgba(70,44,20,0.6)"; for (let i = 0; i < 2; i++) { const x = W * (0.68 + i * 0.13), y = H * 0.7; c.beginPath(); c.moveTo(x, y - 62); c.lineTo(x + 40, y - 8); c.lineTo(x + 15, y - 8); c.lineTo(x + 15, y + 52); c.lineTo(x - 15, y + 52); c.lineTo(x - 15, y - 8); c.lineTo(x - 40, y - 8); c.closePath(); c.fill(); } c.fillRect(W * 0.61, H * 0.77, 260, 12); } }), 0.9);
  const plain = mat.tex(cardboard({ seed: seed + 3 }), 0.92);
  const inside = mat.tex(cardboard({ seed: seed + 5, base: [184, 146, 104] }), 0.95);
  const edge = mat.tex(flute(18), 0.95);
  const wall = (ww, hh, m) => {
    const b = new THREE.BoxGeometry(ww, hh, t);
    return new THREE.Mesh(b, [edge, edge, edge, edge, m, inside]);
  };
  const f = wall(w, h, side); f.position.set(0, h / 2, d / 2 - t / 2);
  const bk = wall(w, h, plain); bk.position.set(0, h / 2, -d / 2 + t / 2); bk.rotation.y = Math.PI;
  const l = wall(d, h, plain); l.position.set(-w / 2 + t / 2, h / 2, 0); l.rotation.y = -Math.PI / 2;
  const rr = wall(d, h, side); rr.position.set(w / 2 - t / 2, h / 2, 0); rr.rotation.y = Math.PI / 2;
  const bt = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), inside); bt.position.y = t / 2;
  g.add(f, bk, l, rr, bt);
  if (closed) {
    const tp = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), [edge, edge, mat.tex(cardboard({ seed: seed + 9, tape: true }), 0.7), plain, edge, edge]);
    tp.position.y = h - t / 2 + 0.002;
    g.add(tp);
  } else {
    const r = rng(seed);
    const flap = (ww, dd, px, pz, ry, ang) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(ww - 0.03, t * 0.9, dd), [edge, edge, inside, plain, edge, edge]);
      m.geometry.translate(0, 0, dd / 2);
      const piv = new THREE.Group();
      piv.position.set(px, h - t / 2, pz);
      piv.rotation.set(0, ry, 0);
      m.rotation.x = ang;
      piv.add(m);
      g.add(piv);
    };
    const L = d * 0.48;
    flap(w, L, 0, d / 2 - t / 2, 0, 0.75 * open + r.range(-0.1, 0.15));
    flap(w, L, 0, -d / 2 + t / 2, Math.PI, 0.35 * open + r.range(-0.1, 0.1));
    flap(d, L * 0.9, w / 2 - t / 2, 0, Math.PI / 2, 0.55 * open + r.range(-0.1, 0.2));
    flap(d, L * 0.9, -w / 2 + t / 2, 0, -Math.PI / 2, 0.3 * open + r.range(-0.1, 0.1));
  }
  if (qr) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(qr.size ?? 0.8, qr.size ?? 0.8), mat.tex(qr.tex, 0.5));
    q.position.set(qr.x ?? 0.2, qr.y ?? h * 0.52, d / 2 + 0.004);
    g.add(q);
  }
  g.userData = { box: [w / 2, h / 2, d / 2] };
  return g;
}

export function rope(w, d, h, { r = 0.022, color = "#e9e2cf", y0 = 0 } = {}) {
  const g = new THREE.Group();
  const loop = (pts) => new THREE.Mesh(tube(pts, r, 260, 10, true), mat.matte(color, 0.9));
  const e = 0.04;
  const c = 0.03;
  const ring = (a, b) => [[-a, y0 + c, 0], [-a, h / 2, 0], [-a, h - c, 0], [-a + c, h + e, 0], [0, h + e, 0], [a - c, h + e, 0], [a, h - c, 0], [a, h / 2, 0], [a, y0 + c, 0], [a - c, y0 - e, 0], [0, y0 - e, 0], [-a + c, y0 - e, 0]].map(([x, y]) => (b ? [0, y, x] : [x, y, 0]));
  g.add(loop(ring(w / 2 + e, false)), loop(ring(d / 2 + e, true)));
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.06, 0.02, 90, 8), mat.matte(color, 0.9));
  knot.position.set(0, h + e + 0.03, 0);
  g.add(knot);
  for (const s of [-1, 1]) g.add(new THREE.Mesh(tube([[0, h + 0.05, 0], [0.14 * s, h + 0.12, 0.08], [0.3 * s, h + 0.05, 0.2], [0.36 * s, h + 0.035, 0.34]], r * 0.9, 60, 8), mat.matte(color, 0.9)));
  return g;
}

/** Kertas remas: bidang-bidang datar berlipatan tajam (irisan setengah ruang acak). */
export function paperBall({ r = 0.34, seed = 1, color = "#f2efe6" } = {}) {
  const g = new THREE.IcosahedronGeometry(1, 40);
  const q = rng(seed);
  const n = noise3(seed);
  const planes = (k, lo, hi) => Array.from({ length: k }, () => {
    const z = q.range(-1, 1), a = q() * TAU, s = Math.sqrt(1 - z * z);
    return [s * Math.cos(a), s * Math.sin(a), z, q.range(lo, hi)];
  });
  const A = planes(34, 0.74, 1), B = planes(46, 0.66, 0.98), C = planes(90, 0.84, 1);
  const cut = (P, u) => { let m = 9; for (const p of P) { const d = u.x * p[0] + u.y * p[1] + u.z * p[2]; if (d > 0.12) m = Math.min(m, p[3] / d); } return Math.min(m, 1.15); };
  deform(g, (v) => {
    const u = v.clone().normalize();
    const t = sstep(-0.08, 0.08, n(u.x * 1.7, u.y * 1.7, u.z * 1.7));
    const k = lerp(cut(A, u), cut(B, u), t);
    v.copy(u).multiplyScalar(r * (0.8 * k + 0.2 * cut(C, u)) * (1 - 0.05 * Math.abs(n(u.x * 4, u.y * 4, u.z * 4))));
  });
  const m = weld(g);
  return new THREE.Mesh(m, new THREE.MeshPhysicalMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }));
}

export function newspaper({ seed = 1, w = 1.5, r = 0.24 } = {}) {
  const pts = [];
  const turns = 5.5;
  for (let i = 0; i <= 420; i++) {
    const t = i / 420;
    const a = t * turns * TAU;
    pts.push([Math.cos(a) * (0.05 + (r - 0.05) * t), Math.sin(a) * (0.05 + (r - 0.05) * t)]);
  }
  const g = new THREE.BufferGeometry();
  const pos = [], uv = [], idx = [];
  pts.forEach(([x, y], i) => { for (const s of [-1, 1]) { pos.push((s * w) / 2, y, x); uv.push(i / 90, s < 0 ? 0 : 1); } });
  for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const t = canvasTex(1024, 1024, (c, W, H) => {
    const q = rng(seed);
    c.fillStyle = "#e9e5da"; c.fillRect(0, 0, W, H);
    for (let x = 40; x < W - 80; x += 200) for (let y = 30; y < H - 30; y += 15) { if (q() < 0.08) { c.fillStyle = "rgba(60,60,60,0.35)"; c.fillRect(x, y, 170, 70); y += 80; continue; } c.fillStyle = `rgba(40,40,40,${0.35 + q() * 0.25})`; c.fillRect(x, y, 90 + q() * 80, 6); }
  });
  return new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide }));
}

// ---------- campuran ----------

/** Bungkus saset menggembung dengan tepi press bergerigi. */
export function sachet({ w = 0.9, h = 1.15, color = "#e2574c", accent = "#ffd166", seed = 1, foil = false } = {}) {
  const n = noise3(seed);
  const g = new THREE.PlaneGeometry(w, h, 70, 90);
  const shape = (sgn) => {
    const c = g.clone();
    deform(c, (v) => {
      const ex = 1 - Math.pow(Math.abs(v.x) / (w / 2), 2.6), ey = 1 - Math.pow(Math.max(0, Math.abs(v.y) - 0) / (h / 2 - 0.08), 3);
      const puff = Math.max(0, ex) * Math.max(0, ey);
      const wr = 0.035 * n(v.x * 5, v.y * 5, sgn * 2) + 0.02 * (1 - Math.abs(n(v.x * 9, v.y * 7, 4)));
      v.z = sgn * (0.15 * Math.pow(puff, 0.55) + wr * Math.min(1, puff * 3)) + 0.05 * n(v.x * 1.2, v.y * 1.2, 1);
    });
    if (sgn < 0) c.index.array.reverse();
    c.computeVertexNormals();
    return c;
  };
  const map = canvasTex(512, 640, (c, W, H) => {
    const gr = c.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, color); gr.addColorStop(1, color);
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.fillStyle = accent; c.beginPath(); c.arc(W / 2, H * 0.42, W * 0.27, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,0.92)"; c.fillRect(W * 0.2, H * 0.7, W * 0.6, 30); c.fillRect(W * 0.3, H * 0.77, W * 0.4, 18);
    c.fillStyle = "rgba(255,255,255,0.35)"; for (let i = 0; i < 22; i++) { c.fillRect(0, i * 2.6, W, 1); c.fillRect(0, H - i * 2.6, W, 1); }
  });
  const m = foil ? mat.metal("#d9dde0", 0.25) : new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, metalness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const o = new THREE.Group();
  o.add(new THREE.Mesh(shape(1), m), new THREE.Mesh(shape(-1), foil ? m : mat.metal("#d2d6d9", 0.3)));
  o.userData = { box: [w / 2, h / 2, 0.14] };
  return o;
}

export function cup({ color = "#f2f5f4", r = 0.36, h = 0.78 } = {}) {
  const pts = profile([[0, 0.03], [r * 0.66, 0.03], [r * 0.7, 0], [r * 0.73, 0.02], [r * 0.86, h * 0.5], [r, h * 0.95], [r * 1.06, h * 0.97], [r * 1.06, h], [r * 0.985, h * 0.985], [r * 0.84, h * 0.5], [r * 0.7, 0.05], [0, 0.05]], 120);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(weld(lathe(pts, 96)), mat.pet("#eef6f6", 0.8, 0.12)));
  g.userData = { r, h };
  return g;
}

/** Kantong kresek remas. */
export function plasticBag({ r = 0.62, seed = 1, color = "#ffffff", squash = 0.62 } = {}) {
  const g = new THREE.IcosahedronGeometry(r, 48);
  const n = noise3(seed);
  deform(g, (v) => {
    const u = v.clone().normalize();
    const w = [n(u.x * 1.3 + 5, u.y * 1.3, u.z * 1.3) * 0.5, n(u.x * 1.3, u.y * 1.3 + 9, u.z * 1.3) * 0.5, n(u.x * 1.3, u.y * 1.3, u.z * 1.3 + 13) * 0.5];
    const x = u.x + w[0], y = u.y + w[1], z = u.z + w[2];
    const a = Math.pow(1 - Math.abs(n(x * 1.5, y * 1.5, z * 1.5)), 3);
    const b = Math.pow(1 - Math.abs(n(x * 3.2 + 4, y * 3.2, z * 3.2)), 4);
    const top = Math.max(0, u.y);
    const gather = 1 - 0.62 * Math.pow(top, 3);
    v.multiplyScalar(0.78 + 0.2 * a + 0.075 * b);
    v.x *= gather; v.z *= gather;
    v.y *= squash;
    v.y += Math.pow(top, 6) * r * 0.5;
  });
  const m = weld(g);
  const o = new THREE.Group();
  o.add(new THREE.Mesh(m, new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, transmission: 0.45, thickness: 0, ior: 1.45, side: THREE.DoubleSide })));
  o.userData = { r: r * 0.8 };
  return o;
}

/** Karung plastik anyam yang terisi. */
export function sack({ h = 2.6, r = 0.95, seed = 1, open = true, color = "#f3f2ec", stripe = "#0f8f63" } = {}) {
  const n = noise3(seed);
  const pr = open
    ? [[0, 0.02], [r * 0.7, 0.0], [r * 0.95, 0.12], [r * 1.05, h * 0.3], [r * 1.02, h * 0.6], [r * 0.92, h * 0.84], [r * 0.9, h * 0.95], [r * 0.96, h], [r * 0.94, h * 1.005], [r * 0.87, h * 0.95], [r * 0.86, h * 0.8], [r * 0.8, h * 0.7]]
    : [[0, 0.02], [r * 0.7, 0], [r * 0.95, 0.12], [r * 1.06, h * 0.3], [r, h * 0.62], [r * 0.7, h * 0.84], [r * 0.26, h * 0.92], [r * 0.16, h * 0.945], [r * 0.24, h * 0.98], [r * 0.4, h * 1.06], [r * 0.36, h * 1.07], [0.04, h * 0.98]];
  const pts = profile(pr, 170);
  const g = lathe(pts, 220);
  const ph = rng(seed)() * 6;
  deform(g, (v) => {
    const a = Math.atan2(v.x, v.z), t = v.y / h;
    const fold = 0.035 * Math.sin(a * 9 + ph + n(0, t * 3, 0) * 3) * (open ? 0.6 + 0.6 * t : sstep(0.4, 0.9, t) * 2.2) + 0.075 * n(v.x * 0.9, v.y * 1.1, v.z * 0.9) + 0.02 * n(v.x * 3, v.y * 3, v.z * 3);
    const k = 1 + fold;
    v.x *= k; v.z *= k * 0.92;
    v.y += 0.05 * n(v.x, 5, v.z) * t;
  });
  smoothNormals(g);
  const map = canvasTex(1024, 1024, (c, W, H) => {
    const w = weave(color).image;
    for (let x = 0; x < W; x += 256) for (let y = 0; y < H; y += 256) c.drawImage(w, x, y, 256, 256);
    c.globalAlpha = 0.85; c.fillStyle = stripe;
    for (const x of [0.12, 0.37, 0.62, 0.87]) { c.fillRect(W * x, 0, 14, H); c.fillRect(W * x + 24, 0, 6, H); }
    c.globalAlpha = 1;
  });
  map.repeat.set(2, 1);
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map, roughness: 0.62, side: THREE.DoubleSide }));
  const o = new THREE.Group();
  o.add(m);
  if (!open) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.18, 0.03, 12, 60).rotateX(Math.PI / 2), mat.matte("#0f8f63", 0.8));
    t.position.y = h * 0.945;
    o.add(t);
  }
  o.userData = { r, h };
  return o;
}

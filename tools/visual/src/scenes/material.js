import * as THREE from "three/webgpu";
import { studio } from "../lib/studio.js";
import { settle, hullPoints } from "../lib/physics.js";
import { rng, rbox } from "../lib/geo.js";
import * as I from "../lib/items.js";
import * as mat from "../lib/mats.js";

function biggest(o) {
  let best = null;
  o.traverse((m) => { if (m.isMesh && (!best || m.geometry.attributes.position.count > best.attributes.position.count)) best = m.geometry; });
  return best;
}

/** Jatuhkan sekumpulan benda menjadi gundukan alami, lalu pusatkan. */
async function heap(scene, objs, { seed = 1, radius = 1.6, steps = 700, release = 420, gap = 0.55, every = 26, friction = 0.75, spread = 0.6, fixed = [], lift = 0.8 } = {}) {
  const r = rng(seed);
  const items = objs.map((o, i) => ({ shape: "hull", points: hullPoints(biggest(o), 220), pos: [r.range(-1, 1) * radius * spread, lift + (every ? 2.4 + i * 0.05 : i * gap), r.range(-1, 1) * radius * spread], rot: [r.range(-1.7, 1.7), r() * 6.28, r.range(-1.7, 1.7)] }));
  const tf = await settle(items, { seed, radius, steps, release, every, friction, fixed });
  objs.forEach((o, i) => { o.position.copy(tf[i].pos); o.quaternion.copy(tf[i].quat); scene.add(o); });
  return tf;
}

export async function pet() {
  const s = studio({ pos: [0.6, 4.3, 10.2], look: [0, 0.78, 0], fov: 26 });
  const r = rng(21);
  const objs = [];
  const kinds = ["air", "air", "soda", "kecil", "air", "kecil", "air", "soda", "air", "kecil", "air", "air", "kecil", "air"];
  kinds.forEach((kind, i) => objs.push(I.bottle({ kind, seed: 30 + i, crush: r.range(0.1, 0.62), bend: r.range(0, 0.2), cap: r.pick(["#1b63c4", "#1b63c4", "#ffffff", "#17a567", "#2a9ad6"]), label: i % 3 === 0 ? { bg: r.pick(["#2c7be5", "#12936a", "#f4f7f8"]), band: i % 2 ? "#ffffff" : "#eaf3ff", accent: "#bfe0ff" } : null, seg: 80 })));
  await heap(s.scene, objs, { seed: 5, radius: 1.75 });
  return { ...s, w: 1200, h: 1000, fit: { fill: 0.86 }, bounces: 26 };
}

export async function warna() {
  const s = studio({ pos: [0.4, 4.3, 10.2], look: [0, 0.78, 0], fov: 26 });
  const r = rng(8);
  const T = [["#1f9d5b", 0.07], ["#1f9d5b", 0.09], ["#2467c9", 0.08], ["#8a4b1f", 0.07], ["#17a0a8", 0.09], ["#f08a24", 0.1], ["#2467c9", 0.1]];
  const objs = [];
  const kinds = ["soda", "air", "soda", "kecil", "air", "soda", "kecil", "air", "kecil", "air", "soda", "kecil", "air", "air"];
  kinds.forEach((kind, i) => { const [tint, density] = T[i % T.length]; objs.push(I.bottle({ kind, tint, density, seed: 60 + i, crush: r.range(0.1, 0.6), bend: r.range(0, 0.18), cap: r.pick(["#ffffff", "#17a567", "#d83a34", "#1b63c4", "#ffc531"]), label: i % 4 === 1 ? { bg: "#ffffff", band: "#1f9d5b", accent: "#ffd166" } : null, seg: 80 })); });
  await heap(s.scene, objs, { seed: 27, radius: 1.6, release: 120 });
  return { ...s, w: 1200, h: 1000, fit: { fill: 0.86 }, bounces: 26 };
}

export async function hdpe() {
  const s = studio({ pos: [0.9, 3.5, 10.4], look: [0.05, 0.98, 0], fov: 25 });
  const put = (o, x, z, ry, sc = 1, rot = null) => { o.position.set(x, 0, z); o.rotation.y = ry; if (rot) o.rotation.set(...rot); o.scale.setScalar(sc); s.scene.add(o); return o; };
  put(I.jerrycan({ color: "#2a6cc4", cap: "#e1402f" }), -0.55, -0.55, 0.42, 1.02);
  put(I.detergent({ color: "#f4b41f", cap: "#1b7f5a", label: { bg: "#ffffff", band: "#f08a24", accent: "#1b7f5a" } }), 1.05, -0.35, -0.32, 0.92);
  put(I.shampoo({ color: "#f2f4f2", cap: "#17a567", h: 1.6, r: 0.29, label: { bg: "#17a567", band: "#ffffff", accent: "#c9f2dd" } }), 0.28, 0.55, 0.4);
  put(I.shampoo({ color: "#e4573d", cap: "#ffffff", h: 1.15, r: 0.27 }), -0.42, 0.78, 0.3);
  put(I.jerrycan({ color: "#eef1ef", cap: "#2a6cc4", seed: 4 }), -1.75, 0.15, 0.85, 0.62);
  const tub = I.shampoo({ color: "#1b9e8f", cap: "#f4b41f", h: 1.3, r: 0.3 });
  tub.position.set(1.35, 0.225, 0.98); tub.rotation.set(0, 0.55, Math.PI / 2); s.scene.add(tub);
  // tutup botol berserakan
  const r = rng(12);
  const caps = Array.from({ length: 9 }, (_, i) => I.bottle({ kind: "kecil" }).children[1].clone());
  caps.forEach((c, i) => {
    c.geometry = c.geometry.clone().translate(0, -1.535, 0);
    c.material = mat.plastic(["#1b63c4", "#e1402f", "#ffffff", "#17a567", "#ffc531"][i % 5], 0.35);
    const a = r.range(-0.4, Math.PI + 0.4), d = r.range(1.0, 1.75);
    c.position.set(Math.cos(a) * d * 1.05, 0, 0.55 + Math.abs(Math.sin(a)) * d * 0.5);
    if (r() < 0.4) { c.rotation.x = Math.PI; c.position.y = 0.19; }
    s.scene.add(c);
  });
  return { ...s, w: 1200, h: 1000, fit: { fill: 0.86 }, bounces: 10 };
}

export async function kardus() {
  const s = studio({ pos: [-3.1, 4.6, 10.6], look: [0, 1.05, 0], fov: 25 });
  const r = rng(3);
  const g = new THREE.Group();
  let y = 0.03;
  for (let i = 0; i < 15; i++) {
    const w = r.range(2.75, 3.15), d = r.range(1.95, 2.3);
    const m = I.sheet({ w, d, seed: 40 + i, print: i % 4 === 1, bow: r.range(-0.02, 0.05), tone: Math.round(r.range(-14, 16)) });
    m.position.set(r.range(-0.06, 0.06), y, r.range(-0.06, 0.06));
    m.rotation.y = r.range(-0.045, 0.045);
    g.add(m);
    y += 0.068;
  }
  g.add(I.rope(3.12, 2.3, y - 0.01, { r: 0.02 }));
  s.scene.add(g);
  const b = I.openBox({ w: 1.7, h: 1.12, d: 1.35, seed: 9 });
  b.position.set(-0.12, y + 0.02, -0.12); b.rotation.y = 0.42; s.scene.add(b);
  const p1 = I.paperBall({ r: 0.36, seed: 2 }); p1.position.set(-0.05, y + 0.95, -0.05); s.scene.add(p1);
  const p2 = I.paperBall({ r: 0.3, seed: 6, color: "#e9e4d6" }); p2.position.set(-0.42, y + 0.88, 0.05); s.scene.add(p2);
  const n1 = I.newspaper({ seed: 4 }); n1.position.set(0.55, 0.25, 1.72); n1.rotation.y = 0.22; s.scene.add(n1);
  const p3 = I.paperBall({ r: 0.32, seed: 11 }); p3.position.set(-1.05, 0.26, 1.66); s.scene.add(p3);
  return { ...s, w: 1200, h: 1000, fit: { fill: 0.86 }, bounces: 8 };
}

export async function logam() {
  const s = studio({ pos: [0.5, 3.5, 7.6], look: [0, 0.55, 0], fov: 26 });
  const r = rng(17);
  const C = ["#d63a3a", "#1b63c4", "#17935c", "#f0a51e", "#e9ecee", "#101820", "#d63a3a", "#17a0a8"];
  const objs = [];
  for (let i = 0; i < 15; i++) objs.push(I.can({ color: C[i % C.length], band: i % C.length === 4 ? "#1b63c4" : "#ffffff", crush: r() < 0.62 ? r.range(0.45, 0.95) : 0, seed: 80 + i, plain: i % 7 === 6 }));
  objs.splice(4, 0, I.tin({ wrap: { bg: "#e1402f", band: "#fff3d6", accent: "#ffd166" }, seed: 3 }));
  objs.splice(9, 0, I.tin({ r: 0.46, h: 0.7 }));
  await heap(s.scene, objs, { seed: 23, radius: 1.25, every: 22, release: 240 });
  return { ...s, w: 1200, h: 1000, fit: { fill: 0.86 }, bounces: 12 };
}

export async function campuran() {
  const s = studio({ pos: [0.8, 4.2, 10.4], look: [0, 1.0, 0], fov: 26 });
  const sk = I.sack({ h: 2.35, r: 0.86, seed: 5, open: false });
  sk.position.set(-0.75, 0, -0.95);
  sk.rotation.y = 0.4;
  s.scene.add(sk);
  const mk = [
    I.sachet({ color: "#e2574c", accent: "#ffd166", seed: 3 }), I.cup({}), I.sachet({ color: "#2467c9", accent: "#ffffff", seed: 4, w: 0.8, h: 1.0 }),
    I.bottle({ kind: "kecil", crush: 0.6, seed: 9, cap: "#17a567" }), I.sachet({ color: "#17935c", accent: "#f7f3d0", seed: 8 }), I.cup({ r: 0.32 }),
    I.sachet({ foil: true, seed: 12, w: 0.8, h: 0.95 }), I.sachet({ color: "#f0a51e", accent: "#7b3f00", seed: 13, w: 0.75, h: 0.95 }),
    I.shampoo({ color: "#ffffff", cap: "#2467c9", h: 1.15, r: 0.25 }), I.cup({}), I.sachet({ color: "#e2574c", accent: "#fff3d6", seed: 21, w: 0.8, h: 1.0 }),
    I.sachet({ color: "#8a4bd0", accent: "#ffd166", seed: 31, w: 0.7, h: 0.9 }), I.bottle({ kind: "kecil", crush: 0.4, seed: 19, cap: "#e2574c", tint: "#2467c9", density: 0.12 }),
  ];
  await heap(s.scene, mk, { seed: 9, radius: 1.35, every: 24, fixed: [{ half: [0.86, 1.2, 0.86], pos: [-0.75, 1.2, -1.75] }] });
  mk.forEach((o) => { o.position.x += 0.35; o.position.z += 0.55; });
  return { ...s, w: 1200, h: 1000, fit: { fill: 0.86 }, bounces: 18 };
}

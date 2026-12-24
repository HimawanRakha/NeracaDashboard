import * as THREE from "three/webgpu";
import QRCode from "qrcode";
import { clamp, deform, rng, tube } from "../lib/geo.js";
import * as I from "../lib/items.js";
import * as mat from "../lib/mats.js";
import * as P from "../lib/props.js";
import { studio } from "../lib/studio.js";
import { settle, hullPoints } from "../lib/physics.js";
import { canvasTex } from "../lib/tex.js";
import { ribbon } from "./hero.js";

const F = (w = 700) => `${w} 10px "Segoe UI", Arial`;
const font = (g, size, w = 700) => { g.font = F(w).replace("10px", `${size}px`); };
const G = P.C.green, D = P.C.deep;

async function qrTex(text, { size = 720, code = "" } = {}) {
  const c = document.createElement("canvas");
  await QRCode.toCanvas(c, text, { width: size, margin: 1, color: { dark: "#0d2b29", light: "#ffffff" }, errorCorrectionLevel: "M" });
  return canvasTex(size, Math.round(size * 1.34), (g, w, h) => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
    g.fillStyle = G; g.fillRect(0, 0, w, h * 0.1);
    g.fillStyle = "#fff"; font(g, h * 0.055, 800); g.textBaseline = "middle"; g.fillText("CycleSale", w * 0.06, h * 0.054);
    g.drawImage(c, w * 0.06, h * 0.125, w * 0.88, w * 0.88);
    g.fillStyle = "#0d2b29"; font(g, h * 0.075, 800); g.textAlign = "center"; g.fillText(code, w / 2, h * 0.88);
    g.fillStyle = "#8ba39c"; g.fillRect(w * 0.2, h * 0.945, w * 0.6, 8);
  }, { aniso: 8 });
}

const clear = (r) => ({ tint: "#dff1f2", density: 0.55, crush: r.range(0.1, 0.5) });

/** Isi wadah dengan benda nyata lewat simulasi, hasil dalam satuan 10 cm lalu diskalakan. */
async function fillBox(objs, { w, d, floor = 0, seed = 1, every = 22, wall = 0, lie = false }) {
  const r = rng(seed);
  // Badan benda adalah bagian bervolume terbesar; tutup botol bisa punya titik lebih banyak daripada badannya.
  const vol = (g) => { g.computeBoundingBox(); const v = g.boundingBox.getSize(new THREE.Vector3()); return v.x * v.y * v.z; };
  const big = (o) => { let b = null, v = 0; o.traverse((m) => { if (m.isMesh && vol(m.geometry) > v) { b = m.geometry; v = vol(b); } }); return b; };
  const tf = await settle(objs.map((o, i) => ({ shape: "hull", points: hullPoints(big(o), 180), pos: [r.range(-0.34, 0.34) * w, 7.5 + (i % 4) * 0.35, r.range(-0.3, 0.3) * d], ...(lie ? { rot: [Math.PI / 2 + r.range(-0.25, 0.25), 0, r.range(-3.1, 3.1)] } : {}) })), { seed, box: [w / 2, d / 2, 0, 0, floor], every, steps: 500 });
  void wall;
  const g = new THREE.Group();
  objs.forEach((o, i) => { o.position.copy(tf[i].pos); o.quaternion.copy(tf[i].quat); g.add(o); });
  return g;
}

// 1. Setor di meja timbang
export async function timbang() {
  const s = studio({ pos: [2.1, 2.35, 5.4], look: [0, 0.62, 0], fov: 22 });
  const r = rng(5);
  s.scene.add(P.floorScale({ size: 0.95, text: "12,45", glow: 1.15 }));
  const sk = I.sack({ h: 5.4, r: 2.05, seed: 5 }); sk.scale.setScalar(0.1); sk.position.set(0, 0.106, 0.06);
  s.scene.add(sk);
  const objs = Array.from({ length: 13 }, (_, i) => I.bottle({ detail: 120, kind: ["air", "kecil", "air"][i % 3], ...clear(r), seed: 20 + i, cap: r.pick(["#1b63c4", "#17a567", "#ffffff"]), label: i % 3 === 0 ? { bg: "#2c7be5" } : null, seg: 64, ...(i % 5 === 3 ? { tint: "#1f9d5b", density: 0.09 } : {}) }));
  const top = await fillBox(objs, { w: 2.7, d: 2.7, floor: 4.35, seed: 8, every: 42 });
  top.scale.setScalar(0.1); top.position.set(0, 0.106, 0.06);
  s.scene.add(top);
  // struk
  const st = canvasTex(360, 640, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.fillStyle = "#0d2b29"; font(g, 34, 800); g.fillText("Struk setoran", 34, 66); g.fillStyle = "#9db0aa"; g.fillRect(34, 92, 150, 9); const rows = [["PET bening", "12,45 kg"], ["Kardus", "6,20 kg"], ["Kaleng", "1,85 kg"]]; rows.forEach(([a, b], i) => { g.fillStyle = "#33504b"; font(g, 27, 600); g.textAlign = "left"; g.fillText(a, 34, 176 + i * 62); g.textAlign = "right"; g.fillText(b, w - 34, 176 + i * 62); }); g.textAlign = "left"; g.fillStyle = "#d5dfdb"; g.fillRect(34, 346, w - 68, 4); g.fillStyle = G; font(g, 44, 800); g.fillText("Tersimpan", 34, 424); g.fillStyle = "#c4d3cd"; for (let i = 0; i < 40; i++) g.fillRect(34 + i * 7.3, 480, 2 + r() * 4, 90); });
  const paper = new THREE.PlaneGeometry(0.36, 0.64, 10, 40);
  deform(paper, (v) => { const t = clamp(0.5 - v.y / 0.64); v.z = 0.05 * Math.sin(t * 2.4) + 0.035 * t * t; });
  paper.computeVertexNormals();
  const pm = new THREE.Mesh(paper, new THREE.MeshPhysicalMaterial({ map: st, roughness: 0.75, side: THREE.DoubleSide }));
  pm.position.set(0.86, 0.33, 0.36); pm.rotation.set(-0.12, -0.12, 0.02);
  const holder = P.box(0.42, 0.07, 0.2, mat.plastic("#f3f5f4", 0.4), 0.025); holder.position.set(0.86, 0.035, 0.36); holder.rotation.y = -0.12;
  s.scene.add(pm, holder);
  return { ...s, w: 1200, h: 1200, fit: { fill: 0.8 }, bounces: 20 };
}

// 2. Stok per jenis
export async function stok() {
  const s = studio({ pos: [3.4, 3.7, 6.6], look: [0, 0.3, 0], fov: 22 });
  const r = rng(12);
  const tag = (t, c) => canvasTex(512, 220, (g, w, h) => { g.fillStyle = "#fff"; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 44); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(80, h / 2, 34, 0, 7); g.fill(); g.fillStyle = "#0d2b29"; font(g, 74, 800); g.textBaseline = "middle"; g.fillText(t, 138, h / 2 + 4); });
  const kinds = [
    ["Bening", G, () => Array.from({ length: 62 }, (_, i) => I.bottle({ detail: 84, kind: i % 2 ? "kecil" : "air", ...clear(r), seed: 40 + i, seg: 44, cap: r.pick(["#1b63c4", "#ffffff", "#17a567"]) }))],
    ["Warna", "#2a6cc4", () => Array.from({ length: 60 }, (_, i) => I.bottle({ detail: 84, kind: i % 2 ? "kecil" : "air", tint: r.pick(["#1f9d5b", "#2467c9", "#8a4b1f", "#17a0a8"]), density: 0.09, crush: r.range(0.1, 0.5), seed: 60 + i, seg: 44, cap: r.pick(["#ffffff", "#d83a34", "#ffc531"]) }))],
    ["Kaleng", "#e1402f", () => Array.from({ length: 96 }, (_, i) => I.can({ color: r.pick(["#d63a3a", "#1b63c4", "#17935c", "#f0a51e", "#e9ecee"]), crush: r() < 0.6 ? r.range(0.4, 0.9) : 0, seed: 80 + i }))],
    ["HDPE", "#f2b21b", () => Array.from({ length: 54 }, (_, i) => I.shampoo({ color: ["#e4573d", "#f2f4f2", "#1b9e8f", "#2a6cc4", "#f4b41f", "#ffffff"][i % 6], cap: ["#ffffff", "#17a567", "#f4b41f", "#ffffff", "#1b7f5a", "#2a6cc4"][i % 6], h: r.range(1.2, 1.8), r: r.range(0.26, 0.33) }))],
  ];
  const cols = ["#0a9f5c", "#2a6cc4", "#e1402f", "#f2b21b"];
  for (let i = 0; i < 4; i++) {
    const [t, c, mk] = kinds[i];
    const cr = P.crate({ w: 0.98, h: 0.5, d: 0.74, color: cols[i] });
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.223), new THREE.MeshPhysicalMaterial({ map: tag(t, c), transparent: true, roughness: 0.5 }));
    lb.position.set(0, 0.24, 0.396); cr.add(lb);
    const f = await fillBox(mk(), { w: 8.7, d: 6.3, floor: [2.6, 2.6, 3.6, 3.4][i], seed: 3 + i, every: 26, lie: true });
    f.scale.setScalar(0.1); cr.add(f);
    P.at(cr, (i % 2 ? 0.58 : -0.58), i < 2 ? 0 : 0, i < 2 ? -0.5 : 0.5, 0);
    s.scene.add(cr);
  }
  return { ...s, w: 1200, h: 1200, fit: { fill: 0.86 }, bounces: 20 };
}

const roundTile = (w, d, h, r, m) => { const b = P.box(w, h, d, m, r); b.position.y = -h / 2; return b; };

// 3. Rekomendasi pemasok dan rute
export async function rute() {
  const s = studio({ pos: [7.5, 10.5, 13], look: [0, 0, 0], fov: 22 });
  const g = new THREE.Group();
  const top = P.box(9, 0.22, 9, mat.matte("#eef1ea", 0.92), 0.1); top.position.y = -0.11; g.add(top);
  g.add(Object.assign(P.box(9, 0.36, 9, mat.matte("#d9c3a3", 0.9), 0.12), {}));
  g.children[1].position.y = -0.4;
  // blok hijau dan jalan
  const park = (x, z, w, d) => { const b = P.box(w, 0.06, d, mat.matte("#b8d78c", 0.95), 0.03); b.position.set(x, 0.03, z); g.add(b); };
  [[-3.2, -3.2, 2.0, 2.0], [3.2, 3.25, 2.1, 2.0], [-3.2, 3.2, 2.0, 2.1], [0, -3.3, 2.4, 1.9], [3.25, -0.2, 2.0, 2.6], [-3.2, 0, 2.0, 2.4], [0.05, 0, 2.4, 2.5], [3.25, -3.3, 2.0, 1.9], [0, 3.3, 2.4, 1.9]].forEach((a) => park(...a));
  const line = (pts, w) => { const m = new THREE.Mesh(ribbon(pts, w, 0.012, 60), mat.matte("#ffffff", 0.9)); m.material.side = THREE.DoubleSide; g.add(m); };
  for (const x of [-1.7, 1.75]) line([[x, -4.4], [x, 0], [x, 4.4]], 0.5);
  for (const z of [-1.8, 1.8]) line([[-4.4, z], [0, z], [4.4, z]], 0.5);
  // sungai
  const riv = new THREE.Mesh(ribbon([[-4.45, 4.15], [-3.9, 4.3], [-3.4, 4.45]], 0.3, 0.07, 30), new THREE.MeshPhysicalMaterial({ color: "#7cc4e8", roughness: 0.1 }));
  void riv;
  const HS = [[-3.6, -3.5, 1], [-2.75, -2.75, 2], [0.5, -3.5, 3], [3.5, 3.6, 4], [2.75, 2.8, 5], [-3.55, 0.5, 6], [0.55, 3.5, 7], [-0.55, 0.5, 8]];
  HS.forEach(([x, z, k]) => { const h = P.house({ w: 0.8, d: 0.66, h: 0.5, roof: ["#c9694a", "#d98a5a", "#b9573d"][k % 3], seed: k }); h.scale.y = 0.9; g.add(P.at(h, x, 0.06, z, (k % 4) * (Math.PI / 2))); });
  g.add(P.at(P.tower({ w: 0.8, d: 0.7, h: 1.7, floors: 6 }), 3.6, 0.06, -3.6), P.at(P.tower({ w: 0.7, d: 0.7, h: 1.2, floors: 4, green: true }), 2.8, 0.06, -3.0), P.at(P.tower({ w: 0.7, d: 0.6, h: 1.0, floors: 3 }), 0.5, 0.06, -0.55));
  [[-3.6, -2.7, 1], [-2.7, -3.6, 2], [-0.6, -3.3, 3], [-3.6, 3.6, 4], [-2.6, 3.9, 5], [2.7, 3.7, 6], [3.7, 0.5, 7], [-0.6, -0.5, 8], [-2.75, -0.6, 9], [-0.7, 3.6, 10], [3.75, -0.9, 12]].forEach(([x, z, k]) => { const t = P.tree({ h: 1.05, spread: 0.36, seed: k, leaves: 3000, dense: 1, size: 0.4, tones: ["#7dab54", "#97c26a", "#6b9f4b"] }); g.add(P.at(t, x, 0.06, z)); });
  // pabrik tujuan
  const fac = new THREE.Group();
  const w = mat.matte("#f6f7f4", 0.9);
  const b0 = P.box(1.5, 0.75, 1.1, w, 0.03); b0.position.y = 0.375; fac.add(b0);
  for (let i = 0; i < 3; i++) { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 0.34); sh.lineTo(0.5, 0); sh.closePath(); const e = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: false }), mat.paint("#12605a", 0.4)); e.position.set(-0.75 + i * 0.5, 0.75, -0.55); fac.add(e); }
  const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.3, 40), mat.matte("#e8ebe7", 0.7)); ch.position.set(0.55, 0.9, -0.3); fac.add(ch);
  const dr = P.box(0.42, 0.42, 0.03, mat.paint(G, 0.4), 0.01); dr.position.set(-0.3, 0.21, 0.56); fac.add(dr);
  g.add(P.at(fac, 3.2, 0.06, -0.1, 0));
  // rute hijau
  const path = [[-1.7, -3.7], [-1.7, -1.8], [-1.7, 0.2], [-1.7, 1.8], [0, 1.8], [1.75, 1.8], [1.75, 0.6], [1.75, 0.1]];
  const pts = []; for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 6; k++) pts.push([path[i][0] + ((path[i + 1][0] - path[i][0]) * k) / 6, 0.05, path[i][1] + ((path[i + 1][1] - path[i][1]) * k) / 6]);
  pts.push([1.75, 0.05, 0.1]);
  g.add(new THREE.Mesh(tube(pts, 0.075, 260, 12), mat.plastic(G, 0.3)));
  [[-1.7, -3.7, G], [-1.7, -0.2, G], [0.1, 1.8, G]].forEach(([x, z, c]) => g.add(P.at(P.pin({ color: c, h: 0.95, r: 0.27 }), x, 0.05, z, 0.5)));
  g.add(P.at(P.pin({ color: "#0f4d4c", h: 1.15, r: 0.32 }), 1.75, 0.05, 0.1, 0.5));
  const tr = P.truck({ closed: true }); tr.scale.setScalar(0.22); tr.position.set(1.05, 0.1, 1.8); g.add(tr);
  s.scene.add(g);
  g.position.y = 0.58;
  return { ...s, w: 1200, h: 1200, fit: { fill: 0.88 }, bounces: 8 };
}

// 4. Kirim dan terima dengan resi QR
export async function resi() {
  const s = studio({ pos: [2.3, 1.9, 5.2], look: [0, 0.6, 0], fov: 22 });
  const g = new THREE.Group();
  g.add(P.at(P.pallet({ w: 1.3, d: 1.05 }), 0, 0, 0));
  g.add(P.at(P.balePet({ seed: 31, w: 1.2, h: 1.0, d: 0.95 }), 0, 0.14, 0, 0));
  const q = new THREE.Group();
  const card = P.box(0.5, 0.67, 0.012, mat.plastic("#ffffff", 0.45), 0.005);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.643), mat.tex(await qrTex("CS-CONTOH", { code: "CS-CONTOH" }), 0.45)); face.position.z = 0.0075;
  q.add(card, face); q.position.set(-0.12, 0.66, 0.535); q.rotation.set(-0.03, 0.03, -0.03);
  g.add(q);
  const scr = P.screenTex((c, w, h) => {
    c.fillStyle = "#f4faf6"; c.fillRect(0, 0, w, h);
    c.fillStyle = G; c.beginPath(); c.arc(w / 2, h * 0.3, w * 0.2, 0, 7); c.fill();
    c.strokeStyle = "#fff"; c.lineWidth = w * 0.045; c.lineCap = "round"; c.lineJoin = "round"; c.beginPath(); c.moveTo(w * 0.41, h * 0.305); c.lineTo(w * 0.475, h * 0.335); c.lineTo(w * 0.595, h * 0.265); c.stroke();
    c.fillStyle = "#0d2b29"; c.textAlign = "center"; font(c, w * 0.15, 800); c.fillText("312 kg", w / 2, h * 0.52);
    c.fillStyle = "#6b827c"; font(c, w * 0.075, 600); c.fillText("Berat cocok", w / 2, h * 0.585);
    c.fillStyle = "#fff"; c.beginPath(); c.roundRect(w * 0.1, h * 0.66, w * 0.8, h * 0.09, 26); c.fill(); c.beginPath(); c.roundRect(w * 0.1, h * 0.77, w * 0.8, h * 0.09, 26); c.fill();
    c.fillStyle = "#cfe3d8"; c.fillRect(w * 0.17, h * 0.697, w * 0.35, 16); c.fillRect(w * 0.17, h * 0.807, w * 0.45, 16); c.fillStyle = G; c.beginPath(); c.arc(w * 0.8, h * 0.705, 16, 0, 7); c.fill(); c.beginPath(); c.arc(w * 0.8, h * 0.815, 16, 0, 7); c.fill();
  }, 560, 1160);
  const ph = P.phone({ w: 0.5, h: 1.03, tex: scr, glow: 1.75 });
  ph.position.set(0.72, 0.6, 0.98); ph.rotation.set(-0.1, -0.12, -0.08);
  g.add(ph);
  s.scene.add(g);
  return { ...s, w: 1200, h: 1200, fit: { fill: 0.8 }, bounces: 10 };
}

// Pembeli: truk bermuatan
export async function truk() {
  const s = studio({ pos: [9, 5.4, 16], look: [0, 1.1, 0], fov: 20 });
  const load = new THREE.Group();
  load.add(P.at(P.balePet({ seed: 41 }), 0.95, 0, -0.42), P.at(P.balePet({ seed: 42 }), 0.95, 0, 0.45), P.at(P.baleCard({ seed: 43 }), -0.28, 0, -0.42, 0.02), P.at(P.baleCard({ seed: 45 }), -0.28, 0, 0.44, -0.02), P.at(P.balePet({ seed: 44, tints: ["#bfe3cd", "#cfe6ea", "#e8f3f3"] }), 0.9, 0.96, 0.02, 0.03), P.at(P.baleCan({ seed: 46, d: 1.5, h: 0.8 }), -1.2, 0, 0.0, 0));
  s.scene.add(P.truck({ load }));
  return { ...s, w: 1500, h: 1000, fit: { fill: 0.82 }, bounces: 8 };
}

// Pemerintah: kota kecil dengan batang data
export async function kota() {
  const s = studio({ pos: [7.8, 8.2, 13], look: [0, 0.9, 0], fov: 22 });
  const g = new THREE.Group();
  const top = P.box(8.6, 0.24, 8.6, mat.matte("#eef1ea", 0.92), 0.1); top.position.y = -0.12;
  const base = P.box(8.6, 0.34, 8.6, mat.matte("#d9c3a3", 0.9), 0.12); base.position.y = -0.4;
  g.add(top, base);
  const lawn = P.box(7.7, 0.06, 7.7, mat.matte("#b8d78c", 0.95), 0.03); lawn.position.y = 0.03; g.add(lawn);
  const rd = (pts, w) => { const m = new THREE.Mesh(ribbon(pts, w, 0.068, 60), mat.matte("#ffffff", 0.9)); m.material.side = THREE.DoubleSide; g.add(m); };
  rd([[-3.85, 1.35], [0, 1.35], [3.85, 1.35]], 0.62); rd([[1.4, -3.85], [1.4, -1], [1.4, 1.35]], 0.55); rd([[-1.7, 1.35], [-1.7, 2.6], [-1.7, 3.85]], 0.55);
  // balai kota
  const hall = new THREE.Group();
  const wh = mat.matte("#fbfbf8", 0.85), rf = mat.paint("#12605a", 0.45);
  const put = (w, h, d, m, x, y, z, r = 0.02) => { const b = P.box(w, h, d, m, r); b.position.set(x, y, z); hall.add(b); };
  put(3.7, 0.12, 1.75, mat.matte("#dcdfd8"), 0, 0.06, 0.1); put(3.5, 1.05, 1.25, wh, 0, 0.64, 0); put(1.15, 1.5, 1.35, wh, 0, 0.87, 0.06);
  for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 1.05, 24), wh); c.position.set(-0.42 + i * 0.28, 0.64, 0.86); hall.add(c); }
  put(1.2, 0.12, 0.34, wh, 0, 1.2, 0.8);
  const ped = new THREE.Shape(); ped.moveTo(-0.66, 0); ped.lineTo(0, 0.34); ped.lineTo(0.66, 0); ped.closePath();
  const pm = new THREE.Mesh(new THREE.ExtrudeGeometry(ped, { depth: 0.36, bevelEnabled: false }), rf); pm.position.set(0, 1.26, 0.62); hall.add(pm);
  put(3.66, 0.1, 1.4, rf, 0, 1.2, -0.02); put(1.28, 0.1, 1.3, rf, 0, 1.66, -0.06); put(0.62, 0.6, 0.62, wh, 0, 1.98, -0.1);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.5, 4).rotateY(Math.PI / 4), rf); cone.position.set(0, 2.52, -0.1); hall.add(cone);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 10), mat.metal("#cfd5d7")); pole.position.set(0, 3.0, -0.1); hall.add(pole);
  const glass = new THREE.MeshPhysicalMaterial({ color: "#3f6b74", roughness: 0.08, clearcoat: 1 });
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) for (const y of [0.42, 0.88]) put(0.22, 0.28, 0.02, glass, sx * (0.78 + i * 0.36), y, 0.632, 0.006);
  g.add(P.at(hall, -1.45, 0.06, -1.5));
  // batang data hijau naik
  const tones = ["#bfe6cf", "#7fd0a5", "#36b578", "#0a9f5c", "#0f6b52"];
  [0.55, 0.85, 1.2, 1.65, 2.25].forEach((h, i) => { const b = P.box(0.52, h, 0.52, mat.plastic(tones[i], 0.28, { coat: 0.5 }), 0.05); b.position.set(-0.55 + i * 0.78, 0.06 + h / 2, 2.62); g.add(b); });
  g.add(P.at(P.tower({ w: 1.0, d: 0.9, h: 3.0, floors: 9 }), 2.75, 0.06, -2.75), P.at(P.tower({ w: 0.9, d: 0.8, h: 2.1, floors: 6, green: true }), 3.05, 0.06, -1.35), P.at(P.tower({ w: 0.8, d: 0.8, h: 1.4, floors: 4 }), 2.35, 0.06, -0.15));
  [[-3.4, -3.3, 1], [-2.2, -3.5, 2], [0.5, -3.4, 3], [-3.5, 0.55, 4], [0.55, 0.5, 5], [-3.4, 2.3, 6], [-2.7, 3.4, 7], [3.4, 0.4, 8], [-3.6, -1.5, 9], [3.5, 3.45, 12]].forEach(([x, z, k]) => g.add(P.at(P.tree({ h: 1.25, spread: 0.42, seed: k, leaves: 3400, dense: 1, size: 0.42, tones: ["#7dab54", "#97c26a", "#6b9f4b"] }), x, 0.06, z)));
  g.add(P.at(P.tabebuya({ h: 1.2, spread: 0.42, seed: 14, leaves: 3400, dense: 1, size: 0.44 }), -2.7, 0.06, 0.5), P.at(P.tabebuya({ h: 1.2, spread: 0.4, seed: 15, leaves: 3400, dense: 1, size: 0.44 }), 0.4, 0.06, -2.4));
  const tr = P.truck({ closed: true }); tr.scale.setScalar(0.19); tr.position.set(-0.2, 0.08, 1.35); g.add(tr);
  g.position.y = 0.57;
  s.scene.add(g);
  return { ...s, w: 1300, h: 1200, fit: { fill: 0.88 }, bounces: 8 };
}

// Cek mutu: nampan sampel dan HP
export async function baki() {
  const s = studio({ pos: [2.6, 9.6, 9.2], look: [0, 0, 0], fov: 24 });
  const r = rng(3);
  const tray = new THREE.Group();
  const m = mat.plastic("#f5f7f6", 0.4);
  const put = (w, h, d, x, y, z, rr = 0.06) => { const b = P.box(w, h, d, m, rr); b.position.set(x, y, z); tray.add(b); };
  put(9.2, 0.14, 5.6, 0, 0.07, 0); put(9.2, 0.62, 0.2, 0, 0.31, 2.75); put(9.2, 0.62, 0.2, 0, 0.31, -2.75); put(0.2, 0.62, 5.6, 4.55, 0.31, 0); put(0.2, 0.62, 5.6, -4.55, 0.31, 0);
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 5.3).rotateX(-Math.PI / 2), mat.tex(canvasTex(1000, 680, (g, w, h) => { g.fillStyle = "#e9f3ee"; g.fillRect(0, 0, w, h); g.strokeStyle = "rgba(10,120,80,0.22)"; g.lineWidth = 2; for (let x = 0; x <= w; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }), 0.7));
  grid.position.y = 0.146; tray.add(grid);
  s.scene.add(tray);
  const lay = (o, x, z, a) => { const R = o.userData.r ?? 0.33; const w = new THREE.Group(); o.rotation.z = Math.PI / 2; o.position.set((o.userData.h ?? 2) / 2, 0, 0); const q = new THREE.Group(); q.add(o); q.rotation.y = a; q.position.set(x, 0.15 + R * 0.95, z); w.add(q); s.scene.add(w); };
  const B = [["air", null, 0.15], ["kecil", null, 0.3], ["air", ["#1f9d5b", 0.08], 0.25], ["air", null, 0.4], ["kecil", ["#2467c9", 0.09], 0.2], ["air", null, 0.2], ["kecil", null, 0.15], ["air", null, 0.35], ["kecil", null, 0.3]];
  B.forEach(([k, t, c], i) => { const col = i % 3, row = Math.floor(i / 3); lay(I.bottle({ kind: k, crush: c, seed: 90 + i, ...(t ? { tint: t[0], density: t[1] } : {}), cap: ["#1b63c4", "#17a567", "#ffffff"][i % 3], label: i % 2 === 0 ? { bg: ["#2c7be5", "#12936a", "#e1402f"][row], band: "#fff", accent: "#ffe9a8" } : null, seg: 72 }), -2.85 + col * 2.85 + r.range(-0.1, 0.1), -1.65 + row * 1.65, r.range(-0.22, 0.22)); });
  const scr = P.screenTex((c, w, h) => {
    c.fillStyle = "#f4faf6"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#dfeee6"; c.beginPath(); c.roundRect(w * 0.08, h * 0.07, w * 0.84, h * 0.4, 30); c.fill();
    c.strokeStyle = G; c.lineWidth = 9; for (const [x, y] of [[0.16, 0.12], [0.44, 0.12], [0.16, 0.28], [0.44, 0.28]]) { c.beginPath(); c.roundRect(w * x, h * y, w * 0.24, h * 0.12, 14); c.stroke(); }
    c.fillStyle = "#0d2b29"; font(c, w * 0.2, 800); c.fillText("85%", w * 0.09, h * 0.62); c.fillStyle = "#6b827c"; font(c, w * 0.085, 600); c.fillText("bersih", w * 0.56, h * 0.615);
    [[0.85, G], [0.1, "#2a6cc4"], [0.28, "#f2b21b"]].forEach(([k, col], i) => { c.fillStyle = "#dfe9e4"; c.beginPath(); c.roundRect(w * 0.09, h * (0.69 + i * 0.075), w * 0.82, h * 0.03, 12); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(w * 0.09, h * (0.69 + i * 0.075), w * 0.82 * k, h * 0.03, 12); c.fill(); });
  }, 560, 1160);
  const ph = P.phone({ w: 0.72, h: 1.5, tex: scr, glow: 1.75 }); ph.scale.setScalar(3.1);
  ph.position.set(4.7, 2.35, 2.5); ph.rotation.set(-0.62, 0.12, 0.05);
  s.scene.add(ph);
  return { ...s, w: 1300, h: 1100, fit: { fill: 0.9 }, bounces: 20 };
}

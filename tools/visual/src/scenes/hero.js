import * as THREE from "three/webgpu";
import { makeEnv } from "../lib/env.js";
import { clamp, deform, lerp, noise3, rng, sstep } from "../lib/geo.js";
import * as I from "../lib/items.js";
import * as mat from "../lib/mats.js";
import * as P from "../lib/props.js";
import { canvasTex } from "../lib/tex.js";

export function daylight({ az = 118, el = 42, power = 540, sky = 1 } = {}) {
  return makeEnv({
    zenith: [0.62 * sky, 0.8 * sky, 1.08 * sky], horizon: [1.0 * sky, 1.02 * sky, 1.02 * sky], ground: [0.62, 0.64, 0.58],
    sun: { az, el, size: 2.4, soft: 1.6, power, color: [1, 0.93, 0.8] },
  });
}

/** Pita jalan: titik tengah [x, z], lebar, uv u sepanjang jalan. */
export function ribbon(points, width, y = 0.03, seg = 160) {
  const c = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const p = [], uv = [], ix = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, o = c.getPointAt(t), d = c.getTangentAt(t);
    const w = typeof width === "function" ? width(t) : width;
    for (let j = 0; j <= 8; j++) { const s = (j / 8 - 0.5) * w; p.push(o.x - d.z * s, y + 0.012 * (1 - Math.pow(Math.abs(j / 4 - 1), 4)), o.z + d.x * s); uv.push(t, j / 8); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < 8; j++) { const a = i * 9 + j, b = a + 9; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  const pts = c.getSpacedPoints(120);
  g.userData.dist = (x, z) => { let m = 1e9; for (const q of pts) m = Math.min(m, Math.hypot(q.x - x, q.z - z)); return m; };
  return g;
}

export function terrain({ w, d, alpha, ground, seed = 3, px = 44, base = [[134, 166, 88], [158, 188, 108], [118, 150, 76]] }) {
  const W = Math.round(w * px), H = Math.round(d * px);
  const n = noise3(seed);
  const map = canvasTex(W, H, (g) => {
    const im = g.createImageData(W, H), r = rng(seed);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const wx = (x / W - 0.5) * w, wz = (y / H - 0.5) * d;
      const k = clamp(0.5 + 0.6 * n(wx * 0.35, 1, wz * 0.35) + 0.35 * n(wx * 2.2, 4, wz * 2.2) + (r() - 0.5) * 0.35);
      const a = k < 0.5 ? base[2] : base[0], b = k < 0.5 ? base[0] : base[1], t = k < 0.5 ? k * 2 : k * 2 - 1;
      const j = (y * W + x) * 4;
      for (let i = 0; i < 3; i++) im.data[j + i] = lerp(a[i], b[i], t);
      im.data[j + 3] = 255 * clamp(alpha(wx, wz));
    }
    g.putImageData(im, 0, 0);
  });
  map.flipY = false;
  const geo = new THREE.PlaneGeometry(w, d, 180, 120).rotateX(-Math.PI / 2);
  deform(geo, (v) => { v.y = ground(v.x, v.z); });
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map, transparent: true, roughness: 0.95 }));
}

const concrete = (seed = 1, tile = 0, tone = 214) => canvasTex(1024, 1024, (g, w, h) => {
  const r = rng(seed);
  g.fillStyle = `rgb(${tone},${tone},${tone - 7})`; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${r() * 0.05})`; g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4); }
  for (let i = 0; i < 16; i++) { const x = r() * w, y = r() * h, s = 60 + r() * 200; const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(110,108,96,${r() * 0.12})`); q.addColorStop(1, "rgba(110,108,96,0)"); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
  if (tile) { g.strokeStyle = "rgba(120,120,110,0.55)"; g.lineWidth = 3; for (let i = 0; i <= tile; i++) { g.beginPath(); g.moveTo((i * w) / tile, 0); g.lineTo((i * w) / tile, h); g.stroke(); g.beginPath(); g.moveTo(0, (i * h) / tile); g.lineTo(w, (i * h) / tile); g.stroke(); } }
});

export function slab(w, d, r = 0.6, { y = 0.05, tex = null } = {}) {
  const s = new THREE.Shape();
  const x0 = -w / 2, z0 = -d / 2;
  s.moveTo(x0 + r, z0); s.lineTo(x0 + w - r, z0); s.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + r); s.lineTo(x0 + w, z0 + d - r); s.quadraticCurveTo(x0 + w, z0 + d, x0 + w - r, z0 + d);
  s.lineTo(x0 + r, z0 + d); s.quadraticCurveTo(x0, z0 + d, x0, z0 + d - r); s.lineTo(x0, z0 + r); s.quadraticCurveTo(x0, z0, x0 + r, z0);
  const g = new THREE.ExtrudeGeometry(s, { depth: y, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 18 });
  g.rotateX(-Math.PI / 2);
  const t = tex ?? concrete(4, 0);
  t.repeat.set(0.22, 0.22);
  return new THREE.Mesh(g, mat.tex(t, 0.92));
}

const asphalt = () => {
  const t = canvasTex(2048, 256, (g, w, h) => {
    const r = rng(9);
    g.fillStyle = "rgb(164,168,166)"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16000; i++) { const v = r() < 0.5 ? 70 : 235; g.fillStyle = `rgba(${v},${v},${v},${r() * 0.12})`; g.fillRect(r() * w, r() * h, 2, 2); }
    g.fillStyle = "rgba(255,255,255,0.95)"; g.fillRect(0, 14, w, 7); g.fillRect(0, h - 21, w, 7);
    for (let x = 30; x < w; x += 150) g.fillRect(x, h / 2 - 4, 82, 8);
    g.globalCompositeOperation = "destination-in";
    const q = g.createLinearGradient(0, 0, w, 0);
    q.addColorStop(0, "rgba(0,0,0,1)"); q.addColorStop(0.36, "rgba(0,0,0,1)"); q.addColorStop(0.74, "rgba(0,0,0,0)"); q.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

/** Gerobak dorong. */
function gerobak() {
  const g = new THREE.Group();
  const y = mat.paint("#f2b21b", 0.4), dk = mat.metal("#59646a", 0.5);
  const put = (w, h, d, m, x, yy, z, r = 0.015) => { const b = P.box(w, h, d, m, r); b.position.set(x, yy, z); g.add(b); return b; };
  put(1.25, 0.05, 0.75, y, 0, 0.45, 0);
  for (const z of [-0.36, 0.36]) put(1.25, 0.5, 0.04, y, 0, 0.7, z);
  for (const x of [-0.61, 0.61]) put(0.04, 0.5, 0.75, y, x, 0.7, 0);
  for (const z of [-0.45, 0.45]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 14, 60), mat.matte("#202426", 0.85));
    w.position.set(0.12, 0.33, z); g.add(w);
    for (let i = 0; i < 8; i++) { const s = put(0.56, 0.012, 0.012, dk, 0.12, 0.33, z, 0.004); s.rotation.z = (i / 8) * Math.PI; }
    const hd = put(0.85, 0.04, 0.04, dk, -0.95, 0.74, z * 0.72); hd.rotation.z = -0.22;
  }
  put(0.04, 0.34, 0.04, dk, -0.5, 0.2, 0.3);
  return g;
}

const bottleBits = () => I.bottle({ kind: "kecil", crush: 0.55, seed: 7, seg: 24 }).children[0].geometry.translate(0, -0.85, 0);
const petMat = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.12, transmission: 0.55, thickness: 0, ior: 1.45, side: THREE.DoubleSide });

export async function hero() {
  const scene = new THREE.Scene();
  scene.environment = daylight({});
  const mark = await P.loadImage("/brand/cyclesale-mark.png");
  const camera = new THREE.PerspectiveCamera(19.5, 2, 0.1, 400);
  camera.position.set(6.3, 11.0, 31.6);
  camera.lookAt(0.45, 0.95, 0);

  const n = noise3(12);
  const E = (x, z) => Math.pow(Math.abs((x - 0.4) / 12.1), 2.2) + Math.pow(Math.abs((z + 0.2) / 7.3), 2.2) + 0.16 * n(x * 0.35, 2, z * 0.35);
  const ground = (x, z) => { const k = sstep(5.5, 11, Math.hypot(x * 0.8, z * 1.35)); return k * (0.35 + 0.5 * n(x * 0.16, 0, z * 0.16)) - 0.02; };
  const road = ribbon([[3.4, 3.35], [6.4, 3.45], [9.2, 4.1], [13.8, 6.0]], 2.7, 0.028);
  const inPlaza = (x, z) => Math.abs(x - 0.1) < 5.75 && z > -4.3 && z < 4.55;
  scene.add(terrain({ w: 30, d: 18, ground, alpha: (x, z) => 1 - sstep(0.5, 0.98, E(x, z)) }));
  scene.add(new THREE.Mesh(road, new THREE.MeshPhysicalMaterial({ map: asphalt(), transparent: true, roughness: 0.93, side: THREE.DoubleSide })));
  const plaza = slab(11.3, 5.2, 0.7, { tex: concrete(4, 6) });
  plaza.position.set(0.1, 0, 1.85);
  scene.add(plaza);
  scene.add(P.grass({ w: 29, d: 17, step: 0.17, ground, where: (x, z) => (inPlaza(x, z) || road.userData.dist(x, z) < 1.42 ? 0 : 1 - sstep(0.52, 1.02, E(x, z))) }));

  // gedung dan isinya
  const inside = new THREE.Group();
  const fills = [
    () => P.mound({ w: 0.54, d: 0.36, h: 0.12, geo: bottleBits(), scale: 0.06, colors: ["#e6f2f2", "#d4e9ec"], count: 40, make: petMat }),
    () => P.mound({ w: 0.54, d: 0.36, h: 0.12, geo: I.can({ crush: 0.7, seed: 3 }).children[0].geometry.translate(0, -0.3, 0), scale: 0.07, colors: ["#d63a3a", "#dfe3e6", "#1b63c4"], count: 40, make: (c) => mat.metal(c, 0.35) }),
  ];
  inside.add(P.at(P.shelf({ w: 3.0, levels: 3, fills }), -0.9, 0, -1.75));
  inside.add(P.at(P.balePet({ seed: 21 }), 2.0, 0, -1.55, 0.04), P.at(P.balePet({ seed: 22 }), 3.2, 0, -1.6, -0.05), P.at(P.balePet({ seed: 23 }), 2.6, 0.97, -1.6, 0.03));
  inside.add(P.at(P.baleCard({ seed: 24 }), 3.3, 0, -0.35, 0.08));
  const dep = P.depot({ mark, inside });
  dep.position.set(0.3, 0.02, -2.1);
  scene.add(dep);

  // meja setoran dan timbangan
  const logo = canvasTex(620, 400, (g, w, h) => { const s = 0.8; const iw = w * s, ih = (mark.height / mark.width) * iw; g.drawImage(mark, (w - iw) / 2, (h - ih) / 2, iw, ih); });
  scene.add(P.at(P.counter({ logo, w: 1.75 }), -2.75, 0.07, 1.75, 0.16));
  const tab = P.phone({ w: 0.36, h: 0.25, tex: P.screenTex((g, w, h) => { g.fillStyle = "#f7faf8"; g.fillRect(0, 0, w, h); g.fillStyle = "#0a9f5c"; g.fillRect(0, 0, w, h * 0.2); g.fillStyle = "#d6e8dd"; for (let i = 0; i < 3; i++) g.fillRect(w * 0.06, h * (0.3 + i * 0.22), w * 0.55, h * 0.13); g.fillStyle = "#0a9f5c"; g.fillRect(w * 0.68, h * 0.3, w * 0.26, h * 0.57); }) });
  tab.position.set(-2.95, 1.12, 1.82); tab.rotation.set(-0.55, 0.16, 0); scene.add(tab);
  scene.add(P.at(P.floorScale({ size: 0.95, text: "12,45" }), -1.2, 0.07, 1.95, 0.12));
  const sk = I.sack({ h: 2.6, r: 0.98, seed: 5 }); sk.scale.setScalar(0.3); sk.position.set(-1.2, 0.17, 2.0); scene.add(sk);
  const top = P.mound({ w: 0.5, d: 0.5, h: 0.2, geo: bottleBits(), scale: 0.085, colors: ["#e8f4f4", "#d7ebee", "#bfe3cd"], count: 44, seed: 4, make: petMat });
  top.position.set(-1.2, 0.17 + 0.66, 2.0); scene.add(top);

  // wadah terpilah di depan
  const crates = [["#0a9f5c", 0], ["#2a6cc4", 1], ["#f2b21b", 0]];
  crates.forEach(([c, f], i) => scene.add(P.at(P.crate({ color: c, w: 0.7, h: 0.42, d: 0.5, fill: fills[f]() }), -4.55 + i * 0.82, 0.07, 3.15, 0.1 - i * 0.05)));

  // karung jumbo berisi cacahan warna
  const fg = P.flakeGeo();
  scene.add(P.at(P.jumbo({ seed: 3, fill: P.mound({ w: 0.8, d: 0.8, h: 0.2, geo: fg, scale: 0.05, colors: ["#2a6cc4", "#4b8be0", "#9cc3f2"], count: 900, seed: 2 }) }), -4.75, 0.07, 0.6, 0.15));
  scene.add(P.at(P.jumbo({ seed: 6, fill: P.mound({ w: 0.8, d: 0.8, h: 0.2, geo: fg, scale: 0.05, colors: ["#0a9f5c", "#47c287", "#d7f0df"], count: 900, seed: 5 }) }), -4.6, 0.07, 1.85, -0.1));

  // bal di atas palet
  const stack = new THREE.Group();
  stack.add(P.at(P.pallet({ w: 1.3, d: 1.05 }), 0, 0, 0), P.at(P.balePet({ seed: 31 }), 0, 0.14, 0, 0.02), P.at(P.balePet({ seed: 32, tints: ["#bfe3cd", "#a9d9bd", "#d7efe0"], caps: "#0a9f5c" }), 0.02, 1.12, 0, -0.05));
  scene.add(P.at(stack, 2.05, 0.07, 1.65, 0.1));
  const st2 = new THREE.Group();
  st2.add(P.at(P.pallet({ w: 1.3, d: 1.05 }), 0, 0, 0), P.at(P.baleCard({ seed: 33 }), 0, 0.14, 0, -0.03));
  scene.add(P.at(st2, 3.55, 0.07, 1.55, -0.08));
  scene.add(P.at(P.baleCan({ seed: 34 }), 3.0, 0.07, 3.0, 0.3));

  // truk bermuatan
  const load = new THREE.Group();
  load.add(P.at(P.balePet({ seed: 41 }), 0.95, 0, -0.42), P.at(P.balePet({ seed: 42 }), 0.95, 0, 0.45), P.at(P.baleCard({ seed: 43 }), -0.3, 0, 0, 0.02), P.at(P.balePet({ seed: 44, tints: ["#bfe3cd", "#cfe6ea", "#e8f3f3"] }), 0.9, 0.96, 0.02, 0.03), P.at(P.jumbo({ seed: 8, s: 0.9, h: 0.9 }), -1.15, 0, 0.0, 0.1));
  const tr = P.truck({ load });
  tr.position.set(7.35, 0.045, 3.45); tr.rotation.y = -0.2;
  scene.add(tr);
  scene.add(P.at(gerobak(), -7.1, 0.03, 2.4, 0.5));
  const gf = P.mound({ w: 1.1, d: 0.62, h: 0.24, geo: bottleBits(), scale: 0.08, colors: ["#e8f4f4", "#bfe3cd", "#cfe6ea"], count: 120, seed: 14, make: petMat }); gf.position.set(-7.1, 0.86, 2.4); gf.rotation.y = 0.5; scene.add(gf);

  // pohon dan semak
  const T = [
    [P.tree({ seed: 2, h: 5.4, spread: 1.55, leaves: 7600 }), -6.3, -3.2], [P.tree({ seed: 7, h: 4.6, spread: 1.35, leaves: 6200, tones: ["#8db55a", "#a3c96c", "#76a24a"] }), -8.6, -1.6],
    [P.tabebuya({ seed: 4, h: 4.1 }), -4.4, -5.0], [P.tree({ seed: 11, h: 5.8, spread: 1.6, leaves: 8000, tones: ["#679a49", "#80b058", "#57893f"] }), 6.0, -4.4],
    [P.tabebuya({ seed: 9, h: 4.4, spread: 1.3, leaves: 6800 }), 7.7, -1.9], [P.tree({ seed: 15, h: 4.4, spread: 1.25, leaves: 5600, tones: ["#93bb5d", "#a9cd70", "#7da64c"] }), 9.9, -2.7],
    [P.tree({ seed: 18, h: 5.0, spread: 1.4, leaves: 6200 }), 1.4, -6.0], [P.tree({ seed: 23, h: 3.4, spread: 1.0, leaves: 4200, tones: ["#9cc466", "#b2d67d", "#86b056"] }), -10.3, 0.6],
  ];
  for (const [t, x, z] of T) { t.position.set(x, ground(x, z), z); scene.add(t); }
  const r = rng(31);
  const B = [[-6.2, -1.4, 0.55], [-5.6, 4.6, 0.42], [-8.7, 3.9, 0.5], [6.4, -0.6, 0.6], [5.6, 5.2, 0.38], [9.2, 0.6, 0.55], [-3.1, 5.35, 0.34], [1.6, 5.3, 0.36], [10.9, 1.6, 0.45], [-9.9, 2.4, 0.42]];
  B.forEach(([x, z, s], i) => { const b = P.bush({ r: s, seed: 50 + i, count: Math.round(1700 * s), flowers: i % 3 === 0 ? "#ffd54a" : i % 3 === 1 ? "#ffffff" : null, tones: i % 2 ? ["#7dab54", "#97c26a"] : ["#6b9f4b", "#8ab95f"] }); b.position.set(x, ground(x, z), z); scene.add(b); });
  for (let i = 0; i < 10; i++) { const a = r() * Math.PI * 2, x = Math.cos(a) * r.range(7, 10), z = Math.sin(a) * r.range(4.6, 5.7); if (road.userData.dist(x, z) < 1.9) continue; const k = P.rock({ r: r.range(0.12, 0.3), seed: 70 + i }); k.position.set(x, ground(x, z) + 0.02, z); scene.add(k); }
  scene.add(P.at(P.lamp({ h: 2.9 }), -5.45, 0.05, 3.9, -0.4), P.at(P.cone(), 4.7, 0.07, 3.9), P.at(P.cone(), 5.3, 0.07, 1.6));
  return { scene, camera, w: 2600, h: 1200, bounces: 8, post: { exposure: 0.66, contrast: 1.0, saturation: 1.02 } };
}

/** Bingkai tegak untuk layar HP: gedung, timbangan, dan muatan. */
export async function heroHp() {
  const s = await hero();
  s.camera.position.set(7.4, 10.4, 29);
  s.camera.lookAt(1.35, 1.25, 0.5);
  s.camera.fov = 26;
  return { ...s, w: 1300, h: 1180 };
}

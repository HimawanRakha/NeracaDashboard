import * as THREE from "three/webgpu";
import { rng } from "./geo.js";

export function canvasTex(w, h, draw, { srgb = true, repeat = null, aniso = 1 } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(...repeat);
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

/** Permukaan kardus: serat halus, noda, dan cetakan simbol sederhana. */
export function cardboard({ seed = 1, base = [199, 161, 117], print = null, tape = false, w = 1024, h = 1024 } = {}) {
  return canvasTex(w, h, (g) => {
    const r = rng(seed);
    g.fillStyle = `rgb(${base.join(",")})`;
    g.fillRect(0, 0, w, h);
    // garis flute samar
    for (let x = 0; x < w; x += 9) {
      g.fillStyle = `rgba(110,72,36,${0.05 + r() * 0.04})`;
      g.fillRect(x, 0, 3, h);
    }
    for (let i = 0; i < 5200; i++) {
      const l = r() * 26 + 5;
      g.strokeStyle = r() < 0.5 ? `rgba(120,80,40,${r() * 0.16})` : `rgba(245,215,170,${r() * 0.16})`;
      g.lineWidth = r() * 1.6;
      const x = r() * w, y = r() * h, a = r() * 0.5 - 0.25 + (r() < 0.2 ? Math.PI / 2 : 0);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = r() * h, s = 60 + r() * 180;
      const gr = g.createRadialGradient(x, y, 0, x, y, s);
      gr.addColorStop(0, `rgba(96,60,28,${0.05 + r() * 0.07})`);
      gr.addColorStop(1, "rgba(96,60,28,0)");
      g.fillStyle = gr;
      g.fillRect(x - s, y - s, s * 2, s * 2);
    }
    if (tape) {
      g.fillStyle = "rgba(214,176,120,0.75)";
      g.fillRect(0, h * 0.44, w, h * 0.12);
      g.fillStyle = "rgba(255,240,210,0.25)";
      g.fillRect(0, h * 0.45, w, h * 0.02);
    }
    if (print) print(g, w, h);
  });
}

/** Tepi kardus bergelombang. */
export function flute(repeat = 12) {
  return canvasTex(1024, 64, (g, w, h) => {
    g.fillStyle = "rgb(120,80,44)";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgb(205,160,108)";
    g.lineWidth = 9;
    g.beginPath();
    for (let x = 0; x <= w; x += 2) g.lineTo(x, h / 2 + Math.sin((x / w) * Math.PI * 2 * 16) * (h / 2 - 9));
    g.stroke();
    g.fillStyle = "rgb(196,150,100)";
    g.fillRect(0, 0, w, 8);
    g.fillRect(0, h - 8, w, 8);
  }, { repeat: [repeat / 16, 1] });
}

export function recycleMark(g, x, y, s, color = "rgba(70,44,20,0.72)") {
  // Tiga panah melingkar sederhana (gambar sendiri)
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineWidth = s * 0.16;
  g.lineJoin = "round";
  for (let i = 0; i < 3; i++) {
    g.save();
    g.rotate((i * Math.PI * 2) / 3);
    g.beginPath();
    g.arc(0, 0, s * 0.62, -Math.PI * 0.82, -Math.PI * 0.32);
    g.stroke();
    g.beginPath();
    const a = -Math.PI * 0.3;
    const px = Math.cos(a) * s * 0.62, py = Math.sin(a) * s * 0.62;
    g.translate(px, py);
    g.rotate(a + Math.PI / 2);
    g.moveTo(-s * 0.04, -s * 0.24);
    g.lineTo(s * 0.3, 0);
    g.lineTo(-s * 0.04, s * 0.24);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.restore();
}

/** Anyaman karung plastik putih. */
export function weave(color = "#f4f4ef") {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    const n = 64, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const o = (i + j) % 2 === 0;
      const gr = o ? g.createLinearGradient(i * s, 0, (i + 1) * s, 0) : g.createLinearGradient(0, j * s, 0, (j + 1) * s);
      gr.addColorStop(0, "rgba(120,120,110,0.30)");
      gr.addColorStop(0.5, "rgba(255,255,255,0.10)");
      gr.addColorStop(1, "rgba(120,120,110,0.30)");
      g.fillStyle = gr;
      g.fillRect(i * s, j * s, s, s);
    }
  });
}

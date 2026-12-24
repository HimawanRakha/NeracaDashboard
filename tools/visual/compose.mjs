// Menyusun hasil render linear (half float) menjadi PNG transparan: benda + bayangan lantai.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(path.join(here, "../../package.json"))("sharp");

function half(h) {
  const s = (h & 0x8000) >> 15, e = (h & 0x7c00) >> 10, f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? 0 : 65504;
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}
const LUT = new Float32Array(65536);
for (let i = 0; i < 65536; i++) LUT[i] = half(i);

export function toFloat(buf) {
  const u = new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2);
  const out = new Float32Array(u.length);
  for (let i = 0; i < u.length; i++) out[i] = LUT[u[i]];
  return out;
}

const srgb = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);

/** Tone map netral (Khronos PBR Neutral): warna produk tetap jujur, sorotan melandai. */
function neutral(c, exposure) {
  const start = 0.8 - 0.04, desat = 0.15;
  let r = c[0] * exposure, g = c[1] * exposure, b = c[2] * exposure;
  const x = Math.min(r, g, b);
  const off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  r -= off; g -= off; b -= off;
  const peak = Math.max(r, g, b);
  if (peak < start) return [r, g, b];
  const d = 1 - start;
  const np = 1 - (d * d) / (peak + d - start);
  const k = np / peak;
  r *= k; g *= k; b *= k;
  const gg = 1 - 1 / (desat * (peak - np) + 1);
  return [r + (np - r) * gg, g + (np - g) * gg, b + (np - b) * gg];
}

export async function compose(info, saved, { half: shrink = false } = {}) {
  const { w, h } = info;
  const obj = toFloat(saved.get("obj"));
  const alpha = saved.has("alpha") ? toFloat(saved.get("alpha")) : obj;
  const floor = saved.has("floor") ? toFloat(saved.get("floor")) : null;
  const fa = saved.has("falpha") ? toFloat(saved.get("falpha")) : null;
  const ref = info.floorRef ?? 1;
  if (process.env.DUMP) {
    // bandingkan warna tepi (alpha ~0.5) dengan bagian dalam untuk memastikan jenis alpha
    const e = [0, 0, 0, 0], n = [0, 0, 0, 0];
    for (let i = 0; i < w * h; i++) { const a = alpha[i * 4 + 3]; const b = a > 0.4 && a < 0.6 ? e : a > 0.99 ? n : null; if (b) { b[3]++; for (let k = 0; k < 3; k++) b[k] += obj[i * 4 + k]; } }
    console.log("tepi", e.slice(0, 3).map((x) => (x / e[3]).toFixed(3)), "dalam", n.slice(0, 3).map((x) => (x / n[3]).toFixed(3)), "jumlah", e[3], n[3], "beautyA", obj[3]);
  }
  const edge = new Uint8Array(w * h);
  if (!info.opaque) {
    const near = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; if (alpha[(Y * w + X) * 4 + 3] < 0.012) return true; } return false; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = alpha[(y * w + x) * 4 + 3]; if (a > 0.004 && a < 0.985 && near(x, y)) edge[y * w + x] = 1; }
  }
  const inner = (i) => {
    const x = i % w, y = (i / w) | 0;
    let r = 0, g = 0, b = 0, s = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const q = Y * w + X;
      if (edge[q]) continue;
      const a = alpha[q * 4 + 3];
      if (a < 0.1) continue;
      const k = a / (1 + dx * dx + dy * dy);
      r += (obj[q * 4] / a) * k; g += (obj[q * 4 + 1] / a) * k; b += (obj[q * 4 + 2] / a) * k; s += k;
    }
    return s > 0 ? [r / s, g / s, b / s] : null;
  };
  const sh = new Float32Array(w * h);
  if (floor) {
    const raw = (i) => {
      const j = i * 4;
      const a = Math.min(1, Math.max(0, alpha[j + 3]));
      const lf = (floor[j] + floor[j + 1] + floor[j + 2]) / 3;
      const lo = (obj[j] + obj[j + 1] + obj[j + 2]) / 3;
      const ground = Math.max(0, (lf - lo) / Math.max(0.05, 1 - a));
      let s = Math.max(0, 1 - srgb(Math.min(1, ground / ref)));
      if (fa) s *= Math.min(1, Math.max(0, (fa[j + 3] - 0.9) * 10));
      return Math.max(0, s - 0.015);
    };
    const known = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const a = alpha[i * 4 + 3];
      if (a < 0.004) { sh[i] = raw(i); known[i] = 1; }
      else if (!edge[i] && a < 0.9) { sh[i] = raw(i); known[i] = 1; }
    }
    // isi tepi: rata-rata tetangga lantai yang sudah diketahui, melebar 4 langkah
    for (let it = 0; it < 4; it++) {
      const add = [];
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (known[i]) continue;
        let s = 0, n = 0;
        for (const q of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (known[q]) { s += sh[q]; n++; }
        if (n) add.push(i, s / n);
      }
      for (let k = 0; k < add.length; k += 2) { sh[add[k]] = add[k + 1]; known[add[k]] = 1; }
    }
  }
  const out = Buffer.alloc(w * h * 4);
  const ex = info.exposure ?? 1;
  const sat = info.saturation ?? 1.06;
  const con = info.contrast ?? 1.04;
  for (let i = 0; i < w * h; i++) {
    const j = i * 4;
    let a = Math.min(1, Math.max(0, alpha[j + 3]));
    if (info.opaque) a = 1;
    let r = 0, g = 0, b = 0;
    if (a > 0.002) {
      const k = info.opaque ? 1 : 1 / a;
      const src = (edge[i] && inner(i)) || [obj[j] * k, obj[j + 1] * k, obj[j + 2] * k];
      [r, g, b] = neutral([Math.max(0, src[0]), Math.max(0, src[1]), Math.max(0, src[2])], ex);
      r = srgb(Math.min(1, Math.max(0, r))); g = srgb(Math.min(1, Math.max(0, g))); b = srgb(Math.min(1, Math.max(0, b)));
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
      r = (r - 0.5) * con + 0.5; g = (g - 0.5) * con + 0.5; b = (b - 0.5) * con + 0.5;
    }
    let s = 0;
    if (floor && a < 0.995) {
      s = sh[i] * (info.shadow ?? 1);
      // memudar ke tepi gambar supaya potongan bayangan tidak terlihat
      const px = i % w, py = (i / w) | 0;
      const e = Math.min(px, w - 1 - px, py, h - 1 - py) / (0.13 * Math.min(w, h));
      if (e < 1) s *= e * e * (3 - 2 * e);
    }
    const oa = a + (1 - a) * s;
    const inv = oa > 0 ? a / oa : 0;
    const dither = (Math.random() - 0.5) / 255;
    const sc = info.shadowColor ?? [0.05, 0.12, 0.1];
    const put = (c, si) => Math.max(0, Math.min(255, Math.round((c * inv + si * (1 - inv) + dither) * 255)));
    out[j] = put(r, sc[0]); out[j + 1] = put(g, sc[1]); out[j + 2] = put(b, sc[2]);
    out[j + 3] = Math.round(oa * 255);
  }
  let img = sharp(out, { raw: { width: w, height: h, channels: 4 } });
  if (shrink) img = img.resize(Math.round(w / 2), Math.round(h / 2), { kernel: "lanczos3" });
  return img.png({ compressionLevel: 6 }).toBuffer();
}

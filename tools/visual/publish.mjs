// Mengubah hasil render menjadi WebP di public/gambar dan mencatat ukurannya di lib/gambar.ts.
// node publish.mjs [nama …]   tanpa nama: semua gambar.
import { mkdir, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "../..");
const sharp = createRequire(path.join(root, "package.json"))("sharp");

/** [hasil render, berkas tujuan, lebar maksimum] */
const LIST = [
  ["hero", "hero", 2400], ["heroHp", "hero-hp", 1200],
  ["pet", "material/pet-bening", 1100], ["warna", "material/pet-warna", 1100], ["hdpe", "material/hdpe", 1100], ["kardus", "material/kardus", 1100], ["logam", "material/logam", 1100], ["campuran", "material/plastik-campur", 1100],
  ["timbang", "langkah/timbang", 1100], ["stok", "langkah/stok", 1100], ["rute", "langkah/rute", 1100], ["resi", "langkah/resi", 1100],
  ["truk", "truk", 1300], ["kota", "kota", 1200], ["baki", "baki", 1200],
];
const CROP_LEFT = { warna: 0.27 };

/** Bayangan yang terpotong tepi gambar dihaluskan supaya tidak tampak sebagai kotak. Bagian benda yang padat tidak disentuh. */
async function feather(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const px = Math.round(W * 0.075);
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.min(x, y, W - 1 - x, H - 1 - y);
    if (d >= px) continue;
    const i = (y * W + x) * 4 + 3, a = data[i] / 255;
    const solid = smooth(0.55, 0.9, a);
    data[i] = Math.round(255 * a * (solid + (1 - solid) * smooth(0, px, d)));
  }
  return sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}
const only = process.argv.slice(2);
const sizes = {};
for (const [src, out, max] of LIST) {
  const file = path.join(root, "public/gambar", `${out}.webp`);
  if (!only.length || only.includes(src)) {
    await mkdir(path.dirname(file), { recursive: true });
    const raw = sharp(path.join(here, "out/final", `${src}.png`));
    const meta = await raw.metadata();
    // Botol yang tercecer jauh membuat tumpukannya tampak kecil, jadi sisi kirinya dipotong.
    const cutLeft = Math.round((CROP_LEFT[src] ?? 0) * meta.width);
    const trimmed = await sharp(await raw.extract({ left: cutLeft, top: 0, width: meta.width - cutLeft, height: meta.height }).toBuffer()).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 3 }).toBuffer();
    await sharp(src.startsWith("hero") ? trimmed : await feather(trimmed)).resize({ width: max, withoutEnlargement: true }).webp({ quality: 84, alphaQuality: 92, effort: 6, smartSubsample: true }).toFile(file);
    console.log(out, `${Math.round((await stat(file)).size / 1024)} KB`);
  }
  const m = await sharp(file).metadata();
  sizes[out] = { src: `/gambar/${out}.webp`, width: m.width, height: m.height };
}
await writeFile(path.join(root, "lib/gambar.ts"), `/** Dibuat oleh tools/visual/publish.mjs. Semua gambar adalah render 3D buatan sendiri. */\nexport const GAMBAR = ${JSON.stringify(sizes, null, 2)} as const;\nexport type NamaGambar = keyof typeof GAMBAR;\n`);

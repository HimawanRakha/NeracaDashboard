import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { MATERIAL_CODES, material, type MaterialCode } from "@/lib/materials";
import { cleanPctOf, colorsFor, type Counts, type Part, type PhotoReason } from "./counts";

/**
 * Penilai cadangan saat tidak ada internet: CLIP ViT-B/32 di komputer server.
 * CLIP tidak bisa menghitung barang satu per satu, jadi foto dibagi menjadi kotak-kotak dan tiap kotak dinilai
 * jenis serta kebersihannya. Hitungannya berarti "bagian foto", bukan jumlah barang, dan merek tidak dibaca.
 */
type Ort = typeof import("onnxruntime-node");
type Loaded = { ort: Ort; session: import("onnxruntime-node").InferenceSession; text: Map<string, Float32Array> };

const SIZE = 224;
const MEAN = [0.48145466, 0.4578275, 0.40821073];
const STD = [0.26862954, 0.26130258, 0.27577711];
const COLS = 4, ROWS = 3;
/**
 * Batas skor kotor per jenis: di bawah angka pertama bersih, di atas angka kedua kotor, di antaranya agak kotor.
 * Skornya selisih kemiripan dengan kalimat "kotor" dan "bersih". Disetel dari 72 gambar render yang diberi noda buatan
 * (AUC 0,985 sampai 1,000), belum dari foto asli. Ukur ulang lewat Pusat uji setelah ada foto dari bank sampah.
 */
const DIRT: Record<MaterialCode, [number, number]> = { PET_BENING: [-0.5, 0.7], PET_WARNA: [-0.7, 0.2], HDPE: [-0.9, 0.3], KARDUS: [-0.3, 0.25], LOGAM: [-0.8, 0], PLASTIK_CAMPUR: [-1.5, -0.2] };
export const CLIP_NAME = "clip-vit-b32";

const modelPath = () => path.resolve(process.env.CLIP_MODEL_PATH || "./models/clip-vision.onnx");
const textPath = () => path.join(path.dirname(modelPath()), "clip-teks.json");
export const clipReady = () => existsSync(modelPath()) && existsSync(textPath());

// Disimpan di globalThis supaya pemuatan ulang modul saat dev tidak memuat model 89 MB berkali-kali.
const store = globalThis as unknown as { __clip?: Promise<Loaded> };
function load(): Promise<Loaded> {
  store.__clip ??= (async () => {
    const ort = (await import("onnxruntime-node")) as Ort;
    const session = await ort.InferenceSession.create(modelPath(), { intraOpNumThreads: 4 });
    const raw = JSON.parse(readFileSync(textPath(), "utf8")) as { vectors: Record<string, string> };
    const text = new Map(Object.entries(raw.vectors).map(([k, v]) => { const b = Buffer.from(v, "base64"); return [k, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))] as const; }));
    return { ort, session, text };
  })().catch((e) => { store.__clip = undefined; throw e; });
  return store.__clip;
}

/** Potongan foto yang saling tumpang sedikit, supaya barang di garis batas tetap utuh di salah satunya. */
async function tiles(jpeg: Buffer): Promise<{ data: Float32Array; n: number }> {
  const base = sharp(jpeg).removeAlpha();
  const { width = 0, height = 0 } = await base.metadata();
  const portrait = height > width;
  const cols = portrait ? ROWS : COLS, rows = portrait ? COLS : ROWS;
  const side = Math.round(Math.min(Math.max(width / cols, height / rows) * 1.2, width, height));
  // Kotak terakhir adalah foto utuh, dipakai untuk memastikan jenis barangnya secara keseluruhan.
  const n = cols * rows, whole = Math.min(width, height);
  const data = new Float32Array((n + 1) * 3 * SIZE * SIZE);
  await Promise.all(Array.from({ length: n + 1 }, async (_, k) => {
    const c = k % cols, r = Math.floor(k / cols);
    const box = k === n ? { left: Math.floor((width - whole) / 2), top: Math.floor((height - whole) / 2), width: whole, height: whole } : { left: Math.round((c / Math.max(1, cols - 1)) * (width - side)), top: Math.round((r / Math.max(1, rows - 1)) * (height - side)), width: side, height: side };
    const rgb = await sharp(jpeg).removeAlpha().extract(box).resize(SIZE, SIZE, { kernel: "cubic" }).raw().toBuffer();
    const off = k * 3 * SIZE * SIZE, px = SIZE * SIZE;
    for (let i = 0; i < px; i++) for (let ch = 0; ch < 3; ch++) data[off + ch * px + i] = (rgb[i * 3 + ch] / 255 - MEAN[ch]) / STD[ch];
  }));
  return { data, n };
}


/** Kemiripan potongan foto dengan satu kalimat, dalam skala logit CLIP. */
function score(vec: Float32Array, t: Float32Array) { let s = 0; for (let i = 0; i < t.length; i++) s += vec[i] * t[i]; return s * 100; }

/** Peluang tiap pilihan untuk satu potongan foto. */
function pick(vec: Float32Array, options: [string, Float32Array][]): [string, number][] {
  const logits = options.map(([, t]) => score(vec, t));
  const top = Math.max(...logits);
  const e = logits.map((x) => Math.exp(x - top));
  const sum = e.reduce((a, b) => a + b, 0);
  return options.map(([k], i) => [k, e[i] / sum] as [string, number]).sort((a, b) => b[1] - a[1]);
}

export type ClipAnswer = { ok: true; model: string; counts: Counts; cleanPct: number; colors: Part[]; brands: Part[]; others: string[] } | { ok: false; model: string; reason: PhotoReason };

export async function assessWithClip(jpeg: Buffer, code: MaterialCode, debug?: (row: string) => void): Promise<ClipAnswer> {
  const { ort, session, text } = await load();
  const { data, n } = await tiles(jpeg);
  const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", data, [n + 1, 3, SIZE, SIZE]) })).image_embeds.data as Float32Array;
  const group = (prefix: string) => [...text].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v] as [string, Float32Array]);
  const kinds = group("jenis:");
  const ownColors = material(code).group === "Plastik" ? group("warna:").filter(([name]) => colorsFor(code, [{ name, count: 1 }]).length) : [];
  const good = text.get(`bersih:${code}`)!, bad = text.get(`kotor:${code}`)!;
  // PET bening dan PET warna terlalu mirip bagi CLIP, jadi keduanya dianggap satu keluarga.
  const family = code === "PET_BENING" || code === "PET_WARNA" ? ["PET_BENING", "PET_WARNA"] : [code];

  const counts: Counts = { bersih: 0, sedang: 0, kotor: 0, salah: 0 };
  const colors = new Map<string, number>(), others = new Map<string, number>();
  const unit = (k: number) => { const raw = out.subarray(k * 512, (k + 1) * 512), len = Math.hypot(...raw); return raw.map((x) => x / len); };
  const share = (kind: [string, number][]) => kind.filter(([c]) => family.includes(c)).reduce((a, [, x]) => a + x, 0);
  // Petugas sudah menyebut jenisnya, jadi itu yang dipercaya kecuali foto utuhnya jelas-jelas barang lain.
  const all = pick(unit(n), kinds);
  const seen = [all, ...Array.from({ length: n }, (_, k) => pick(unit(k), kinds)).filter(([[c]]) => c !== "KOSONG" && c !== "ORANG")];
  const mean = (codes: string[]) => seen.reduce((a, kind) => a + kind.filter(([c]) => codes.includes(c)).reduce((x, [, p]) => x + p, 0), 0) / seen.length;
  const families = [["PET_BENING", "PET_WARNA"], ["HDPE"], ["KARDUS"], ["LOGAM"], ["PLASTIK_CAMPUR"]].filter((f) => !f.includes(code));
  const ours = mean(family), theirs = Math.max(...families.map(mean));
  const declared = !(ours < 0.25 && theirs > ours * 2);
  debug?.(`utuh: ${all.slice(0, 3).map(([c, x]) => `${c} ${x.toFixed(2)}`).join(", ")} | jenis ini ${ours.toFixed(2)}, jenis lain ${theirs.toFixed(2)}`);
  if (all[0][0] === "ORANG" && all[0][1] >= 0.5) return { ok: false, model: CLIP_NAME, reason: "bukan_sampel" };
  const [low, high] = DIRT[code];
  let person = 0;
  for (let k = 0; k < n; k++) {
    const vec = unit(k);
    const kind = pick(vec, kinds);
    const [best, p] = kind[0];
    const mine = share(kind);
    const d = score(vec, bad) - score(vec, good);
    const color = pick(vec, ownColors)[0] ?? ["", 0];
    debug?.(`${k}: ${kind.slice(0, 3).map(([c, x]) => `${c} ${x.toFixed(2)}`).join(", ")} | kotor ${d.toFixed(2)} | ${color[0]} ${color[1].toFixed(2)}`);
    if (best === "KOSONG") continue;
    if (best === "ORANG") { person++; continue; }
    if (declared ? !(p >= 0.6 && mine < 0.15) : mine >= p) {
      if (d >= high) counts.kotor++;
      else if (d >= low) counts.sedang++;
      else counts.bersih++;
      if (color[1] >= 0.4) colors.set(color[0], (colors.get(color[0]) ?? 0) + 1);
    } else {
      counts.salah++;
      const name = (MATERIAL_CODES as readonly string[]).includes(best) ? material(best).short : "sisa";
      others.set(name, (others.get(name) ?? 0) + 1);
    }
  }
  const total = counts.bersih + counts.sedang + counts.kotor + counts.salah;
  if (total < 2 || person > total) return { ok: false, model: CLIP_NAME, reason: "bukan_sampel" };
  const list = (m: Map<string, number>) => [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  return { ok: true, model: CLIP_NAME, counts, cleanPct: cleanPctOf(counts), colors: list(colors), brands: [], others: list(others).map((o) => o.name).slice(0, 5) };
}

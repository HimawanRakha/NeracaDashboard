import type { MaterialCode } from "@/lib/materials";

/**
 * Hitungan barang pada foto sampel. Bebas dari server supaya bisa dipakai di layar juga.
 *
 * Barang bersih dihitung penuh, barang agak kotor dihitung 70 persen, barang kotor dan salah jenis tidak dihitung.
 * Dengan begitu satu baki yang semuanya agak kotor masuk tingkat "Cukup", bukan "Bersih" dan bukan "Campur".
 */
export const SEDANG_WEIGHT = 0.7;

export type Counts = { bersih: number; sedang: number; kotor: number; salah: number };
export type Part = { name: string; count: number };
export const COUNT_KEYS = ["bersih", "sedang", "kotor", "salah"] as const;
export const COUNT_LABEL: Record<keyof Counts, string> = { bersih: "Bersih", sedang: "Agak kotor", kotor: "Kotor", salah: "Salah jenis" };
export const EMPTY_COUNTS: Counts = { bersih: 0, sedang: 0, kotor: 0, salah: 0 };

export const totalOf = (c: Counts) => c.bersih + c.sedang + c.kotor + c.salah;
export const cleanPctOf = (c: Counts) => { const n = totalOf(c); return n ? Math.round(((c.bersih + c.sedang * SEDANG_WEIGHT) / n) * 100) : 0; };
export const sameCounts = (a: Counts, b: Counts) => COUNT_KEYS.every((k) => a[k] === b[k]);

/** Warna yang mungkin untuk tiap jenis. Jawaban AI di luar daftar ini dibuang, misalnya "bening" untuk HDPE. */
const COLORS_OF: Record<MaterialCode, string[]> = {
  PET_BENING: ["bening", "kebiruan"],
  PET_WARNA: ["hijau", "biru", "kebiruan", "cokelat", "merah", "kuning", "hitam", "putih", "campur"],
  HDPE: ["putih", "biru", "hijau", "merah", "kuning", "hitam", "cokelat", "campur"],
  KARDUS: ["cokelat", "putih", "campur"],
  LOGAM: [],
  PLASTIK_CAMPUR: ["bening", "putih", "biru", "hijau", "merah", "kuning", "hitam", "cokelat", "campur"],
};
export const colorsFor = (code: MaterialCode, parts: Part[]) => parts.filter((p) => COLORS_OF[code].includes(p.name.toLowerCase()));

export type PhotoReason = "bukan_sampel" | "terlalu_gelap" | "buram" | "terlalu_jauh" | "ai_mati";
export const REASON_TEXT: Record<PhotoReason, string> = {
  bukan_sampel: "Barangnya belum terlihat di foto",
  terlalu_gelap: "Fotonya terlalu gelap",
  buram: "Fotonya buram",
  terlalu_jauh: "Fotonya terlalu jauh",
  ai_mati: "AI sedang tidak bisa dipakai",
};

export type Engine = "GEMINI" | "LOKAL";
/** Hasil AI untuk satu foto. Disimpan apa adanya di Photo.result. */
export type PhotoResult =
  | { state: "JALAN"; at: string }
  | { state: "GAGAL"; reason: PhotoReason; engine: Engine | null; model: string | null; ms: number; at: string }
  | { state: "SIAP"; engine: Engine; model: string; ms: number; counts: Counts; colors: Part[]; brands: Part[]; others: string[]; at: string };
export type ReadyResult = Extract<PhotoResult, { state: "SIAP" }>;

const sumParts = (lists: Part[][]): Part[] => {
  const m = new Map<string, Part>();
  for (const p of lists.flat()) {
    const key = p.name.trim().toLowerCase();
    if (!key || p.count <= 0) continue;
    const old = m.get(key);
    if (old) old.count += p.count;
    else m.set(key, { name: p.name.trim(), count: p.count });
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));
};

/** Menjumlahkan hasil beberapa foto. Mesin dianggap Gemini hanya bila semua fotonya dibaca Gemini. */
export function mergeResults(results: ReadyResult[]) {
  if (!results.length) return null;
  const counts: Counts = { ...EMPTY_COUNTS };
  for (const r of results) for (const k of COUNT_KEYS) counts[k] += r.counts[k];
  return {
    engine: (results.every((r) => r.engine === "GEMINI") ? "GEMINI" : "LOKAL") as Engine,
    model: [...new Set(results.map((r) => r.model))].join(", "),
    ms: Math.max(...results.map((r) => r.ms)),
    counts,
    cleanPct: cleanPctOf(counts),
    colors: sumParts(results.map((r) => r.colors)),
    brands: sumParts(results.map((r) => r.brands)),
    others: [...new Set(results.flatMap((r) => r.others))].slice(0, 6),
  };
}
export type Merged = NonNullable<ReturnType<typeof mergeResults>>;

/** Jumlah menjadi persen untuk profil stok. Yang kurang dari setengah persen tidak ditulis. */
export function toShares(parts: Part[], total: number, max = 5): { name: string; share: number }[] {
  if (!total || !parts.length) return [];
  return parts.slice(0, max).map((p) => ({ name: p.name, share: Math.round(Math.min(1, p.count / total) * 100) })).filter((p) => p.share > 0);
}

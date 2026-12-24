import { z } from "zod";

// Bebas dari basis data supaya bisa dipakai di layar juga.

/** Aturan yang dapat diubah admin. Nilai awal mengikuti brief dan akan disepakati bersama DLH. */
export const rulesSchema = z.object({
  /** Tarif angkut per km menurut muatan total, pulang pergi dihitung sebagai jarak rute. */
  transport: z.array(z.object({ label: z.string().min(1).max(40), maxG: z.number().int().positive(), rpPerKm: z.number().int().min(0).max(100_000) })).min(1).max(5),
  /** Ongkos tiap singgah untuk muat dan parkir, supaya rute tidak berhenti hanya untuk beberapa kilo. */
  stopRp: z.number().int().min(0).max(200_000),
  /** Pengali jarak garis lurus ke perkiraan jarak jalan. */
  roadFactor: z.number().min(1).max(2),
  /** Biaya layanan CycleSale dari nilai barang, basis poin. */
  serviceFeeBp: z.number().int().min(0).max(1000),
  /** Angka timbangan masih boleh dipakai selama ini (detik). */
  readingFreshSec: z.number().int().min(10).max(600),
  /** Angka yang sudah diambil layar boleh menunggu selama ini sampai struknya disimpan (detik). */
  readingHoldSec: z.number().int().min(60).max(3600),
  /** Koreksi opname di atas batas ini menjadi peringatan. */
  opnameFlagBp: z.number().int().min(50).max(5000),
  opnameFlagMinG: z.number().int().min(0),
  /** Batas bersih untuk tingkat kualitas. */
  tierBersihPct: z.number().int().min(50).max(100),
  tierCukupPct: z.number().int().min(20).max(99),
  /** Kadar air kertas yang masih diterima pabrik. */
  moistureMaxPct: z.number().min(3).max(40),
  /** Berapa hari riwayat setoran dipakai untuk perkiraan. */
  forecastDays: z.number().int().min(14).max(180),
  /** Pemasok terbanyak dalam satu rute rekomendasi. */
  maxStops: z.number().int().min(1).max(6),
});
export type Rules = z.infer<typeof rulesSchema>;

export const DEFAULT_RULES: Rules = {
  transport: [
    { label: "Pikap", maxG: 1_000_000, rpPerKm: 3500 },
    { label: "Truk engkel", maxG: 4_000_000, rpPerKm: 5500 },
    { label: "Truk besar", maxG: 12_000_000, rpPerKm: 9000 },
  ],
  stopRp: 15_000,
  roadFactor: 1.3,
  serviceFeeBp: 100,
  readingFreshSec: 120,
  readingHoldSec: 1200,
  opnameFlagBp: 500,
  opnameFlagMinG: 5_000,
  tierBersihPct: 85,
  tierCukupPct: 65,
  moistureMaxPct: 12,
  forecastDays: 56,
  maxStops: 5,
};

export function transportFor(rules: Rules, grams: number) {
  const sorted = [...rules.transport].sort((a, b) => a.maxG - b.maxG);
  return sorted.find((t) => grams <= t.maxG) ?? sorted[sorted.length - 1];
}

export function tierFor(cleanPct: number, rules: Pick<Rules, "tierBersihPct" | "tierCukupPct">): "BERSIH" | "CUKUP" | "CAMPUR" {
  return cleanPct >= rules.tierBersihPct ? "BERSIH" : cleanPct >= rules.tierCukupPct ? "CUKUP" : "CAMPUR";
}

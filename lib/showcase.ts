/** Contoh nyata dari basis data untuk halaman publik: rute rekomendasi dan perjalanan satu resi. */
import { prisma } from "./db";
import { EXPORTS } from "./exports";
import { district } from "./geo";
import { memo } from "./memo";
import { offers, priceRanges, typeSummary } from "./market";
import { recommendFor } from "./plans";
import { lastMonths, regionSummary } from "./region";
import { traceShipment } from "./trace";

export const publicOffers = memo(20_000, () => offers());
export const publicPrices = memo(300_000, () => priceRanges());
export const publicSummary = async () => typeSummary(await publicOffers());

export const SHOWCASE_NEED = { materialCode: "PET_BENING" as const, needG: 500_000, district: "Pakal" };
export const sampleRecommendation = memo(300_000, async () => {
  const at = district(SHOWCASE_NEED.district)!;
  return recommendFor({ materialCode: SHOWCASE_NEED.materialCode, needG: SHOWCASE_NEED.needG, lat: at.lat, lng: at.lng, minTier: null, preorder: false });
});

/** Resi berantai yang sudah diterima, supaya contohnya memperlihatkan asal sampai bank sampah. Dipilih yang porsi timbangannya terbesar dari beberapa yang terbaru. */
export const sampleTrace = memo(300_000, async () => {
  const pick = (sellerType: "PENGEPUL" | undefined, take: number) => prisma.shipment.findMany({ where: { status: "DITERIMA", items: { every: { flagged: false, sentSource: "TIMBANGAN" } }, order: { ...(sellerType ? { seller: { type: sellerType } } : {}), buyer: { type: "RECYCLER" } } }, orderBy: { receivedAt: "desc" }, take, select: { code: true } });
  const chained = await pick("PENGEPUL", 8);
  const rows = chained.length ? chained : await pick(undefined, 1);
  const traces = (await Promise.all(rows.map((r) => traceShipment(r.code)))).filter((t) => t !== null);
  return traces.sort((a, b) => b.scaleShare - a.scaleShare)[0] ?? null;
});

/** Enam bulan terakhir untuk halaman Data daerah. */
export const publicRegion = memo(120_000, async () => {
  const all = lastMonths(6);
  const sum = await regionSummary({ months: all });
  const first = all.findIndex((m) => sum.byMonth.some((r) => r.month === m && r.grams > 0));
  return { months: first > 0 ? all.slice(first) : all, sum };
});

const MONTHS_ID = (k: string) => new Date(`${k}-15T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
/** Tiga baris pertama bahan SIPSN bulan lalu, dengan kolom terpenting saja. */
export const sipsnPreview = memo(300_000, async () => {
  const months = lastMonths(2).slice(0, 1);
  const t = await EXPORTS.sipsn({ months });
  const at = (h: string) => t.head.indexOf(h);
  const cols = [at("nama_fasilitas"), at("jenis_fasilitas"), at("kecamatan"), at("sampah_masuk_kg"), at("sampah_terkelola_kg"), at("berat_dari_timbangan_persen")];
  return { period: MONTHS_ID(months[0]), head: ["Fasilitas", "Jenis", "Kecamatan", "Masuk (kg)", "Terkelola (kg)", "Timbangan (%)"], rows: [...t.rows].sort((a, b) => Number(b[cols[3]]) - Number(a[cols[3]])).slice(0, 4).map((r) => cols.map((c) => r[c] ?? "")) };
});

export type TestCard = { kind: string; passed: boolean | null; headline: string; note: string; at: Date | null };
/** Hasil uji terakhir per jenis, dari pusat uji. Jenis yang belum pernah diuji ditulis apa adanya. */
export const latestTests = memo(60_000, async (): Promise<TestCard[]> => {
  const runs = await prisma.testRun.findMany({ where: { state: "SELESAI" }, orderBy: { startedAt: "desc" }, take: 60 });
  return (["NERACA_STOK", "SELISIH_RESI", "REKOMENDASI", "AKURASI_AI", "KALIBRASI_TIMBANGAN"] as const).map((kind) => {
    const r = runs.find((x) => x.kind === kind);
    if (!r) return { kind, passed: null, headline: "–", note: "Menunggu pengukuran di lapangan", at: null };
    const s = (r.summary ?? {}) as Record<string, number>;
    const note = { NERACA_STOK: "percobaan berjalan seperti seharusnya", SELISIH_RESI: "selisih ditandai dengan benar", REKOMENDASI: "rencana tidak lebih mahal dari cara manual", AKURASI_AI: `sampel tepat, meleset rata-rata ${s.selisihRataPoin} poin`, KALIBRASI_TIMBANGAN: `titik beban, galat terbesar ${s.galatTerbesarPersen}%` }[kind];
    return { kind, passed: r.passed, headline: `${s.lolos}/${s.total}`, note, at: r.endedAt };
  });
});

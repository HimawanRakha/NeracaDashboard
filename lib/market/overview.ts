/**
 * Data ringkas untuk beranda dan halaman depan pasar: stok per jenis, toko aktif,
 * angka 8 minggu terakhir, satu barang contoh untuk demo, dan catatan audit terbaru.
 */
import { prisma } from "../db";
import { cameraAgrees, MATERIALS, type MaterialCode } from "./catalog";
import { listings, storesForMap, type GeoPoint, type Listing, type StorePin } from "./queries";
import { marketStats } from "./stats";

/** Foto pilihan per jenis untuk ubin kategori (bukan foto barang tertentu). */
export const MATERIAL_PHOTO: Record<MaterialCode, string> = {
  PET_BENING: "/foto/barang/pet-bening-3.webp",
  PET_BERWARNA: "/foto/barang/pet-warna-4.webp",
  HDPE: "/foto/barang/hdpe-1.webp",
  KARDUS_KERTAS: "/foto/barang/kardus-2.webp",
  LOGAM: "/foto/barang/logam-1.webp",
  LAINNYA: "/foto/barang/campuran-2.webp",
};

export type MaterialSummary = {
  code: MaterialCode;
  weightG: number;
  count: number;
  minPrice: number | null;
  maxPrice: number | null;
  photo: string;
  lastPrice: number | null;
  changePct: number | null;
};

const ACTION_LABEL: Record<string, string> = {
  "reading.create": "Timbangan mengirim berat",
  "reading.use": "Berat dipakai untuk karung",
  "listing.create": "Karung dipasang di toko",
  "photo.create": "Foto karung disimpan",
  "order.create": "Pembeli memesan",
  "order.accept": "Toko mengonfirmasi pesanan",
  "order.weigh": "Kasir menimbang ulang",
  "order.complete": "Pesanan selesai diambil",
  "order.cancel": "Pesanan dibatalkan",
  "handoff.send": "Serah terima dicatat",
  "handoff.receive": "Penerima menimbang",
  "batch.create": "Label QR terbit",
  "check.evaluate": "Aturan pemeriksaan dijalankan",
  "batch.status": "Status karung diperbarui",
  "reading.duplicate": "Kiriman ulang timbangan dikenali",
  "reading.rejected": "Bacaan timbangan ditolak",
  "listing.withdraw": "Karung ditarik dari toko",
  "claim.create": "Klaim tonase diajukan",
  "lot.create": "Kelompok karung dibuat",
  "lot.status": "Status kelompok diperbarui",
  "test.record": "Hasil uji dicatat",
  "test.open": "Sesi uji dibuka",
  "test.finish": "Sesi uji ditutup",
};

export type ChainEntry = { id: string; label: string; hash: string; prev: string; at: string };

export async function marketOverview(origin: GeoPoint | null = null) {
  const [stores, items, stats, chain] = await Promise.all([
    storesForMap(),
    listings({}, origin),
    marketStats(8),
    // Catatan berurutan tanpa saringan, agar sidik "sebelumnya" tiap catatan memang sama dengan catatan di depannya.
    prisma.auditLog.findMany({
      orderBy: { id: "desc" },
      take: 6,
      select: { id: true, action: true, hash: true, prevHash: true, at: true },
    }),
  ]);

  const materials: MaterialSummary[] = MATERIALS.map((m) => {
    const rows = stores.flatMap((s) => s.stock.filter((x) => x.code === m.code && x.count > 0));
    const price = stats.prices.find((p) => p.code === m.code);
    return {
      code: m.code,
      weightG: rows.reduce((a, r) => a + r.weightG, 0),
      count: rows.reduce((a, r) => a + r.count, 0),
      minPrice: rows.length ? Math.min(...rows.map((r) => r.minPrice)) : null,
      maxPrice: rows.length ? Math.max(...rows.map((r) => r.maxPrice)) : null,
      photo: MATERIAL_PHOTO[m.code],
      lastPrice: price?.last ?? null,
      changePct: price?.changePct ?? null,
    };
  });

  // Barang contoh untuk demo timbangan dan kamera: yang terbaru dengan foto dan hasil kamera yakin.
  const confident = items.filter((i) => i.photo && cameraAgrees(i.cvTop, i.category).agrees);
  const featured: Listing | null = confident.find((i) => i.category === "PET_BENING") ?? confident[0] ?? items.find((i) => i.photo) ?? null;
  const activeStores = stores.filter((s) => s.totalCount > 0);

  return {
    stores,
    activeStores,
    items,
    materials,
    featured,
    stockG: stores.reduce((a, s) => a + s.totalG, 0),
    stockCount: stores.reduce((a, s) => a + s.totalCount, 0),
    kpi: stats.kpi,
    chain: chain
      .reverse()
      .map((c): ChainEntry => ({ id: c.id.toString(), label: ACTION_LABEL[c.action] ?? "Catatan sistem", hash: c.hash, prev: c.prevHash, at: c.at.toISOString() })),
  };
}

export type MarketOverview = Awaited<ReturnType<typeof marketOverview>>;
export type { StorePin };

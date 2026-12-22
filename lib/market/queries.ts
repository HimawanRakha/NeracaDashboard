/** Bacaan untuk halaman pasar. Semua hasil sudah berupa data polos agar bisa dikirim ke komponen klien. */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { photoSrc } from "../photos";
import { SELLABLE } from "./orders";
import { distanceKm, lineTotal, type CvTop } from "./catalog";

export type GeoPoint = { lat: number; lng: number };

/** Titik acuan jarak: unit pembeli yang masuk. Tanpa itu, jarak tidak ditampilkan. */
export async function buyerOrigin(unitId: string | null | undefined): Promise<(GeoPoint & { name: string }) | null> {
  if (!unitId) return null;
  const u = await prisma.unit.findUnique({ where: { id: unitId }, select: { lat: true, lng: true, name: true, type: true } });
  if (!u || u.lat === null || u.lng === null || (u.type !== "PENGEPUL" && u.type !== "RECYCLER")) return null;
  return { lat: Number(u.lat), lng: Number(u.lng), name: u.name };
}

const listingInclude = {
  photo: { select: { id: true, path: true, cvTop: true, modelVersion: true } },
  currentUnit: { select: { code: true, name: true, region: true, lat: true, lng: true, type: true } },
  initialReading: { select: { stationId: true, seq: true, measuredAt: true, receivedAt: true } },
} satisfies Prisma.BatchInclude;

type ListingRow = Prisma.BatchGetPayload<{ include: typeof listingInclude }>;

export type Listing = {
  qr: string;
  category: string;
  grade: string;
  weightG: number;
  pricePerKg: number;
  total: number;
  photo: string | null;
  cvTop: CvTop;
  cvModel: string | null;
  saleState: string;
  listedAt: string;
  station: string;
  readingSeq: number;
  weighedAt: string;
  store: { code: string; name: string; region: string; type: string; lat: number | null; lng: number | null };
  distanceKm: number | null;
};

function toListing(b: ListingRow, origin: GeoPoint | null): Listing {
  const lat = b.currentUnit.lat === null ? null : Number(b.currentUnit.lat);
  const lng = b.currentUnit.lng === null ? null : Number(b.currentUnit.lng);
  return {
    qr: b.qrCode,
    category: b.categoryCode,
    grade: b.grade,
    weightG: b.initialWeightG,
    pricePerKg: b.priceRpPerKg ?? 0,
    total: lineTotal(b.initialWeightG, b.priceRpPerKg ?? 0),
    photo: photoSrc(b.photo),
    cvTop: (b.photo?.cvTop as CvTop) ?? null,
    cvModel: b.photo?.modelVersion ?? null,
    saleState: b.saleState ?? "TERSEDIA",
    listedAt: (b.listedAt ?? b.createdAt).toISOString(),
    station: b.initialReading.stationId,
    readingSeq: b.initialReading.seq,
    weighedAt: (b.initialReading.measuredAt ?? b.initialReading.receivedAt).toISOString(),
    store: { code: b.currentUnit.code, name: b.currentUnit.name, region: b.currentUnit.region, type: b.currentUnit.type, lat, lng },
    distanceKm: origin && lat !== null && lng !== null ? distanceKm(origin, { lat, lng }) : null,
  };
}

export type ListingFilter = { q?: string; material?: string; grade?: string; sort?: string; store?: string };

export async function listings(filter: ListingFilter, origin: GeoPoint | null): Promise<Listing[]> {
  const q = filter.q?.trim();
  const where: Prisma.BatchWhereInput = {
    ...SELLABLE,
    ...(filter.material ? { categoryCode: filter.material } : {}),
    ...(filter.grade ? { grade: filter.grade as "A" | "B" | "C" } : {}),
    ...(filter.store ? { currentUnit: { ...(SELLABLE.currentUnit as object), code: filter.store } } : {}),
    ...(q
      ? {
          OR: [
            { currentUnit: { name: { contains: q, mode: "insensitive" } } },
            { currentUnit: { region: { contains: q, mode: "insensitive" } } },
            { category: { name: { contains: q, mode: "insensitive" } } },
            { category: { localTerm: { contains: q, mode: "insensitive" } } },
            { qrCode: { contains: q.toUpperCase() } },
          ],
        }
      : {}),
  };
  const rows = await prisma.batch.findMany({ where, include: listingInclude, orderBy: { listedAt: "desc" }, take: 200 });
  const list = rows.map((r) => toListing(r, origin));
  switch (filter.sort) {
    case "murah":
      return list.sort((a, b) => a.pricePerKg - b.pricePerKg);
    case "berat":
      return list.sort((a, b) => b.weightG - a.weightG);
    case "dekat":
      return origin ? list.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9)) : list;
    default:
      return list;
  }
}

/** Cocokkan teks pencarian bebas dengan nama material dalam bahasa sehari-hari. */
export function materialFromQuery(q: string | undefined): string | undefined {
  if (!q) return undefined;
  const s = q.toLowerCase();
  if (/bening|putih|air mineral/.test(s)) return "PET_BENING";
  if (/warna|hijau/.test(s)) return "PET_BERWARNA";
  if (/hdpe|jeriken|jerigen|keras|krat|tutup/.test(s)) return "HDPE";
  if (/kardus|kertas|koran|dus/.test(s)) return "KARDUS_KERTAS";
  if (/kaleng|logam|besi|alumin/.test(s)) return "LOGAM";
  if (/campur|kresek|sachet/.test(s)) return "LAINNYA";
  return undefined;
}

export async function listingDetail(qr: string, origin: GeoPoint | null) {
  const b = await prisma.batch.findUnique({
    where: { qrCode: qr },
    include: { ...listingInclude, currentUnit: { select: { code: true, name: true, region: true, lat: true, lng: true, type: true, address: true, openHours: true, photoUrl: true, isTest: true } } },
  });
  if (!b || b.saleState === null || b.testRunId || b.currentUnit.isTest) return null;
  const base = toListing(b as ListingRow, origin);
  return { ...base, store: { ...base.store, address: b.currentUnit.address, openHours: b.currentUnit.openHours, photoUrl: b.currentUnit.photoUrl } };
}

export type StoreStock = { code: string; weightG: number; count: number; minPrice: number; maxPrice: number };

export type StorePin = {
  code: string;
  name: string;
  type: string;
  region: string;
  address: string | null;
  openHours: string | null;
  photoUrl: string | null;
  lat: number;
  lng: number;
  stock: StoreStock[];
  totalG: number;
  totalCount: number;
  soldG30: number;
};

/** Semua TPS dan bank sampah di peta beserta stok siap jual per material. */
export async function storesForMap(): Promise<StorePin[]> {
  const units = await prisma.unit.findMany({
    where: { isTest: false, type: { in: ["BANK_SAMPAH", "TPS3R"] }, lat: { not: null }, lng: { not: null } },
    orderBy: { name: "asc" },
  });
  const groups = await prisma.batch.groupBy({
    by: ["currentUnitId", "categoryCode"],
    where: SELLABLE,
    _sum: { initialWeightG: true },
    _count: { _all: true },
    _min: { priceRpPerKg: true },
    _max: { priceRpPerKg: true },
  });
  const since = new Date(Date.now() - 30 * 86_400_000);
  const sold = await prisma.orderItem.findMany({
    where: { order: { status: "SELESAI", completedAt: { gte: since } } },
    select: { finalWeightG: true, order: { select: { sellerUnitId: true } } },
  });
  const soldBy = new Map<string, number>();
  for (const s of sold) soldBy.set(s.order.sellerUnitId, (soldBy.get(s.order.sellerUnitId) ?? 0) + (s.finalWeightG ?? 0));

  return units.map((u) => {
    const stock = groups
      .filter((g) => g.currentUnitId === u.id)
      .map((g) => ({ code: g.categoryCode, weightG: g._sum.initialWeightG ?? 0, count: g._count._all, minPrice: g._min.priceRpPerKg ?? 0, maxPrice: g._max.priceRpPerKg ?? 0 }))
      .sort((a, b) => b.weightG - a.weightG);
    return {
      code: u.code,
      name: u.name,
      type: u.type,
      region: u.region,
      address: u.address,
      openHours: u.openHours,
      photoUrl: u.photoUrl,
      lat: Number(u.lat),
      lng: Number(u.lng),
      stock,
      totalG: stock.reduce((s, x) => s + x.weightG, 0),
      totalCount: stock.reduce((s, x) => s + x.count, 0),
      soldG30: soldBy.get(u.id) ?? 0,
    };
  });
}

export async function storeByCode(code: string) {
  const u = await prisma.unit.findUnique({ where: { code } });
  if (!u || u.isTest || (u.type !== "BANK_SAMPAH" && u.type !== "TPS3R")) return null;
  const weighed30 = await prisma.reading.count({ where: { station: { unitId: u.id }, receivedAt: { gte: new Date(Date.now() - 30 * 86_400_000) }, usedBy: { not: null } } });
  const station = await prisma.station.findFirst({ where: { unitId: u.id }, select: { id: true, lastSeenAt: true } });
  return { ...u, lat: u.lat === null ? null : Number(u.lat), lng: u.lng === null ? null : Number(u.lng), weighed30, station };
}

// ── Keranjang dan pesanan pembeli ───────────────────────────────────────

export async function cartCount(userId: string) {
  return prisma.cartItem.count({ where: { userId } });
}

export async function cartFor(userId: string, origin: GeoPoint | null) {
  const rows = await prisma.cartItem.findMany({ where: { userId }, include: { batch: { include: listingInclude } }, orderBy: { addedAt: "asc" } });
  const available = await prisma.batch.findMany({ where: { id: { in: rows.map((r) => r.batchId) }, ...SELLABLE }, select: { id: true } });
  const ok = new Set(available.map((a) => a.id));
  return rows.map((r) => ({ ...toListing(r.batch, origin), available: ok.has(r.batchId), storeId: r.batch.currentUnitId }));
}

const orderInclude = {
  sellerUnit: { select: { code: true, name: true, region: true, address: true, openHours: true, lat: true, lng: true } },
  buyerUnit: { select: { code: true, name: true, region: true } },
  buyerUser: { select: { name: true } },
  items: { include: { batch: { include: listingInclude } }, orderBy: { id: "asc" } },
} satisfies Prisma.OrderInclude;

export type OrderView = ReturnType<typeof toOrderView>;

function toOrderView(o: Prisma.OrderGetPayload<{ include: typeof orderInclude }>) {
  const items = o.items.map((i) => ({
    id: i.id,
    qr: i.batch.qrCode,
    category: i.batch.categoryCode,
    grade: i.batch.grade,
    photo: photoSrc(i.batch.photo),
    pricePerKg: i.priceRpPerKg,
    listedWeightG: i.listedWeightG,
    finalWeightG: i.finalWeightG,
    weighedAt: i.weighedAt?.toISOString() ?? null,
    estimate: lineTotal(i.listedWeightG, i.priceRpPerKg),
    final: i.finalWeightG === null ? null : lineTotal(i.finalWeightG, i.priceRpPerKg),
    station: i.batch.initialReading.stationId,
  }));
  return {
    code: o.code,
    pickupCode: o.pickupCode,
    status: o.status,
    note: o.note,
    cancelReason: o.cancelReason,
    pickupDate: o.pickupDate?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
    acceptedAt: o.acceptedAt?.toISOString() ?? null,
    completedAt: o.completedAt?.toISOString() ?? null,
    cancelledAt: o.cancelledAt?.toISOString() ?? null,
    seller: { ...o.sellerUnit, lat: o.sellerUnit.lat === null ? null : Number(o.sellerUnit.lat), lng: o.sellerUnit.lng === null ? null : Number(o.sellerUnit.lng) },
    buyer: o.buyerUnit,
    buyerUser: o.buyerUser.name,
    items,
    listedWeightG: items.reduce((s, i) => s + i.listedWeightG, 0),
    finalWeightG: items.every((i) => i.finalWeightG !== null) ? items.reduce((s, i) => s + (i.finalWeightG ?? 0), 0) : null,
    estimate: items.reduce((s, i) => s + i.estimate, 0),
    final: items.every((i) => i.final !== null) ? items.reduce((s, i) => s + (i.final ?? 0), 0) : null,
  };
}

export async function ordersForBuyer(buyerUnitId: string) {
  const rows = await prisma.order.findMany({ where: { buyerUnitId }, include: orderInclude, orderBy: { createdAt: "desc" }, take: 100 });
  return rows.map(toOrderView);
}

export async function orderForBuyer(code: string, buyerUnitId: string) {
  const o = await prisma.order.findUnique({ where: { code }, include: orderInclude });
  if (!o || o.buyerUnitId !== buyerUnitId) return null;
  return toOrderView(o);
}

export async function ordersForSeller(sellerUnitId: string) {
  const rows = await prisma.order.findMany({ where: { sellerUnitId }, include: orderInclude, orderBy: { createdAt: "desc" }, take: 100 });
  return rows.map(toOrderView);
}

export async function orderForSeller(code: string, sellerUnitId: string) {
  const o = await prisma.order.findUnique({ where: { code }, include: orderInclude });
  if (!o || o.sellerUnitId !== sellerUnitId) return null;
  return toOrderView(o);
}

/** Stok toko untuk halaman kasir: semua barang yang pernah dipasang, terbaru dulu. */
export async function sellerStock(unitId: string) {
  const rows = await prisma.batch.findMany({
    where: { originUnitId: unitId, saleState: { not: null }, testRunId: null },
    include: listingInclude,
    orderBy: { listedAt: "desc" },
    take: 200,
  });
  return rows.map((r) => toListing(r, null));
}

/** Toleransi selisih timbang per material (basis poin) pada versi aturan aktif. */
export async function tolerances(): Promise<Record<string, number>> {
  const { activeRuleConfig } = await import("../rules/config");
  const cfg = await activeRuleConfig();
  const cats = await prisma.materialCategory.findMany({ select: { code: true, toleranceBp: true } });
  return Object.fromEntries(cats.map((c) => [c.code, cfg.params.toleranceBp?.[c.code] ?? c.toleranceBp]));
}

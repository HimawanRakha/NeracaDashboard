import { prisma } from "./db";
import { forecastWeekly, type Forecast } from "./forecast";
import { material, MATERIALS, type MaterialCode } from "./materials";
import { reliabilityMap, reliabilityScore, EMPTY_STATS } from "./reliability";
import type { Candidate, Tier } from "./recommend";
import type { Share } from "./opname";
import { activeRules } from "./rules";

export type Offer = {
  id: string;
  sellerId: string;
  sellerCode: string;
  sellerName: string;
  sellerType: string;
  district: string;
  lat: number;
  lng: number;
  verified: boolean;
  openHours: string | null;
  materialCode: MaterialCode;
  freeG: number;
  priceRp: number;
  minOrderG: number;
  tier: Tier | null;
  cleanPct: number | null;
  moisturePct: number | null;
  brands: Share[];
  colors: Share[];
  qualityAt: string | null;
  reliability: number;
  scaleShare: number;
  weeklyG: number;
};

/** Perkiraan masuk per pemasok dan jenis, dari setoran beberapa minggu terakhir. */
export async function forecastMap(unitIds: string[], days: number): Promise<Map<string, Forecast>> {
  if (!unitIds.length) return new Map();
  const weeks = Math.max(2, Math.floor(days / 7));
  const since = new Date(Date.now() - weeks * 7 * 86_400_000);
  const rows = await prisma.$queryRaw<{ unitId: string; materialCode: string; ago: number; g: bigint }[]>`
    SELECT "unitId", "materialCode", LEAST(${weeks - 1}, FLOOR(EXTRACT(EPOCH FROM ((now() AT TIME ZONE 'UTC') - at)) / 604800))::int AS ago, SUM("deltaG")::bigint AS g
    FROM "StockMove" WHERE kind IN ('SETORAN', 'KOREKSI', 'TERIMA') AND at >= ${since} AND "unitId" = ANY(${unitIds}) GROUP BY 1, 2, 3`;
  const acc = new Map<string, number[]>();
  for (const r of rows) {
    const k = `${r.unitId}|${r.materialCode}`;
    const a = acc.get(k) ?? new Array<number>(weeks).fill(0);
    a[weeks - 1 - Math.max(0, r.ago)] += Number(r.g);
    acc.set(k, a);
  }
  return new Map([...acc].map(([k, v]) => [k, forecastWeekly(v.map((x) => Math.max(0, x)))]));
}

export async function offers(filter: { materialCode?: string | null; sellerId?: string; includeEmpty?: boolean } = {}): Promise<Offer[]> {
  const rows = await prisma.stock.findMany({
    where: { listed: true, sellPriceRp: { gt: 0 }, unit: { status: "AKTIF", type: { in: ["BANK_SAMPAH", "TPS3R", "PENGEPUL"] } }, ...(filter.materialCode ? { materialCode: filter.materialCode } : {}), ...(filter.sellerId ? { unitId: filter.sellerId } : {}) },
    include: { unit: true },
  });
  const ids = [...new Set(rows.map((r) => r.unitId))];
  const rules = await activeRules();
  const [rel, fc] = await Promise.all([reliabilityMap(ids), forecastMap(ids, rules.forecastDays)]);
  return rows
    .map((s) => {
      const r = rel.get(s.unitId) ?? reliabilityScore(EMPTY_STATS);
      return {
        id: s.id, sellerId: s.unitId, sellerCode: s.unit.code, sellerName: s.unit.name, sellerType: s.unit.type, district: s.unit.district, lat: s.unit.lat, lng: s.unit.lng, verified: Boolean(s.unit.verifiedAt), openHours: s.unit.openHours,
        materialCode: s.materialCode as MaterialCode, freeG: s.stockG - s.reservedG, priceRp: s.sellPriceRp!, minOrderG: s.minOrderG, tier: s.tier, cleanPct: s.cleanPct, moisturePct: s.moisturePct, brands: (s.brands as Share[] | null) ?? [], colors: (s.colors as Share[] | null) ?? [], qualityAt: s.qualityAt?.toISOString() ?? null,
        reliability: r.score, scaleShare: r.scaleShare, weeklyG: fc.get(`${s.unitId}|${s.materialCode}`)?.weeklyG ?? 0,
      };
    })
    .filter((o) => filter.includeEmpty || o.freeG >= 1000)
    .sort((a, b) => b.freeG - a.freeG);
}

export const toCandidate = (o: Offer): Candidate => ({ id: o.sellerId, code: o.sellerCode, name: o.sellerName, type: o.sellerType, district: o.district, lat: o.lat, lng: o.lng, priceRp: o.priceRp, freeG: o.freeG, minOrderG: o.minOrderG, tier: o.tier, cleanPct: o.cleanPct, moisturePct: o.moisturePct, reliability: o.reliability, scaleShare: o.scaleShare, weeklyG: o.weeklyG });

export type TypeSummary = { code: MaterialCode; totalG: number; priceFromRp: number | null; priceToRp: number | null; suppliers: number };
export function typeSummary(list: Offer[]): TypeSummary[] {
  return MATERIALS.map((m) => {
    const o = list.filter((x) => x.materialCode === m.code);
    const p = o.map((x) => x.priceRp);
    return { code: m.code, totalG: o.reduce((a, x) => a + x.freeG, 0), priceFromRp: p.length ? Math.min(...p) : null, priceToRp: p.length ? Math.max(...p) : null, suppliers: new Set(o.map((x) => x.sellerId)).size };
  });
}

/** Rentang harga dari transaksi selesai 90 hari terakhir; bila masih sedikit, dipakai harga acuan. */
export type PriceRange = { code: MaterialCode; lowRp: number; midRp: number; highRp: number; deals: number; basis: "transaksi" | "acuan" };
export async function priceRanges(): Promise<PriceRange[]> {
  const since = new Date(Date.now() - 90 * 86_400_000);
  const rows = await prisma.$queryRaw<{ code: string; low: number; mid: number; high: number; n: number }[]>`
    SELECT i."materialCode" AS code, percentile_cont(0.1) WITHIN GROUP (ORDER BY i."priceRp") AS low, percentile_cont(0.5) WITHIN GROUP (ORDER BY i."priceRp") AS mid,
           percentile_cont(0.9) WITHIN GROUP (ORDER BY i."priceRp") AS high, COUNT(*)::int AS n
    FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId" JOIN "Unit" u ON u.id = o."sellerId"
    WHERE o.status = 'SELESAI' AND o."closedAt" >= ${since} AND u.type IN ('BANK_SAMPAH', 'TPS3R') GROUP BY 1`;
  const refs = new Map((await prisma.material.findMany()).map((m) => [m.code, m.refPriceRp]));
  const round = (x: number) => Math.round(x / 50) * 50;
  return MATERIALS.map((m) => {
    const r = rows.find((x) => x.code === m.code);
    if (r && r.n >= 5) return { code: m.code, lowRp: round(r.low), midRp: round(r.mid), highRp: round(r.high), deals: r.n, basis: "transaksi" as const };
    const ref = refs.get(m.code) ?? m.refPriceRp;
    return { code: m.code, lowRp: round(ref * 0.85), midRp: ref, highRp: round(ref * 1.15), deals: r?.n ?? 0, basis: "acuan" as const };
  });
}

/** `withPhotos` hanya untuk pengguna yang sudah masuk; foto sampel tidak ditampilkan ke umum. */
export async function sellerProfile(code: string, withPhotos = false) {
  const unit = await prisma.unit.findFirst({ where: { code, status: "AKTIF", type: { in: ["BANK_SAMPAH", "TPS3R", "PENGEPUL"] } } });
  if (!unit) return null;
  const since = new Date(Date.now() - 180 * 86_400_000);
  const [list, rel, months, ships, checks, photos] = await Promise.all([
    offers({ sellerId: unit.id, includeEmpty: true }),
    reliabilityMap([unit.id]),
    prisma.$queryRaw<{ m: string; g: bigint }[]>`SELECT to_char(at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS m, SUM("deltaG")::bigint AS g FROM "StockMove" WHERE "unitId" = ${unit.id} AND kind IN ('SETORAN', 'KOREKSI', 'TERIMA') AND at >= ${since} GROUP BY 1 ORDER BY 1`,
    prisma.shipment.findMany({ where: { status: "DITERIMA", order: { sellerId: unit.id } }, orderBy: { receivedAt: "desc" }, take: 6, include: { items: true, order: { select: { buyer: { select: { name: true, district: true } } } } } }),
    prisma.qualityCheck.findMany({ where: { unitId: unit.id, status: "SELESAI" }, orderBy: { finishedAt: "desc" }, take: 6, select: { id: true, materialCode: true, tier: true, cleanPct: true, moisturePct: true, engine: true, finishedAt: true } }),
    withPhotos ? prisma.photo.findMany({ where: { unitId: unit.id, check: { status: "SELESAI" } }, orderBy: { at: "desc" }, take: 40, select: { id: true, check: { select: { materialCode: true } } } }) : [],
  ]);
  const latest: Record<string, string> = {};
  for (const p of photos) latest[p.check!.materialCode] ??= p.id;
  return {
    unit: { id: unit.id, code: unit.code, name: unit.name, type: unit.type, district: unit.district, address: unit.address, lat: unit.lat, lng: unit.lng, openHours: unit.openHours, about: unit.about, verifiedAt: unit.verifiedAt, isSample: unit.isSample, createdAt: unit.createdAt },
    offers: list, reliability: rel.get(unit.id)!, months: months.map((m) => ({ month: m.m, grams: Number(m.g) })),
    shipments: ships.map((s) => ({ code: s.code, receivedAt: s.receivedAt!, buyer: s.order.buyer, items: s.items.map((i) => ({ materialCode: i.materialCode, name: material(i.materialCode).short, sentG: i.sentG!, receivedG: i.receivedG!, gapBp: i.gapBp!, flagged: i.flagged })) })),
    checks, photos: latest,
  };
}
export type SellerProfile = NonNullable<Awaited<ReturnType<typeof sellerProfile>>>;

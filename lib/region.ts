import { prisma, Prisma } from "./db";
import { MATERIALS, type MaterialCode } from "./materials";
import { monthRange, recentMonths } from "./period";
import { reliabilityMap } from "./reliability";

/** Data dasbor pemerintah: dihitung dari catatan setoran, stok, dan resi. Tidak memuat data nasabah. */
export type RegionFilter = { months: string[]; district?: string | null; materialCode?: string | null };

const WIB = Prisma.sql`AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta'`;
const range = (f: RegionFilter) => ({ start: monthRange(f.months[0]).start, end: monthRange(f.months[f.months.length - 1]).end });
const num = (x: bigint | number | null | undefined) => Number(x ?? 0);
const inDistrict = (f: RegionFilter) => (f.district ? Prisma.sql`AND u.district = ${f.district}` : Prisma.empty);
const inMaterial = (f: RegionFilter, col: string) => (f.materialCode ? Prisma.sql`AND ${Prisma.raw(col)} = ${f.materialCode}` : Prisma.empty);

export type MonthRow = { month: string; code: MaterialCode; source: string; grams: number; scaleG: number };

export async function depositsByMonth(f: RegionFilter): Promise<MonthRow[]> {
  const { start, end } = range(f);
  const rows = await prisma.$queryRaw<{ month: string; code: MaterialCode; source: string; g: bigint; s: bigint }[]>`
    SELECT to_char(d.at ${WIB}, 'YYYY-MM') AS month, l."materialCode" AS code, d.source::text AS source, SUM(l."weightG")::bigint AS g, SUM(CASE WHEN l."weightSource" = 'TIMBANGAN' THEN l."weightG" ELSE 0 END)::bigint AS s
    FROM "DepositLine" l JOIN "Deposit" d ON d.id = l."depositId" JOIN "Unit" u ON u.id = d."unitId"
    WHERE d."voidedAt" IS NULL AND d.source <> 'BELI_LUAR' AND d.at >= ${start} AND d.at < ${end} ${inDistrict(f)} ${inMaterial(f, 'l."materialCode"')}
    GROUP BY 1, 2, 3 ORDER BY 1`;
  return rows.map((r) => ({ month: r.month, code: r.code, source: r.source, grams: num(r.g), scaleG: num(r.s) }));
}

export async function districtTotals(f: RegionFilter) {
  const { start, end } = range(f);
  const rows = await prisma.$queryRaw<{ district: string; g: bigint; s: bigint; units: number }[]>`
    SELECT u.district, SUM(l."weightG")::bigint AS g, SUM(CASE WHEN l."weightSource" = 'TIMBANGAN' THEN l."weightG" ELSE 0 END)::bigint AS s, COUNT(DISTINCT u.id)::int AS units
    FROM "DepositLine" l JOIN "Deposit" d ON d.id = l."depositId" JOIN "Unit" u ON u.id = d."unitId"
    WHERE d."voidedAt" IS NULL AND d.source <> 'BELI_LUAR' AND d.at >= ${start} AND d.at < ${end} ${inMaterial(f, 'l."materialCode"')}
    GROUP BY 1 ORDER BY 2 DESC`;
  return rows.map((r) => ({ district: r.district, grams: num(r.g), scaleShare: num(r.g) ? num(r.s) / num(r.g) : 0, units: r.units }));
}

/** Material yang benar-benar terkirim, per pasangan pengirim dan penerima. */
export async function flows(f: RegionFilter) {
  const { start, end } = range(f);
  const rows = await prisma.$queryRaw<{ from: string; to: string; code: MaterialCode; g: bigint; n: number; rp: bigint }[]>`
    SELECT o."sellerId" AS "from", o."buyerId" AS "to", i."materialCode" AS code, SUM(COALESCE(i."receivedG", i."sentG"))::bigint AS g, COUNT(*)::int AS n, SUM(COALESCE(i."receivedG", i."sentG")::numeric * oi."priceRp" / 1000)::bigint AS rp
    FROM "ShipmentItem" i JOIN "Shipment" s ON s.id = i."shipmentId" JOIN "Order" o ON o.id = s."orderId" JOIN "OrderItem" oi ON oi."orderId" = o.id AND oi."materialCode" = i."materialCode" JOIN "Unit" u ON u.id = o."sellerId"
    WHERE i."sentG" IS NOT NULL AND s."sentAt" >= ${start} AND s."sentAt" < ${end} ${inDistrict(f)} ${inMaterial(f, 'i."materialCode"')}
    GROUP BY 1, 2, 3`;
  const ids = [...new Set(rows.flatMap((r) => [r.from, r.to]))];
  const units = await prisma.unit.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, name: true, type: true, district: true, lat: true, lng: true } });
  return { units, links: rows.map((r) => ({ from: r.from, to: r.to, code: r.code, grams: num(r.g), shipments: r.n, valueRp: num(r.rp) })) };
}
export type Flows = Awaited<ReturnType<typeof flows>>;

/** Permintaan dan harga per jenis per bulan, dari pesanan yang masuk. */
/** Hanya pesanan ke bank sampah dan TPS3R, supaya barang yang dijual lagi oleh pengepul tidak terhitung dua kali. */
export async function demand(f: RegionFilter) {
  const { start, end } = range(f);
  const rows = await prisma.$queryRaw<{ month: string; code: MaterialCode; g: bigint; price: number; n: number }[]>`
    SELECT to_char(o."createdAt" ${WIB}, 'YYYY-MM') AS month, i."materialCode" AS code, SUM(i."weightG")::bigint AS g, (SUM(i."weightG"::numeric * i."priceRp") / NULLIF(SUM(i."weightG"), 0))::float AS price, COUNT(*)::int AS n
    FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId" JOIN "Unit" u ON u.id = o."sellerId"
    WHERE o.status NOT IN ('DITOLAK', 'DIBATALKAN') AND u.type <> 'PENGEPUL' AND o."createdAt" >= ${start} AND o."createdAt" < ${end} ${inDistrict(f)} ${inMaterial(f, 'i."materialCode"')}
    GROUP BY 1, 2 ORDER BY 1`;
  return rows.map((r) => ({ month: r.month, code: r.code, grams: num(r.g), priceRp: Math.round(r.price ?? 0), orders: r.n }));
}

/** Stok saat ini per pemasok, dengan nilai keandalan dan porsi berat dari timbangan. */
export async function suppliersNow(f: Partial<RegionFilter> = {}) {
  const units = await prisma.unit.findMany({ where: { type: { in: ["BANK_SAMPAH", "TPS3R", "PENGEPUL"] }, ...(f.district ? { district: f.district } : {}) }, include: { stocks: true, stations: { select: { id: true, lastSeenAt: true, active: true } } }, orderBy: { name: "asc" } });
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [rel, last, month] = await Promise.all([
    reliabilityMap(units.map((u) => u.id)),
    prisma.deposit.groupBy({ by: ["unitId"], where: { voidedAt: null }, _max: { at: true } }),
    prisma.stockMove.groupBy({ by: ["unitId"], where: { kind: { in: ["SETORAN", "KOREKSI"] }, at: { gte: since } }, _sum: { deltaG: true } }),
  ]);
  return units.map((u) => {
    const r = rel.get(u.id)!;
    return {
      id: u.id, code: u.code, name: u.name, type: u.type, status: u.status, district: u.district, lat: u.lat, lng: u.lng, verified: Boolean(u.verifiedAt), stations: u.stations.length,
      stockG: u.stocks.reduce((a, s) => a + s.stockG, 0), monthG: month.find((m) => m.unitId === u.id)?._sum.deltaG ?? 0, reliability: r.score, parts: r.parts, scaleShare: r.scaleShare, shipments: r.shipments, lastDepositAt: last.find((d) => d.unitId === u.id)?._max.at ?? null,
      stocks: u.stocks.filter((s) => s.stockG > 0).map((s) => ({ code: s.materialCode as MaterialCode, grams: s.stockG, tier: s.tier, cleanPct: s.cleanPct, moisturePct: s.moisturePct })),
    };
  });
}
export type SupplierNow = Awaited<ReturnType<typeof suppliersNow>>[number];

/** Barang yang dibeli pengepul di luar CycleSale; asalnya hanya berupa label. */
export async function outsideBought(f: RegionFilter) {
  const { start, end } = range(f);
  const rows = await prisma.$queryRaw<{ unit: string; code: MaterialCode; g: bigint }[]>`
    SELECT d."unitId" AS unit, l."materialCode" AS code, SUM(l."weightG")::bigint AS g FROM "DepositLine" l JOIN "Deposit" d ON d.id = l."depositId" JOIN "Unit" u ON u.id = d."unitId"
    WHERE d."voidedAt" IS NULL AND d.source = 'BELI_LUAR' AND d.at >= ${start} AND d.at < ${end} ${inDistrict(f)} ${inMaterial(f, 'l."materialCode"')} GROUP BY 1, 2`;
  return rows.map((r) => ({ unit: r.unit, code: r.code, grams: num(r.g) }));
}

/** Perubahan berat setoran dibanding rentang sebelumnya dengan jumlah hari yang sama. Null bila catatannya belum sepanjang itu. */
export async function depositChange(f: RegionFilter): Promise<number | null> {
  const { start, end } = range(f);
  const now = new Date(Math.min(Date.now(), end.getTime()));
  const before = recentMonths(f.months.length * 2, new Date(end.getTime() - 86_400_000)).slice(0, f.months.length);
  const from = monthRange(before[0]).start, to = new Date(Math.min(start.getTime(), from.getTime() + (now.getTime() - start.getTime())));
  const first = await prisma.deposit.findFirst({ orderBy: { at: "asc" }, select: { at: true } });
  if (!first || first.at > from) return null;
  const sum = async (a: Date, b: Date) => num((await prisma.$queryRaw<{ g: bigint | null }[]>`
    SELECT SUM(l."weightG")::bigint AS g FROM "DepositLine" l JOIN "Deposit" d ON d.id = l."depositId" JOIN "Unit" u ON u.id = d."unitId"
    WHERE d."voidedAt" IS NULL AND d.source <> 'BELI_LUAR' AND d.at >= ${a} AND d.at < ${b} ${inDistrict(f)} ${inMaterial(f, 'l."materialCode"')}`)[0]?.g);
  const [a, b] = await Promise.all([sum(start, now), sum(from, to)]);
  return b ? (a - b) / b : null;
}

export async function gapReport(f: RegionFilter) {
  const { start, end } = range(f);
  const [rows, flags, tol] = await Promise.all([
    prisma.shipmentItem.findMany({
      where: { gapBp: { not: null }, ...(f.materialCode ? { materialCode: f.materialCode } : {}), shipment: { receivedAt: { gte: start, lt: end }, ...(f.district ? { order: { seller: { district: f.district } } } : {}) } },
      select: { materialCode: true, gapBp: true, sentG: true, receivedG: true, flagged: true, shipment: { select: { code: true, receivedAt: true, order: { select: { seller: { select: { name: true, district: true } }, buyer: { select: { name: true } } } } } } },
      orderBy: { shipment: { receivedAt: "desc" } },
    }),
    prisma.flag.findMany({ where: { createdAt: { gte: start, lt: end }, ...(f.materialCode ? { materialCode: f.materialCode } : {}), ...(f.district ? { unit: { district: f.district } } : {}) }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], include: { unit: { select: { name: true, code: true, district: true } }, shipmentItem: { select: { shipment: { select: { code: true } } } } } }),
    prisma.material.findMany({ select: { code: true, toleranceBp: true } }),
  ]);
  return {
    points: rows.map((r) => ({ resi: r.shipment.code, at: r.shipment.receivedAt!, code: r.materialCode as MaterialCode, gapBp: r.gapBp!, sentG: r.sentG!, receivedG: r.receivedG!, flagged: r.flagged, seller: r.shipment.order.seller.name, district: r.shipment.order.seller.district, buyer: r.shipment.order.buyer.name })),
    flags: flags.map((x) => ({ id: x.id, kind: x.kind, status: x.status, message: x.message, valueBp: x.valueBp, limitBp: x.limitBp, note: x.note, createdAt: x.createdAt, handledAt: x.handledAt, unit: x.unit, resi: x.shipmentItem?.shipment.code ?? null, code: x.materialCode })),
    tolerance: Object.fromEntries(tol.map((t) => [t.code, t.toleranceBp])) as Record<string, number>,
  };
}
export type GapReport = Awaited<ReturnType<typeof gapReport>>;

export function lastMonths(n: number): string[] {
  return recentMonths(n);
}

/** Ringkasan untuk halaman publik "Data daerah" dan beranda dasbor. */
export async function regionSummary(f: RegionFilter) {
  const [dep, districts, fl, dem, sup, gaps] = await Promise.all([depositsByMonth(f), districtTotals(f), flows(f), demand(f), suppliersNow(f), gapReport(f)]);
  const total = dep.reduce((a, d) => a + d.grams, 0);
  const scale = dep.reduce((a, d) => a + d.scaleG, 0);
  // Barang yang dijual lagi melewati dua resi; yang dihitung sampai ke pabrik hanya kiriman ke recycler.
  const type = new Map(fl.units.map((u) => [u.id, u.type]));
  const toFactory = fl.links.filter((l) => type.get(l.to) === "RECYCLER").reduce((a, l) => a + l.grams, 0);
  const firstHop = fl.links.filter((l) => type.get(l.from) !== "PENGEPUL").reduce((a, l) => a + l.grams, 0);
  return {
    months: f.months, totalG: total, scaleShare: total ? scale / total : 0, soldG: firstHop, factoryG: toFactory, stockG: sup.filter((s) => s.type !== "PENGEPUL").reduce((a, s) => a + s.stockG, 0),
    valueRp: fl.links.filter((l) => type.get(l.from) !== "PENGEPUL").reduce((a, l) => a + l.valueRp, 0), shipments: new Set(gaps.points.map((p) => p.resi)).size, flagged: new Set(gaps.points.filter((p) => p.flagged).map((p) => p.resi)).size,
    openFlags: gaps.flags.filter((x) => x.status !== "SELESAI").length, activeSuppliers: sup.filter((s) => s.type !== "PENGEPUL" && s.monthG > 0).length,
    byMonth: dep, districts, demand: dem, byMaterial: MATERIALS.map((m) => ({ code: m.code, grams: dep.filter((d) => d.code === m.code).reduce((a, d) => a + d.grams, 0) })),
  };
}
export type RegionSummary = Awaited<ReturnType<typeof regionSummary>>;

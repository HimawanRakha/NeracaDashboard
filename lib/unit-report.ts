import { prisma, Prisma } from "./db";
import type { Cell, Table } from "./exports";
import { material, MATERIALS } from "./materials";
import { monthRange, recentMonths } from "./period";
import { DEPOSIT_SOURCE_LABEL, PAY_LABEL } from "./labels";

const WIB = Prisma.sql`AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta'`;
const bounds = (months: string[]) => ({ start: monthRange(months[0]).start, end: monthRange(months[months.length - 1]).end });
const kg = (g: number) => Math.round(g) / 1000;
const stamp = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16).replace("T", " ") : "");

export const REPORT_MONTHS = { "1": 1, "3": 3, "6": 6 } as const;
export const reportMonths = (raw: string | undefined) => recentMonths(REPORT_MONTHS[(raw ?? "3") as keyof typeof REPORT_MONTHS] ?? 3);

/** Laporan satu lembaga: barang masuk, terjual, dan uangnya. */
export async function unitReport(unitId: string, months: string[]) {
  const { start, end } = bounds(months);
  const [inRows, sold, buyers, prices] = await Promise.all([
    prisma.$queryRaw<{ month: string; code: string; g: bigint; rp: bigint; s: bigint }[]>`
      SELECT to_char(d.at ${WIB}, 'YYYY-MM') AS month, l."materialCode" AS code, SUM(l."weightG")::bigint AS g, SUM(l."valueRp")::bigint AS rp, SUM(CASE WHEN l."weightSource" = 'TIMBANGAN' THEN l."weightG" ELSE 0 END)::bigint AS s
      FROM "DepositLine" l JOIN "Deposit" d ON d.id = l."depositId" WHERE d."unitId" = ${unitId} AND d."voidedAt" IS NULL AND d.at >= ${start} AND d.at < ${end} GROUP BY 1, 2`,
    prisma.$queryRaw<{ code: string; g: bigint; rp: bigint; n: number }[]>`
      SELECT si."materialCode" AS code, SUM(si."receivedG")::bigint AS g, SUM(ROUND(si."receivedG"::numeric * oi."priceRp" / 1000))::bigint AS rp, COUNT(DISTINCT o.id)::int AS n
      FROM "ShipmentItem" si JOIN "Shipment" s ON s.id = si."shipmentId" JOIN "Order" o ON o.id = s."orderId" JOIN "OrderItem" oi ON oi."orderId" = o.id AND oi."materialCode" = si."materialCode"
      WHERE o."sellerId" = ${unitId} AND o.status = 'SELESAI' AND o."closedAt" >= ${start} AND o."closedAt" < ${end} GROUP BY 1`,
    prisma.$queryRaw<{ code: string; name: string; type: string; district: string; rp: bigint; n: number }[]>`
      SELECT u.code, u.name, u.type::text AS type, u.district, SUM(o."finalRp")::bigint AS rp, COUNT(*)::int AS n FROM "Order" o JOIN "Unit" u ON u.id = o."buyerId"
      WHERE o."sellerId" = ${unitId} AND o.status = 'SELESAI' AND o."closedAt" >= ${start} AND o."closedAt" < ${end} GROUP BY 1, 2, 3, 4 ORDER BY 5 DESC LIMIT 5`,
    prisma.$queryRaw<{ month: string; code: string; rp: number }[]>`
      SELECT to_char(o."closedAt" ${WIB}, 'YYYY-MM') AS month, i."materialCode" AS code, ROUND(SUM(i."weightG"::numeric * i."priceRp") / NULLIF(SUM(i."weightG"), 0))::int AS rp
      FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId" WHERE o."sellerId" = ${unitId} AND o.status = 'SELESAI' AND o."closedAt" >= ${monthRange(recentMonths(6)[0]).start} GROUP BY 1, 2 ORDER BY 1`,
  ]);
  const inG = inRows.reduce((a, r) => a + Number(r.g), 0);
  return {
    months,
    byMonth: inRows.map((r) => ({ month: r.month, code: r.code, grams: Number(r.g) })),
    inG, paidRp: inRows.reduce((a, r) => a + Number(r.rp), 0), scaleShare: inG ? inRows.reduce((a, r) => a + Number(r.s), 0) / inG : 0,
    soldG: sold.reduce((a, r) => a + Number(r.g), 0), revenueRp: sold.reduce((a, r) => a + Number(r.rp), 0),
    materials: MATERIALS.map((m) => { const s = sold.find((x) => x.code === m.code); return { code: m.code, inG: inRows.filter((r) => r.code === m.code).reduce((a, r) => a + Number(r.g), 0), soldG: Number(s?.g ?? 0), rp: Number(s?.rp ?? 0), prices: prices.filter((p) => p.code === m.code).map((p) => p.rp) }; }).filter((m) => m.inG || m.soldG),
    buyers: buyers.map((b) => ({ ...b, rp: Number(b.rp) })),
  };
}
export type UnitReport = Awaited<ReturnType<typeof unitReport>>;

/** Berkas untuk pembukuan lembaga sendiri. Nasabah ditulis sebagai nomor, tanpa nama dan nomor HP. */
export const UNIT_EXPORTS = {
  async setoran(unitId: string, months: string[]): Promise<Table> {
    const { start, end } = bounds(months);
    const rows = await prisma.depositLine.findMany({ where: { deposit: { unitId, at: { gte: start, lt: end } } }, include: { deposit: { include: { customer: { select: { number: true } } } } }, orderBy: { deposit: { at: "asc" } } });
    return { name: "setoran", head: ["struk", "waktu", "sumber", "nomor_nasabah", "jenis_material", "berat_kg", "sumber_berat", "harga_rp_per_kg", "nilai_rp", "cara_bayar", "dibatalkan"], rows: rows.map((l): Cell[] => [l.deposit.code, stamp(l.deposit.at), DEPOSIT_SOURCE_LABEL[l.deposit.source], l.deposit.customer?.number, material(l.materialCode).name, kg(l.weightG), l.weightSource, l.priceRp, l.valueRp, PAY_LABEL[l.deposit.payMode], l.deposit.voidedAt ? "ya" : "tidak"]) };
  },
  async penjualan(unitId: string, months: string[]): Promise<Table> {
    const { start, end } = bounds(months);
    const rows = await prisma.shipmentItem.findMany({ where: { shipment: { order: { sellerId: unitId, createdAt: { gte: start, lt: end } } } }, include: { shipment: { include: { order: { include: { buyer: { select: { name: true } }, items: true } } } } }, orderBy: { shipment: { createdAt: "asc" } } });
    return { name: "penjualan", head: ["pesanan", "resi", "pembeli", "jenis_material", "dipesan_kg", "dikirim_kg", "diterima_kg", "selisih_persen", "harga_rp_per_kg", "nilai_rp", "dikirim", "diterima"], rows: rows.map((i): Cell[] => { const o = i.shipment.order, price = o.items.find((x) => x.materialCode === i.materialCode)?.priceRp ?? 0; return [o.code, i.shipment.code, o.buyer.name, material(i.materialCode).name, kg(i.orderedG), i.sentG == null ? null : kg(i.sentG), i.receivedG == null ? null : kg(i.receivedG), i.gapBp == null ? null : i.gapBp / 100, price, i.receivedG == null ? null : Math.round((i.receivedG * price) / 1000), stamp(i.shipment.sentAt), stamp(i.shipment.receivedAt)]; }) };
  },
  async stok(unitId: string, months: string[]): Promise<Table> {
    const { start, end } = bounds(months);
    const rows = await prisma.stockMove.findMany({ where: { unitId, at: { gte: start, lt: end } }, orderBy: { id: "asc" } });
    return { name: "pergerakan-stok", head: ["waktu", "jenis_material", "kejadian", "perubahan_kg", "sisa_kg", "sumber_berat", "rujukan", "catatan"], rows: rows.map((m): Cell[] => [stamp(m.at), material(m.materialCode).name, m.kind, kg(m.deltaG), kg(m.balanceG), m.weightSource, m.refCode, m.note]) };
  },
} as const;
export type UnitExport = keyof typeof UNIT_EXPORTS;

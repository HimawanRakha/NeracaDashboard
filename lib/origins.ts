import { prisma, Prisma } from "./db";
import type { Cell, Table } from "./exports";
import { DEPOSIT_SOURCE_LABEL, UNIT_TYPE_LABEL } from "./labels";
import { material, type MaterialCode } from "./materials";
import { monthRange } from "./period";
import type { Party } from "./trace";

type Raw = { root: string; unitId: string; source: string; label: string | null; g: number; s: number };

/** Menelusuri semua barang yang diterima satu pembeli sampai ke lembaga yang pertama mencatat setorannya. */
async function traceReceipts(unitId: string, months: string[], code?: MaterialCode | null) {
  const start = monthRange(months[0]).start, end = monthRange(months[months.length - 1]).end;
  const items = await prisma.shipmentItem.findMany({
    where: { ...(code ? { materialCode: code } : {}), shipment: { status: "DITERIMA", receivedAt: { gte: start, lt: end }, order: { buyerId: unitId } } },
    include: { shipment: { include: { order: { include: { seller: { select: { id: true, code: true, name: true, type: true, district: true } } } } } } },
    orderBy: { shipment: { receivedAt: "desc" } },
  });
  if (!items.length) return { items, shares: new Map<string, (Raw & { part: number })[]>(), units: new Map<string, Party>() };
  const rows = await prisma.$queryRaw<Raw[]>`
    WITH RECURSIVE up AS (
      SELECT u."shipmentItemId" AS root, u."lotId" AS lot, u.grams::float8 AS g, 1 AS depth FROM "LotUse" u WHERE u."shipmentItemId" IN (${Prisma.join(items.map((i) => i.id))})
      UNION ALL
      SELECT up.root, u."lotId", up.g * u.grams / l."initialG", up.depth + 1 FROM up JOIN "StockLot" l ON l.id = up.lot JOIN "LotUse" u ON u."shipmentItemId" = l."parentItemId" WHERE up.depth < 8
    )
    SELECT up.root, l."unitId", COALESCE(d.source::text, 'OPNAME') AS source, d."sourceLabel" AS label, SUM(up.g)::float8 AS g, SUM(CASE WHEN l."weightSource" = 'TIMBANGAN' THEN up.g ELSE 0 END)::float8 AS s
    FROM up JOIN "StockLot" l ON l.id = up.lot AND l."parentItemId" IS NULL LEFT JOIN "DepositLine" dl ON dl.id = l."depositLineId" LEFT JOIN "Deposit" d ON d.id = dl."depositId"
    GROUP BY 1, 2, 3, 4`;
  const total = new Map<string, number>();
  for (const r of rows) total.set(r.root, (total.get(r.root) ?? 0) + r.g);
  const shares = new Map<string, (Raw & { part: number })[]>();
  for (const r of rows) (shares.get(r.root) ?? shares.set(r.root, []).get(r.root)!).push({ ...r, part: r.g / total.get(r.root)! });
  const list = await prisma.unit.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.unitId))] } }, select: { id: true, code: true, name: true, type: true, district: true, lat: true, lng: true } });
  return { items, shares, units: new Map(list.map(({ id, ...u }) => [id, u as Party])) };
}

/** Ringkasan asal material: berat terima dibagi menurut porsi tiap lembaga asal. */
export async function originReport(unitId: string, months: string[], code?: MaterialCode | null) {
  const { items, shares, units } = await traceReceipts(unitId, months, code);
  const by = new Map<string, { unit: Party; source: string; label: string | null; grams: number; scaleG: number }>();
  let totalG = 0, tracedG = 0, scaleG = 0;
  const receipts = new Map<string, { code: string; at: Date; seller: { name: string; type: string; district: string }; items: { code: string; grams: number; gapBp: number | null; flagged: boolean }[]; origins: Set<string> }>();
  for (const i of items) {
    const got = i.receivedG ?? 0, sh = i.shipment;
    totalG += got;
    const rec = receipts.get(sh.id) ?? receipts.set(sh.id, { code: sh.code, at: sh.receivedAt!, seller: sh.order.seller, items: [], origins: new Set() }).get(sh.id)!;
    rec.items.push({ code: i.materialCode, grams: got, gapBp: i.gapBp, flagged: i.flagged });
    for (const s of shares.get(i.id) ?? []) {
      const u = units.get(s.unitId);
      if (!u) continue;
      const g = got * s.part, k = s.g ? s.s / s.g : 0;
      tracedG += g;
      scaleG += g * k;
      rec.origins.add(s.unitId);
      const key = `${s.unitId}|${s.source === "BELI_LUAR" ? s.label : ""}`;
      const o = by.get(key) ?? by.set(key, { unit: u, source: s.source, label: s.source === "BELI_LUAR" ? s.label : null, grams: 0, scaleG: 0 }).get(key)!;
      o.grams += g;
      o.scaleG += g * k;
    }
  }
  const origins = [...by.entries()].map(([key, o]) => ({ key, unit: o.unit, outside: o.source === "BELI_LUAR", label: o.label, grams: Math.round(o.grams), scaleShare: o.grams ? o.scaleG / o.grams : 0 })).sort((a, b) => b.grams - a.grams);
  return {
    totalG, tracedShare: totalG ? tracedG / totalG : 0, scaleShare: tracedG ? scaleG / tracedG : 0, origins,
    unitCount: new Set(origins.map((o) => o.unit.code)).size,
    receipts: [...receipts.values()].map((r) => ({ ...r, origins: r.origins.size })),
  };
}
export type OriginReport = Awaited<ReturnType<typeof originReport>>;

const stamp = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16).replace("T", " ") : "");
const kg = (g: number) => Math.round(g) / 1000;

/** Bukti asal bahan baku, satu baris per resi per lembaga asal. Penyetor perorangan tidak disebut. */
export async function originTable(unitId: string, months: string[], code?: MaterialCode | null): Promise<Table> {
  const { items, shares, units } = await traceReceipts(unitId, months, code);
  const rows: Cell[][] = [];
  for (const i of items) for (const s of (shares.get(i.id) ?? []).sort((a, b) => b.part - a.part)) {
    const u = units.get(s.unitId), got = i.receivedG ?? 0;
    rows.push([i.shipment.code, stamp(i.shipment.receivedAt), i.shipment.order.seller.name, material(i.materialCode).name, kg(got), i.gapBp == null ? null : i.gapBp / 100, u?.name, u ? UNIT_TYPE_LABEL[u.type] : null, u?.district, DEPOSIT_SOURCE_LABEL[s.source] ?? "Koreksi stok", s.label, kg(got * s.part), Math.round((s.g ? s.s / s.g : 0) * 100)]);
  }
  return { name: "asal-material", head: ["resi", "diterima", "pemasok", "jenis_material", "berat_terima_kg", "selisih_persen", "lembaga_asal", "jenis_lembaga_asal", "kecamatan_asal", "sumber_setoran", "keterangan_sumber", "berat_dari_asal_kg", "persen_timbangan_terhubung"], rows };
}

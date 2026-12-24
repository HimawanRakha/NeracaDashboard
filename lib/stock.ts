import type { DepositLine, Opname, ShipmentItem, StockMoveKind, WeightSource } from "@prisma/client";
import type { Tx } from "./db";
import { Errors } from "./errors";
import { kg } from "./format";
import { material } from "./materials";

/**
 * Neraca stok. Semua perubahan stok lewat berkas ini supaya tiga angka selalu cocok:
 * Stock.stockG, saldo terakhir StockMove, dan jumlah sisa StockLot.
 */
export type StockRow = { id: string; stockG: number; reservedG: number };

/** Mengunci baris stok (dibuat bila belum ada) sampai transaksi selesai. */
export async function lockStock(tx: Tx, unitId: string, materialCode: string): Promise<StockRow> {
  await tx.stock.upsert({ where: { unitId_materialCode: { unitId, materialCode } }, create: { unitId, materialCode }, update: {} });
  const [row] = await tx.$queryRaw<StockRow[]>`SELECT id, "stockG", "reservedG" FROM "Stock" WHERE "unitId" = ${unitId} AND "materialCode" = ${materialCode} FOR UPDATE`;
  return row;
}

type MoveMeta = { refType: "DEPOSIT" | "SHIPMENT" | "OPNAME" | "IMPORT"; refId: string; refCode?: string | null; note?: string | null; actorId: string; at?: Date };

async function writeMove(tx: Tx, unitId: string, materialCode: string, kind: StockMoveKind, deltaG: number, balanceG: number, weightSource: WeightSource, m: MoveMeta) {
  await tx.stockMove.create({ data: { unitId, materialCode, kind, deltaG, balanceG, weightSource, refType: m.refType, refId: m.refId, refCode: m.refCode ?? null, note: m.note ?? null, actorId: m.actorId, at: m.at ?? new Date() } });
}

/** Barang masuk: menambah stok dan membuka satu lot baru. */
export async function stockIn(tx: Tx, p: { unitId: string; materialCode: string; grams: number; weightSource: WeightSource; kind: "SETORAN" | "TERIMA" | "OPNAME"; depositLine?: Pick<DepositLine, "id">; parentItem?: Pick<ShipmentItem, "id">; meta: MoveMeta }) {
  const s = await lockStock(tx, p.unitId, p.materialCode);
  const balance = s.stockG + p.grams;
  await tx.stock.update({ where: { id: s.id }, data: { stockG: balance } });
  await writeMove(tx, p.unitId, p.materialCode, p.kind, p.grams, balance, p.weightSource, p.meta);
  await tx.stockLot.create({ data: { unitId: p.unitId, materialCode: p.materialCode, initialG: p.grams, remainingG: p.grams, weightSource: p.weightSource, depositLineId: p.depositLine?.id ?? null, parentItemId: p.parentItem?.id ?? null, at: p.meta.at ?? new Date() } });
  return balance;
}

/** Banyak setoran sekaligus dari berkas impor. Hasilnya sama dengan stockIn satu per satu, dengan kueri yang jauh lebih sedikit. */
export async function stockInMany(tx: Tx, p: { unitId: string; weightSource: WeightSource; note: string; actorId: string; lines: { id: string; materialCode: string; grams: number; depositId: string; depositCode: string; at: Date }[] }) {
  const moves = [];
  for (const code of [...new Set(p.lines.map((l) => l.materialCode))].sort()) {
    const s = await lockStock(tx, p.unitId, code);
    let balance = s.stockG;
    for (const l of p.lines) {
      if (l.materialCode !== code) continue;
      balance += l.grams;
      moves.push({ unitId: p.unitId, materialCode: code, kind: "SETORAN" as const, deltaG: l.grams, balanceG: balance, weightSource: p.weightSource, refType: "DEPOSIT", refId: l.depositId, refCode: l.depositCode, note: p.note, actorId: p.actorId, at: l.at });
    }
    await tx.stock.update({ where: { id: s.id }, data: { stockG: balance } });
  }
  await tx.stockMove.createMany({ data: moves });
  await tx.stockLot.createMany({ data: p.lines.map((l) => ({ unitId: p.unitId, materialCode: l.materialCode, initialG: l.grams, remainingG: l.grams, weightSource: p.weightSource, depositLineId: l.id, at: l.at })) });
}

/** Barang keluar: mengurangi stok dan mengambil lot yang masuk paling dulu. */
export async function stockOut(tx: Tx, p: { unitId: string; materialCode: string; grams: number; weightSource: WeightSource; kind: "KIRIM" | "OPNAME"; releaseG?: number; shipmentItem?: Pick<ShipmentItem, "id">; opname?: Pick<Opname, "id">; meta: MoveMeta }) {
  const s = await lockStock(tx, p.unitId, p.materialCode);
  const reserved = Math.max(0, s.reservedG - (p.releaseG ?? 0));
  const balance = s.stockG - p.grams;
  if (balance < 0) throw Errors.conflict("STOK_KURANG", `Stok ${material(p.materialCode).short} tinggal ${kg(s.stockG)} kg, tidak cukup untuk ${kg(p.grams)} kg.`, { stockG: s.stockG });
  // Opname bisa membuat stok lebih kecil dari yang sudah dipesan; pesanan disesuaikan saat pengiriman.
  await tx.stock.update({ where: { id: s.id }, data: { stockG: balance, reservedG: Math.min(reserved, balance) } });
  await writeMove(tx, p.unitId, p.materialCode, p.kind, -p.grams, balance, p.weightSource, p.meta);
  let left = p.grams;
  const lots = await tx.stockLot.findMany({ where: { unitId: p.unitId, materialCode: p.materialCode, remainingG: { gt: 0 } }, orderBy: [{ at: "asc" }, { id: "asc" }], select: { id: true, remainingG: true } });
  for (const lot of lots) {
    if (left <= 0) break;
    const take = Math.min(left, lot.remainingG);
    await tx.stockLot.update({ where: { id: lot.id }, data: { remainingG: { decrement: take } } });
    await tx.lotUse.create({ data: { lotId: lot.id, grams: take, shipmentItemId: p.shipmentItem?.id ?? null, opnameId: p.opname?.id ?? null } });
    left -= take;
  }
  if (left > 0) throw new Error(`Lot ${p.materialCode} unit ${p.unitId} kurang ${left} g dari saldo stok`);
  return balance;
}

/** Membatalkan setoran: hanya bila barangnya masih utuh di gudang. */
export async function stockVoidLot(tx: Tx, p: { depositLineId: string; meta: MoveMeta }) {
  const lot = await tx.stockLot.findUnique({ where: { depositLineId: p.depositLineId } });
  if (!lot) throw Errors.notFound("Stok dari setoran ini");
  const s = await lockStock(tx, lot.unitId, lot.materialCode);
  const fresh = await tx.stockLot.findUniqueOrThrow({ where: { id: lot.id } });
  const m = material(lot.materialCode).short;
  if (fresh.remainingG !== fresh.initialG) throw Errors.conflict("SETORAN_TERPAKAI", `${m} dari setoran ini sudah ikut terjual. Pakai opname untuk mengoreksi stok.`);
  const balance = s.stockG - fresh.initialG;
  if (balance < s.reservedG) throw Errors.conflict("STOK_DIPESAN", `${m} dari setoran ini sudah dipesan pembeli. Selesaikan atau tolak pesanannya dulu.`);
  await tx.stockLot.update({ where: { id: lot.id }, data: { remainingG: 0 } });
  await tx.stock.update({ where: { id: s.id }, data: { stockG: balance } });
  await writeMove(tx, lot.unitId, lot.materialCode, "KOREKSI", -fresh.initialG, balance, fresh.weightSource, p.meta);
}

/** Membatalkan semua setoran dari satu impor. Satu catatan koreksi per jenis. */
export async function stockVoidMany(tx: Tx, p: { unitId: string; depositLineIds: string[]; weightSource: WeightSource; meta: MoveMeta }) {
  const where = { unitId: p.unitId, depositLineId: { in: p.depositLineIds } };
  const codes = (await tx.stockLot.findMany({ where, distinct: ["materialCode"], select: { materialCode: true } })).map((l) => l.materialCode).sort();
  for (const code of codes) {
    const s = await lockStock(tx, p.unitId, code);
    const lots = await tx.stockLot.findMany({ where: { ...where, materialCode: code }, select: { id: true, initialG: true, remainingG: true } });
    const name = material(code).short;
    if (lots.some((l) => l.remainingG !== l.initialG)) throw Errors.conflict("SETORAN_TERPAKAI", `${name} dari impor ini sudah ikut terjual atau dikoreksi. Pakai opname untuk mengoreksi stok.`);
    const total = lots.reduce((a, l) => a + l.initialG, 0);
    if (s.stockG - total < s.reservedG) throw Errors.conflict("STOK_DIPESAN", `${name} dari impor ini sudah dipesan pembeli. Selesaikan atau tolak pesanannya dulu.`);
    await tx.stockLot.updateMany({ where: { id: { in: lots.map((l) => l.id) } }, data: { remainingG: 0 } });
    await tx.stock.update({ where: { id: s.id }, data: { stockG: s.stockG - total } });
    await writeMove(tx, p.unitId, code, "KOREKSI", -total, s.stockG - total, p.weightSource, p.meta);
  }
}

export async function reserve(tx: Tx, unitId: string, materialCode: string, grams: number) {
  const s = await lockStock(tx, unitId, materialCode);
  const free = s.stockG - s.reservedG;
  if (free < grams) throw Errors.conflict("STOK_KURANG", `Stok ${material(materialCode).short} yang bisa dipesan tinggal ${kg(free)} kg.`, { materialCode, freeG: free });
  await tx.stock.update({ where: { id: s.id }, data: { reservedG: s.reservedG + grams } });
}
export async function release(tx: Tx, unitId: string, materialCode: string, grams: number) {
  if (grams <= 0) return;
  const s = await lockStock(tx, unitId, materialCode);
  await tx.stock.update({ where: { id: s.id }, data: { reservedG: Math.max(0, s.reservedG - grams) } });
}

export type BalanceIssue = { unitId: string; materialCode: string; stockG: number; ledgerG: number; lotsG: number; lastBalanceG: number; reservedG: number; /** Yang seharusnya ditahan: jumlah dari pesanan yang belum dikirim. */ heldG: number };
/** Baris stok yang tidak cocok dengan buku besarnya, atau yang tahanannya tidak cocok dengan pesanannya. Kosong berarti neraca seimbang. */
export async function balanceIssues(tx: Tx): Promise<BalanceIssue[]> {
  const rows = await tx.$queryRaw<{ unitId: string; materialCode: string; stockG: number; ledgerG: bigint; lotsG: bigint; lastBalanceG: number; reservedG: number; heldG: bigint }[]>`
    SELECT s."unitId", s."materialCode", s."stockG", s."reservedG",
      COALESCE((SELECT SUM(i."reservedG") FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId" WHERE o."sellerId" = s."unitId" AND i."materialCode" = s."materialCode" AND o.status IN ('MENUNGGU', 'DISETUJUI')), 0)::bigint AS "heldG",
      COALESCE((SELECT SUM(m."deltaG") FROM "StockMove" m WHERE m."unitId" = s."unitId" AND m."materialCode" = s."materialCode"), 0)::bigint AS "ledgerG",
      COALESCE((SELECT SUM(l."remainingG") FROM "StockLot" l WHERE l."unitId" = s."unitId" AND l."materialCode" = s."materialCode"), 0)::bigint AS "lotsG",
      COALESCE((SELECT m."balanceG" FROM "StockMove" m WHERE m."unitId" = s."unitId" AND m."materialCode" = s."materialCode" ORDER BY m.id DESC LIMIT 1), 0) AS "lastBalanceG"
    FROM "Stock" s`;
  return rows
    .map((r) => ({ ...r, ledgerG: Number(r.ledgerG), lotsG: Number(r.lotsG), heldG: Number(r.heldG) }))
    .filter((r) => r.stockG !== r.ledgerG || r.stockG !== r.lotsG || r.stockG !== r.lastBalanceG || r.reservedG !== r.heldG);
}

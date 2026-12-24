import { z } from "zod";
import { prisma, type Tx } from "./db";
import { withTx, type AuditBuffer } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { AppError, Errors } from "./errors";
import { gapText, kg } from "./format";
import { MATERIAL_CODES, material } from "./materials";
import { fillPreorders } from "./orders";
import { resolveWeight, weightInput } from "./readings";
import { activeRules } from "./rules";
import { lockStock, stockIn, stockOut } from "./stock";

/** Barang yang dikirim boleh sedikit melebihi pesanan karena karung tidak bisa dipotong. */
export const OVER_ORDER = 1.1;

export const sendSchema = z.object({
  items: z.array(z.object({ materialCode: z.enum(MATERIAL_CODES), weight: weightInput })).min(1).max(12),
  vehicle: z.string().trim().max(24).nullish(),
});
export const receiveSchema = z.object({
  items: z.array(z.object({ materialCode: z.enum(MATERIAL_CODES), weight: weightInput, complaint: z.string().trim().min(3).max(240).nullish() })).min(1).max(12),
  /** Diisi saat penerima sudah diberi tahu bahwa beratnya jauh berbeda dan tetap yakin. */
  confirm: z.boolean().optional(),
});
/** Selisih sebesar ini biasanya salah ketik, jadi ditanyakan dulu sebelum dicatat. */
export const ASK_AGAIN_BP = 2_000;

async function lockShipment(tx: Tx, code: string) {
  await tx.$queryRaw`SELECT id FROM "Shipment" WHERE code = ${code} FOR UPDATE`;
  const sh = await tx.shipment.findUnique({ where: { code }, include: { items: { orderBy: { materialCode: "asc" } }, order: { include: { items: true, buyer: true, seller: true } } } });
  if (!sh) throw Errors.notFound("Resi");
  return sh;
}

/** Selisih berat terima terhadap berat kirim, dalam basis poin. Minus berarti berkurang di jalan. */
export function gapBasisPoints(sentG: number, receivedG: number): number {
  return sentG > 0 ? Math.round(((receivedG - sentG) / sentG) * 10_000) : 0;
}
export function overTolerance(gapBp: number, toleranceBp: number): boolean {
  return Math.abs(gapBp) > toleranceBp;
}

export async function sendShipmentTx(tx: Tx, audit: AuditBuffer, user: SessionUser, unitId: string, code: string, input: z.infer<typeof sendSchema>, maxAgeSec: number) {
  const sh = await lockShipment(tx, code);
  if (sh.order.sellerId !== unitId) throw new AppError(403, "BUKAN_KIRIMAN_ANDA", "Resi ini bukan kiriman dari tempat Anda");
  if (sh.status !== "SIAP" || sh.order.status !== "DISETUJUI") throw Errors.conflict("SUDAH_DIKIRIM", sh.order.status === "DIBATALKAN" ? "Pesanan untuk resi ini sudah dibatalkan" : "Resi ini sudah dipindai saat pengiriman");
  const now = new Date();
  for (const it of sh.items) {
    const m = material(it.materialCode);
    const inp = input.items.find((i) => i.materialCode === it.materialCode);
    if (!inp) throw Errors.unprocessable("BERAT_KURANG", `Timbang ${m.short} dulu`);
    const w = await resolveWeight(tx, audit, inp.weight, "KIRIM", { unitId, maxAgeSec, actorId: user.id });
    if (w.weightG > it.orderedG * OVER_ORDER + 500) throw Errors.unprocessable("MELEBIHI_PESANAN", `${m.short} yang dipesan ${kg(it.orderedG, 0)} kg. Berat ${kg(w.weightG, 1)} kg terlalu banyak.`);
    const oi = sh.order.items.find((i) => i.materialCode === it.materialCode)!;
    const s = await lockStock(tx, unitId, it.materialCode);
    const free = s.stockG - s.reservedG + oi.reservedG;
    if (w.weightG > free) throw Errors.conflict("STOK_KURANG", `Stok ${m.short} yang tercatat hanya cukup untuk ${kg(free, 1)} kg. Catat setoran atau opname dulu.`, { freeG: free });
    await stockOut(tx, { unitId, materialCode: it.materialCode, grams: w.weightG, weightSource: w.weightSource, kind: "KIRIM", releaseG: oi.reservedG, shipmentItem: it, meta: { refType: "SHIPMENT", refId: sh.id, refCode: sh.code, actorId: user.id, at: now } });
    await tx.shipmentItem.update({ where: { id: it.id }, data: { sentG: w.weightG, sentSource: w.weightSource, sentReadingId: w.readingId } });
    await tx.orderItem.update({ where: { id: oi.id }, data: { reservedG: 0 } });
  }
  await tx.shipment.update({ where: { id: sh.id }, data: { status: "DIKIRIM", sentAt: now, sentById: user.id, vehicle: input.vehicle || null } });
  await tx.order.update({ where: { id: sh.orderId }, data: { status: "DIKIRIM" } });
  // Sisa tahanan pesanan ini bisa mengisi pesanan lain. Harus setelah statusnya berubah, supaya tidak tertahan lagi oleh pesanan ini sendiri.
  for (const it of sh.items) await fillPreorders(tx, unitId, it.materialCode);
  audit.push({ actor: userActor(user), action: "resi.dikirim", objectType: "SHIPMENT", objectId: sh.id, before: { status: "SIAP" }, after: { status: "DIKIRIM", resi: code, items: input.items.length } });
  return sh.id;
}

export async function receiveShipmentTx(tx: Tx, audit: AuditBuffer, user: SessionUser, unitId: string, code: string, input: z.infer<typeof receiveSchema>, maxAgeSec: number) {
  const sh = await lockShipment(tx, code);
  if (sh.order.buyerId !== unitId) throw new AppError(403, "BUKAN_KIRIMAN_ANDA", "Resi ini bukan kiriman untuk tempat Anda");
  if (sh.status === "DITERIMA") throw Errors.conflict("SUDAH_DITERIMA", "Resi ini sudah diterima");
  if (sh.status !== "DIKIRIM") throw Errors.conflict("BELUM_DIKIRIM", "Pemasok belum memindai resi ini saat pengiriman");
  const tol = new Map((await tx.material.findMany({ select: { code: true, toleranceBp: true } })).map((m) => [m.code, m.toleranceBp]));
  const now = new Date();
  let finalRp = 0;
  const result = [];
  for (const it of sh.items) {
    const m = material(it.materialCode);
    const inp = input.items.find((i) => i.materialCode === it.materialCode);
    if (!inp) throw Errors.unprocessable("BERAT_KURANG", `Timbang ${m.short} dulu`);
    const w = await resolveWeight(tx, audit, inp.weight, "TERIMA", { unitId, maxAgeSec, actorId: user.id });
    const sentG = it.sentG!;
    if (w.weightG > sentG * 1.5 + 1000) throw Errors.unprocessable("BERAT_TIDAK_WAJAR", `${m.short} dikirim ${kg(sentG, 1)} kg. Periksa lagi angka ${kg(w.weightG, 1)} kg.`);
    const gapBp = gapBasisPoints(sentG, w.weightG);
    if (Math.abs(gapBp) > ASK_AGAIN_BP && !input.confirm) throw Errors.conflict("SELISIH_BESAR", `${m.short}: ${kg(w.weightG, 1)} kg jauh berbeda dari berat kirimnya. Timbang lagi, atau lanjutkan bila memang segitu.`, { materialCode: it.materialCode });
    const limit = tol.get(it.materialCode) ?? m.toleranceBp;
    const flagged = overTolerance(gapBp, limit);
    await tx.shipmentItem.update({ where: { id: it.id }, data: { receivedG: w.weightG, receivedSource: w.weightSource, receivedReadingId: w.readingId, gapBp, flagged, complaint: inp.complaint || null } });
    await stockIn(tx, { unitId, materialCode: it.materialCode, grams: w.weightG, weightSource: w.weightSource, kind: "TERIMA", parentItem: it, meta: { refType: "SHIPMENT", refId: sh.id, refCode: sh.code, actorId: user.id, at: now } });
    await fillPreorders(tx, unitId, it.materialCode);
    if (flagged) await tx.flag.create({ data: { kind: "SELISIH_BERAT", unitId: sh.order.sellerId, materialCode: it.materialCode, shipmentItemId: it.id, valueBp: gapBp, limitBp: limit, message: `Resi ${sh.code}: ${m.short} dikirim ${kg(sentG, 1)} kg, diterima ${kg(w.weightG, 1)} kg (${gapText(gapBp)})` } });
    if (inp.complaint) await tx.flag.create({ data: { kind: "KELUHAN_MUTU", unitId: sh.order.sellerId, materialCode: it.materialCode, shipmentItemId: it.id, message: `Resi ${sh.code}: ${inp.complaint}` } });
    const price = sh.order.items.find((i) => i.materialCode === it.materialCode)!.priceRp;
    finalRp += Math.round((w.weightG * price) / 1000);
    result.push({ materialCode: it.materialCode, sentG, receivedG: w.weightG, gapBp, limitBp: limit, flagged });
  }
  await tx.shipment.update({ where: { id: sh.id }, data: { status: "DITERIMA", receivedAt: now, receivedById: user.id } });
  await tx.order.update({ where: { id: sh.orderId }, data: { status: "SELESAI", finalRp, closedAt: now } });
  audit.push({ actor: userActor(user), action: "resi.diterima", objectType: "SHIPMENT", objectId: sh.id, before: { status: "DIKIRIM" }, after: { status: "DITERIMA", resi: code, finalRp, items: result } });
  return { finalRp, items: result };
}

export async function sendShipment(user: SessionUser, unitId: string, code: string, input: z.infer<typeof sendSchema>) {
  const { readingHoldSec } = await activeRules();
  await withTx((tx, audit) => sendShipmentTx(tx, audit, user, unitId, code, input, readingHoldSec));
  return scanShipment(unitId, code);
}
export async function receiveShipment(user: SessionUser, unitId: string, code: string, input: z.infer<typeof receiveSchema>) {
  const { readingHoldSec } = await activeRules();
  const r = await withTx((tx, audit) => receiveShipmentTx(tx, audit, user, unitId, code, input, readingHoldSec));
  return { ...r, code };
}

/** Isi resi untuk petugas yang memindai: apa yang harus dilakukan berikutnya. */
export async function scanShipment(unitId: string, code: string) {
  const sh = await prisma.shipment.findUnique({ where: { code }, include: { items: { orderBy: { materialCode: "asc" }, include: { material: true } }, order: { include: { buyer: true, seller: true, items: true } } } });
  if (!sh) throw Errors.notFound("Resi");
  const side = sh.order.sellerId === unitId ? "kirim" : sh.order.buyerId === unitId ? "terima" : null;
  const next = side === "kirim" && sh.status === "SIAP" && sh.order.status === "DISETUJUI" ? "kirim" : side === "terima" && sh.status === "DIKIRIM" ? "terima" : null;
  // Penerima menimbang tanpa melihat berat kirim, supaya angkanya tidak tinggal disalin.
  const blind = side === "terima" && sh.status !== "DITERIMA";
  return {
    code: sh.code, status: sh.status, blind, orderCode: sh.order.code, orderStatus: sh.order.status, side, next, vehicle: side ? sh.vehicle : null, sentAt: sh.sentAt, receivedAt: sh.receivedAt,
    seller: { name: sh.order.seller.name, district: sh.order.seller.district }, buyer: { name: sh.order.buyer.name, district: sh.order.buyer.district },
    // Berat dan harga hanya untuk kedua pihak. Lembaga lain memakai halaman Lacak resi.
    items: (side ? sh.items : []).map((i) => ({ materialCode: i.materialCode, name: material(i.materialCode).name, orderedG: i.orderedG, sentG: blind ? null : i.sentG, sentSource: i.sentSource, receivedG: i.receivedG, receivedSource: i.receivedSource, gapBp: i.gapBp, flagged: i.flagged, toleranceBp: i.material.toleranceBp, priceRp: sh.order.items.find((x) => x.materialCode === i.materialCode)?.priceRp ?? 0 })),
  };
}
export type ScanView = Awaited<ReturnType<typeof scanShipment>>;

/** Resi yang menunggu dipindai oleh lembaga ini. */
export async function pendingShipments(unitId: string, side: "kirim" | "terima") {
  const rows = await prisma.shipment.findMany({
    where: side === "kirim" ? { status: "SIAP", order: { sellerId: unitId, status: "DISETUJUI" } } : { status: "DIKIRIM", order: { buyerId: unitId } },
    orderBy: side === "kirim" ? { createdAt: "asc" } : { sentAt: "asc" },
    include: { items: true, order: { include: { buyer: { select: { name: true, district: true } }, seller: { select: { name: true, district: true } } } } },
    take: 30,
  });
  return rows.map((s) => ({ code: s.code, orderCode: s.order.code, at: s.sentAt ?? s.createdAt, partner: side === "kirim" ? s.order.buyer : s.order.seller, items: s.items.map((i) => ({ materialCode: i.materialCode, grams: i.orderedG })) }));
}
export type PendingShipment = Awaited<ReturnType<typeof pendingShipments>>[number];

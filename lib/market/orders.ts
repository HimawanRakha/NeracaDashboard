/**
 * Transaksi pasar: pasang barang di toko, keranjang, pesan, konfirmasi TPS, timbang ulang di kasir, selesai.
 * Barang = satu karung yang ditimbang timbangan IoT (Batch). Saat diambil, kasir menimbang ulang dan
 * mencatatnya sebagai serah terima ke unit pembeli, sehingga paspor material tetap utuh.
 */
import { randomInt } from "node:crypto";
import type { Grade, Prisma } from "@prisma/client";
import { prisma, type Tx } from "../db";
import { AppError, Errors } from "../errors";
import type { Actor, AuditBuffer } from "../audit";
import { createBatch } from "../batches";
import { sendHandoff } from "../handoffs";
import { activeRuleConfig, toleranceFor } from "../rules/config";
import { lineTotal } from "./catalog";

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTWXYZ";

async function newOrderCode(tx: Tx): Promise<string> {
  for (let i = 0; i < 10; i++) {
    let s = "";
    for (let j = 0; j < 6; j++) s += ALPHABET[randomInt(ALPHABET.length)];
    const code = `PSN-${s}`;
    if (!(await tx.order.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  throw new Error("Gagal membuat kode pesanan unik");
}

/** Barang yang boleh tampil dan dibeli di pasar. */
export const SELLABLE: Prisma.BatchWhereInput = {
  saleState: "TERSEDIA",
  testRunId: null,
  lotMember: null,
  status: { in: ["PENDING", "VERIFIED"] },
  currentUnit: { isTest: false, type: { in: ["BANK_SAMPAH", "TPS3R"] } },
};

// ── Toko ────────────────────────────────────────────────────────────────

export type CreateListingInput = {
  actor: Actor;
  userId: string;
  unitId: string;
  readingId: bigint;
  photoId?: string | null;
  categoryCode: string;
  grade: Grade;
  priceRpPerKg: number;
  flowStartedAt: Date;
  depositorId?: string | null;
  /** Usulan gabungan dari sesi foto & aduk (menimpa usulan foto tunggal). */
  cvSuggested?: string | null;
  at?: Date;
  skipFreshness?: boolean;
};

/** Kasir "Timbang barang": berat dari timbangan, lalu barang langsung tampil di toko. */
export async function createListing(tx: Tx, audit: AuditBuffer, input: CreateListingInput) {
  if (!Number.isInteger(input.priceRpPerKg) || input.priceRpPerKg < 0 || input.priceRpPerKg > 1_000_000) {
    throw Errors.invalid("Harga per kg harus antara Rp0 dan Rp1.000.000");
  }
  const b = await createBatch(tx, audit, { ...input });
  const listedAt = input.at ?? new Date();
  const listed = await tx.batch.update({
    where: { id: b.id },
    data: { priceRpPerKg: input.priceRpPerKg, saleState: "TERSEDIA", listedAt },
  });
  audit.push({ actor: input.actor, action: "listing.create", objectType: "BATCH", objectId: b.id, after: { qrCode: b.qrCode, priceRpPerKg: input.priceRpPerKg } });
  return listed;
}

async function ownListing(tx: Tx, unitId: string, qr: string) {
  const b = await tx.batch.findUnique({ where: { qrCode: qr } });
  if (!b || b.saleState === null) throw Errors.notFound("Barang");
  if (b.currentUnitId !== unitId) throw new AppError(403, "NOT_YOUR_ITEM", "Barang ini bukan milik toko Anda");
  return b;
}

export async function updateListingPrice(tx: Tx, audit: AuditBuffer, input: { actor: Actor; unitId: string; qr: string; priceRpPerKg: number }) {
  const b = await ownListing(tx, input.unitId, input.qr);
  if (b.saleState !== "TERSEDIA") throw new AppError(409, "NOT_AVAILABLE", "Harga hanya bisa diubah selama barang belum dipesan");
  if (!Number.isInteger(input.priceRpPerKg) || input.priceRpPerKg < 0 || input.priceRpPerKg > 1_000_000) {
    throw Errors.invalid("Harga per kg harus antara Rp0 dan Rp1.000.000");
  }
  await tx.batch.update({ where: { id: b.id }, data: { priceRpPerKg: input.priceRpPerKg } });
  audit.push({ actor: input.actor, action: "listing.price", objectType: "BATCH", objectId: b.id, before: { priceRpPerKg: b.priceRpPerKg }, after: { priceRpPerKg: input.priceRpPerKg } });
}

/** Menarik barang dari toko (mis. salah timbang). Barang tetap tercatat; hanya tidak dijual. */
export async function withdrawListing(tx: Tx, audit: AuditBuffer, input: { actor: Actor; unitId: string; qr: string }) {
  const b = await ownListing(tx, input.unitId, input.qr);
  if (b.saleState !== "TERSEDIA") throw new AppError(409, "NOT_AVAILABLE", "Barang yang sudah dipesan tidak dapat ditarik. Batalkan pesanannya dahulu.");
  await tx.batch.update({ where: { id: b.id }, data: { saleState: "DITARIK" } });
  await tx.cartItem.deleteMany({ where: { batchId: b.id } });
  audit.push({ actor: input.actor, action: "listing.withdraw", objectType: "BATCH", objectId: b.id, before: { saleState: "TERSEDIA" }, after: { saleState: "DITARIK" } });
}

// ── Keranjang ───────────────────────────────────────────────────────────

export async function addToCart(userId: string, qrs: string[]) {
  const batches = await prisma.batch.findMany({ where: { qrCode: { in: qrs }, ...SELLABLE }, select: { id: true } });
  if (batches.length === 0) throw new AppError(409, "NOT_AVAILABLE", "Barang ini sudah tidak dijual atau sudah dipesan pembeli lain");
  await prisma.cartItem.createMany({ data: batches.map((b) => ({ userId, batchId: b.id })), skipDuplicates: true });
  return batches.length;
}

export async function removeFromCart(userId: string, qr: string) {
  const b = await prisma.batch.findUnique({ where: { qrCode: qr }, select: { id: true } });
  if (b) await prisma.cartItem.deleteMany({ where: { userId, batchId: b.id } });
}

// ── Pesanan ─────────────────────────────────────────────────────────────

export type CheckoutInput = {
  actor: Actor;
  userId: string;
  buyerUnitId: string;
  qrs: string[];
  /** Per toko (unitId): rencana tanggal ambil dan catatan. */
  plans: Record<string, { pickupDate: Date | null; note: string | null }>;
  at?: Date;
};

/** Membuat satu pesanan per toko. Barang langsung dikunci (DIPESAN) agar tidak dibeli dua orang. */
export async function checkout(tx: Tx, audit: AuditBuffer, input: CheckoutInput) {
  const qrs = [...new Set(input.qrs)];
  if (qrs.length === 0) throw Errors.invalid("Pilih minimal satu barang");
  const buyer = await tx.unit.findUnique({ where: { id: input.buyerUnitId } });
  if (!buyer || (buyer.type !== "PENGEPUL" && buyer.type !== "RECYCLER")) {
    throw new AppError(403, "NOT_BUYER", "Hanya pengepul atau recycler yang dapat memesan");
  }
  const batches = await tx.batch.findMany({ where: { qrCode: { in: qrs } } });
  const locked = await tx.batch.updateMany({ where: { id: { in: batches.map((b) => b.id) }, ...SELLABLE }, data: { saleState: "DIPESAN" } });
  if (locked.count !== qrs.length) {
    throw new AppError(409, "NOT_AVAILABLE", "Sebagian barang baru saja dipesan pembeli lain. Muat ulang keranjang lalu coba lagi.");
  }
  const bySeller = new Map<string, typeof batches>();
  for (const b of batches) bySeller.set(b.currentUnitId, [...(bySeller.get(b.currentUnitId) ?? []), b]);

  const orders = [];
  for (const [sellerUnitId, items] of bySeller) {
    const plan = input.plans[sellerUnitId] ?? { pickupDate: null, note: null };
    const order = await tx.order.create({
      data: {
        code: await newOrderCode(tx),
        pickupCode: String(randomInt(0, 1_000_000)).padStart(6, "0"),
        sellerUnitId,
        buyerUnitId: input.buyerUnitId,
        buyerUserId: input.userId,
        pickupDate: plan.pickupDate,
        note: plan.note?.trim() || null,
        ...(input.at ? { createdAt: input.at } : {}),
        items: { create: items.map((b) => ({ batchId: b.id, priceRpPerKg: b.priceRpPerKg ?? 0, listedWeightG: b.initialWeightG })) },
      },
    });
    audit.push({
      actor: input.actor,
      action: "order.create",
      objectType: "ORDER",
      objectId: order.id,
      after: { code: order.code, sellerUnitId, buyerUnitId: input.buyerUnitId, items: items.map((b) => b.qrCode) },
    });
    orders.push(order);
  }
  await tx.cartItem.deleteMany({ where: { userId: input.userId, batchId: { in: batches.map((b) => b.id) } } });
  return orders;
}

async function sellerOrder(tx: Tx, unitId: string, code: string) {
  const order = await tx.order.findUnique({ where: { code }, include: { items: { include: { batch: true } } } });
  if (!order) throw Errors.notFound("Pesanan");
  if (order.sellerUnitId !== unitId) throw new AppError(403, "NOT_YOUR_ORDER", "Pesanan ini untuk toko lain");
  return order;
}

/** TPS menyanggupi pesanan: status menjadi Siap diambil. */
export async function acceptOrder(tx: Tx, audit: AuditBuffer, input: { actor: Actor; unitId: string; code: string; at?: Date }) {
  const order = await sellerOrder(tx, input.unitId, input.code);
  if (order.status !== "MENUNGGU") throw new AppError(409, "ORDER_STATE", "Pesanan ini sudah dikonfirmasi atau ditutup");
  await tx.order.update({ where: { id: order.id }, data: { status: "DISIAPKAN", acceptedAt: input.at ?? new Date() } });
  audit.push({ actor: input.actor, action: "order.accept", objectType: "ORDER", objectId: order.id, before: { status: "MENUNGGU" }, after: { status: "DISIAPKAN" } });
}

/** Membatalkan pesanan (oleh TPS atau pembeli) sebelum ada barang yang ditimbang ulang. Barang kembali dijual. */
export async function cancelOrder(
  tx: Tx,
  audit: AuditBuffer,
  input: { actor: Actor; code: string; by: { sellerUnitId?: string; buyerUnitId?: string }; reason: string; at?: Date },
) {
  const order = await tx.order.findUnique({ where: { code: input.code }, include: { items: true } });
  if (!order) throw Errors.notFound("Pesanan");
  const isSeller = input.by.sellerUnitId === order.sellerUnitId;
  const isBuyer = input.by.buyerUnitId === order.buyerUnitId;
  if (!isSeller && !isBuyer) throw new AppError(403, "NOT_YOUR_ORDER", "Pesanan ini bukan milik Anda");
  if (order.status === "SELESAI" || order.status === "DIBATALKAN") throw new AppError(409, "ORDER_STATE", "Pesanan ini sudah ditutup");
  if (order.items.some((i) => i.finalWeightG !== null)) {
    throw new AppError(409, "ORDER_WEIGHING", "Sebagian barang sudah ditimbang ulang. Selesaikan pesanan di kasir.");
  }
  await tx.order.update({ where: { id: order.id }, data: { status: "DIBATALKAN", cancelledAt: input.at ?? new Date(), cancelReason: input.reason.trim() || null } });
  await tx.batch.updateMany({ where: { id: { in: order.items.map((i) => i.batchId) }, saleState: "DIPESAN" }, data: { saleState: "TERSEDIA" } });
  audit.push({
    actor: input.actor,
    action: "order.cancel",
    objectType: "ORDER",
    objectId: order.id,
    before: { status: order.status },
    after: { status: "DIBATALKAN", by: isSeller ? "SELLER" : "BUYER", reason: input.reason },
  });
}

export type WeighResult = { qr: string; listedWeightG: number; finalWeightG: number; deltaG: number; deltaBp: number; toleranceBp: number; ok: boolean; lineTotal: number };

/**
 * Kasir menimbang ulang satu barang saat diambil. Berat dari timbangan dicatat sebagai serah terima
 * ke unit pembeli; harga akhir mengikuti berat ini.
 */
export async function weighOrderItem(
  tx: Tx,
  audit: AuditBuffer,
  input: { actor: Actor; userId: string; unitId: string; code: string; qr: string; readingId: bigint; at?: Date; skipFreshness?: boolean },
): Promise<WeighResult> {
  const order = await sellerOrder(tx, input.unitId, input.code);
  if (order.status !== "DISIAPKAN") {
    throw new AppError(409, "ORDER_STATE", order.status === "MENUNGGU" ? "Konfirmasi pesanan dahulu sebelum menimbang" : "Pesanan ini sudah ditutup");
  }
  const item = order.items.find((i) => i.batch.qrCode === input.qr);
  if (!item) throw new AppError(404, "NOT_IN_ORDER", "Barang ini tidak ada di pesanan");
  if (item.finalWeightG !== null) throw new AppError(409, "ALREADY_WEIGHED", "Barang ini sudah ditimbang ulang");

  const sent = await sendHandoff(tx, audit, {
    actor: input.actor,
    userId: input.userId,
    fromUnitId: input.unitId,
    toUnitId: order.buyerUnitId,
    qr: input.qr,
    readingId: input.readingId,
    at: input.at,
    skipFreshness: input.skipFreshness,
  });
  const weighedAt = input.at ?? new Date();
  await tx.orderItem.update({ where: { id: item.id }, data: { finalWeightG: sent.sendG, weighedAt, handoffId: sent.handoff.id } });

  const cfg = await activeRuleConfig(tx);
  const tol = await toleranceFor(tx, item.batch.categoryCode, cfg);
  const deltaG = sent.sendG - item.listedWeightG;
  const deltaBp = item.listedWeightG > 0 ? Math.round((Math.abs(deltaG) * 10_000) / item.listedWeightG) : 0;
  audit.push({ actor: input.actor, action: "order.weigh", objectType: "ORDER", objectId: order.id, after: { qr: input.qr, listedWeightG: item.listedWeightG, finalWeightG: sent.sendG, deltaBp } });
  return {
    qr: input.qr,
    listedWeightG: item.listedWeightG,
    finalWeightG: sent.sendG,
    deltaG,
    deltaBp,
    toleranceBp: tol,
    ok: deltaBp <= tol,
    lineTotal: lineTotal(sent.sendG, item.priceRpPerKg),
  };
}

/** Menutup pesanan setelah semua barang ditimbang ulang. */
export async function completeOrder(tx: Tx, audit: AuditBuffer, input: { actor: Actor; unitId: string; code: string; at?: Date }) {
  const order = await sellerOrder(tx, input.unitId, input.code);
  if (order.status !== "DISIAPKAN") throw new AppError(409, "ORDER_STATE", "Pesanan ini belum dikonfirmasi atau sudah ditutup");
  const pending = order.items.filter((i) => i.finalWeightG === null);
  if (pending.length) throw new AppError(409, "NOT_ALL_WEIGHED", `Masih ada ${pending.length} barang yang belum ditimbang ulang`);
  const total = order.items.reduce((s, i) => s + lineTotal(i.finalWeightG!, i.priceRpPerKg), 0);
  await tx.order.update({ where: { id: order.id }, data: { status: "SELESAI", completedAt: input.at ?? new Date() } });
  await tx.batch.updateMany({ where: { id: { in: order.items.map((i) => i.batchId) } }, data: { saleState: "TERJUAL" } });
  audit.push({ actor: input.actor, action: "order.complete", objectType: "ORDER", objectId: order.id, before: { status: "DISIAPKAN" }, after: { status: "SELESAI", totalRp: total } });
  return { total };
}

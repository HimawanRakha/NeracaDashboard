import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { withTx, type AuditBuffer } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { AppError, Errors } from "./errors";
import { kg } from "./format";
import { MATERIAL_CODES, material } from "./materials";
import { activeRules } from "./rules";
import { lockStock, release } from "./stock";
import { uniqueCode } from "./unique-code";

export const orderItemsSchema = z.array(z.object({ sellerId: z.string().min(1), materialCode: z.enum(MATERIAL_CODES), weightG: z.number().int().positive().max(50_000_000) })).min(1, "Keranjang masih kosong").max(40);
export type OrderLine = z.infer<typeof orderItemsSchema>[number];

/** Mengisi pesanan yang menunggu stok (pesan di muka) saat barang baru masuk; yang pesan dulu didahulukan. */
export async function fillPreorders(tx: Tx, unitId: string, materialCode: string) {
  const waiting = await tx.$queryRaw<{ id: string; lackG: number }[]>`
    SELECT i.id, i."weightG" - i."reservedG" AS "lackG" FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
    WHERE o."sellerId" = ${unitId} AND i."materialCode" = ${materialCode} AND o.status IN ('MENUNGGU', 'DISETUJUI') AND i."reservedG" < i."weightG"
    ORDER BY o."createdAt", i.id`;
  if (!waiting.length) return;
  const s = await lockStock(tx, unitId, materialCode);
  let free = s.stockG - s.reservedG;
  let reserved = s.reservedG;
  for (const w of waiting) {
    const take = Math.min(free, w.lackG);
    if (take <= 0) break;
    await tx.orderItem.update({ where: { id: w.id }, data: { reservedG: { increment: take } } });
    free -= take;
    reserved += take;
  }
  if (reserved !== s.reservedG) await tx.stock.update({ where: { id: s.id }, data: { reservedG: reserved } });
}

export type PlanMeta = { planId: string; seq: Map<string, number>; preorder: Map<string, Date> };

/** Membuat satu pesanan per pemasok. Stok langsung ditahan supaya tidak terjual dua kali. */
export async function createOrdersTx(tx: Tx, audit: AuditBuffer, user: SessionUser, buyerId: string, lines: OrderLine[], opts: { serviceFeeBp: number; note?: string | null; plan?: PlanMeta; at?: Date }) {
  const buyer = await tx.unit.findUniqueOrThrow({ where: { id: buyerId } });
  if (buyer.status === "DITOLAK" || buyer.status === "NONAKTIF") throw new AppError(403, "AKUN_NONAKTIF", "Akun lembaga Anda belum bisa memesan. Hubungi admin CycleSale.");
  const bySeller = new Map<string, OrderLine[]>();
  for (const l of lines) {
    if (l.sellerId === buyerId) throw Errors.unprocessable("PESAN_SENDIRI", "Stok sendiri tidak bisa dipesan");
    const arr = bySeller.get(l.sellerId) ?? [];
    const same = arr.find((x) => x.materialCode === l.materialCode);
    if (same) same.weightG += l.weightG;
    else arr.push({ ...l });
    bySeller.set(l.sellerId, arr);
  }
  const orders = [];
  for (const [sellerId, rows] of [...bySeller].sort((a, b) => a[0].localeCompare(b[0]))) {
    const seller = await tx.unit.findUnique({ where: { id: sellerId } });
    if (!seller || seller.status !== "AKTIF") throw Errors.conflict("PEMASOK_TUTUP", "Salah satu pemasok sedang tidak menerima pesanan");
    const preorderFor = opts.plan?.preorder.get(sellerId) ?? null;
    const items = [];
    for (const r of rows.sort((a, b) => a.materialCode.localeCompare(b.materialCode))) {
      const m = material(r.materialCode);
      const s = await lockStock(tx, sellerId, r.materialCode);
      const st = await tx.stock.findUniqueOrThrow({ where: { id: s.id } });
      if (!st.listed || !st.sellPriceRp) throw Errors.conflict("TIDAK_DIJUAL", `${m.short} dari ${seller.name} sedang tidak dijual`, { sellerId, materialCode: r.materialCode });
      const free = s.stockG - s.reservedG;
      if (r.weightG < Math.min(st.minOrderG, free) && !opts.plan) throw Errors.unprocessable("DI_BAWAH_MINIMUM", `${seller.name} menerima pesanan ${m.short} mulai ${kg(st.minOrderG, 0)} kg`);
      if (free < r.weightG && !preorderFor) throw Errors.conflict("STOK_KURANG", `Stok ${m.short} di ${seller.name} tinggal ${kg(free, 1)} kg. Kurangi jumlahnya lalu pesan lagi.`, { sellerId, materialCode: r.materialCode, freeG: free });
      const reservedG = Math.min(free, r.weightG);
      await tx.stock.update({ where: { id: s.id }, data: { reservedG: s.reservedG + reservedG } });
      items.push({ materialCode: r.materialCode, weightG: r.weightG, reservedG, priceRp: st.sellPriceRp });
    }
    const goodsRp = items.reduce((a, i) => a + Math.round((i.weightG * i.priceRp) / 1000), 0);
    const o = await tx.order.create({
      data: { code: await uniqueCode(tx, "PSN"), buyerId, sellerId, goodsRp, feeRp: Math.round((goodsRp * opts.serviceFeeBp) / 10_000), note: opts.note || null, createdById: user.id, createdAt: opts.at ?? new Date(), planId: opts.plan?.planId ?? null, planSeq: opts.plan?.seq.get(sellerId) ?? null, preorderFor, items: { create: items } },
      include: { items: true },
    });
    audit.push({ actor: userActor(user), action: "pesanan.dibuat", objectType: "ORDER", objectId: o.id, after: { code: o.code, sellerId, goodsRp, items: items.map((i) => ({ m: i.materialCode, g: i.weightG })) } });
    orders.push(o);
  }
  return orders;
}

export async function createOrders(user: SessionUser, buyerId: string, lines: OrderLine[], note?: string | null) {
  const rules = await activeRules();
  return withTx(async (tx, audit) => {
    const orders = await createOrdersTx(tx, audit, user, buyerId, lines, { serviceFeeBp: rules.serviceFeeBp, note });
    await tx.cartItem.deleteMany({ where: { userId: user.id, OR: lines.map((l) => ({ sellerId: l.sellerId, materialCode: l.materialCode })) } });
    return orders.map((o) => ({ id: o.id, code: o.code }));
  });
}

async function lockOrder(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${id} FOR UPDATE`;
  const o = await tx.order.findUnique({ where: { id }, include: { items: true, shipment: { include: { items: true } } } });
  if (!o) throw Errors.notFound("Pesanan");
  return o;
}

async function releaseAll(tx: Tx, o: { sellerId: string; items: { id: string; materialCode: string; reservedG: number }[] }) {
  for (const i of [...o.items].sort((a, b) => a.materialCode.localeCompare(b.materialCode))) {
    if (i.reservedG > 0) {
      await release(tx, o.sellerId, i.materialCode, i.reservedG);
      await tx.orderItem.update({ where: { id: i.id }, data: { reservedG: 0 } });
    }
  }
  // Barang yang dilepas bisa mengisi pesanan lain yang menunggu stok.
  for (const i of o.items) await fillPreorders(tx, o.sellerId, i.materialCode);
}

/** Pemasok menyetujui: resi QR langsung terbit. */
export async function approveOrderTx(tx: Tx, audit: AuditBuffer, user: SessionUser, unitId: string, id: string, at?: Date) {
  const o = await lockOrder(tx, id);
  if (o.sellerId !== unitId) throw Errors.forbidden();
  if (o.status !== "MENUNGGU") throw Errors.conflict("SUDAH_DIPROSES", "Pesanan ini sudah diproses");
  const code = await uniqueCode(tx, "CS");
  await tx.order.update({ where: { id }, data: { status: "DISETUJUI", decidedAt: at ?? new Date(), decidedById: user.id } });
  const sh = await tx.shipment.create({ data: { code, orderId: id, createdAt: at ?? new Date(), items: { create: o.items.map((i) => ({ materialCode: i.materialCode, orderedG: i.weightG })) } } });
  audit.push({ actor: userActor(user), action: "pesanan.disetujui", objectType: "ORDER", objectId: id, before: { status: o.status }, after: { status: "DISETUJUI", resi: code } });
  return { code, shipmentId: sh.id };
}
export async function approveOrder(user: SessionUser, unitId: string, id: string, at?: Date) {
  return withTx((tx, audit) => approveOrderTx(tx, audit, user, unitId, id, at));
}

/** Ditolak pemasok atau dibatalkan pembeli. Stok yang ditahan dilepas lagi. */
export async function closeOrder(user: SessionUser, unitId: string, id: string, reason: string) {
  return withTx(async (tx, audit) => {
    const o = await lockOrder(tx, id);
    const seller = o.sellerId === unitId;
    if (!seller && o.buyerId !== unitId) throw Errors.forbidden();
    if (o.status !== "MENUNGGU" && o.status !== "DISETUJUI") throw Errors.conflict("SUDAH_DIPROSES", "Pesanan yang sudah dikirim atau selesai tidak bisa dibatalkan");
    const status: OrderStatus = seller && o.status === "MENUNGGU" ? "DITOLAK" : "DIBATALKAN";
    // Statusnya ditutup lebih dulu; kalau tidak, stok yang dilepas langsung tertahan lagi oleh pesanan ini sendiri.
    await tx.order.update({ where: { id }, data: { status, closedAt: new Date(), closeReason: reason, ...(o.decidedAt ? {} : { decidedAt: new Date(), decidedById: user.id }) } });
    await releaseAll(tx, o);
    audit.push({ actor: userActor(user), action: status === "DITOLAK" ? "pesanan.ditolak" : "pesanan.dibatalkan", objectType: "ORDER", objectId: id, before: { status: o.status }, after: { status, alasan: reason } });
    return { status };
  });
}

const PARTY = { id: true, code: true, name: true, type: true, district: true, address: true, phone: true, verifiedAt: true, lat: true, lng: true, isSample: true } as const;
const ORDER_INCLUDE = {
  buyer: { select: PARTY },
  seller: { select: PARTY },
  items: true,
  plan: { select: { code: true, strategy: true, needG: true } },
  shipment: { include: { items: true } },
} as const;

export async function listOrders(p: { unitId: string; side: "beli" | "jual"; status?: OrderStatus[]; take?: number }) {
  const rows = await prisma.order.findMany({
    where: { ...(p.side === "beli" ? { buyerId: p.unitId } : { sellerId: p.unitId }), ...(p.status ? { status: { in: p.status } } : {}) },
    orderBy: { createdAt: "desc" },
    take: p.take ?? 60,
    include: ORDER_INCLUDE,
  });
  return rows.map((o) => orderView(o, p.side === "beli"));
}

type OrderRow = Awaited<ReturnType<typeof prisma.order.findMany<{ include: typeof ORDER_INCLUDE }>>>[number];
function orderView(o: OrderRow, asBuyer = false) {
  // Pembeli belum melihat berat kirim sebelum ia selesai menimbang sendiri.
  const hide = asBuyer && o.status === "DIKIRIM";
  const ship = new Map((o.shipment?.items ?? []).map((i) => [i.materialCode, i]));
  const party = (u: OrderRow["buyer"]) => ({ id: u.id, code: u.code, name: u.name, type: u.type, district: u.district, address: u.address, phone: u.phone, verified: Boolean(u.verifiedAt), lat: u.lat, lng: u.lng, isSample: u.isSample });
  return {
    id: o.id, code: o.code, status: o.status, createdAt: o.createdAt, decidedAt: o.decidedAt, closedAt: o.closedAt, closeReason: o.closeReason, note: o.note, preorderFor: o.preorderFor,
    goodsRp: o.goodsRp, feeRp: o.feeRp, finalRp: o.finalRp, buyer: party(o.buyer), seller: party(o.seller), plan: o.plan ? { ...o.plan, seq: o.planSeq } : null,
    resi: o.shipment ? { code: o.shipment.code, status: o.shipment.status, sentAt: o.shipment.sentAt, receivedAt: o.shipment.receivedAt, vehicle: o.shipment.vehicle } : null,
    items: o.items.map((i) => {
      const s = ship.get(i.materialCode);
      return { materialCode: i.materialCode, name: material(i.materialCode).name, short: material(i.materialCode).short, weightG: i.weightG, reservedG: i.reservedG, priceRp: i.priceRp, sentG: hide ? null : (s?.sentG ?? null), sentSource: s?.sentSource ?? null, receivedG: s?.receivedG ?? null, receivedSource: s?.receivedSource ?? null, gapBp: s?.gapBp ?? null, flagged: s?.flagged ?? false, complaint: s?.complaint ?? null };
    }),
  };
}
export type OrderView = ReturnType<typeof orderView>;

// ---------- keranjang ----------

export const cartSchema = z.object({ sellerId: z.string().min(1), materialCode: z.enum(MATERIAL_CODES), weightG: z.number().int().min(0).max(50_000_000) });

/** Menyimpan isi keranjang; berat 0 berarti dihapus. */
export async function setCart(user: SessionUser, buyerId: string, input: z.infer<typeof cartSchema>) {
  const key = { userId_sellerId_materialCode: { userId: user.id, sellerId: input.sellerId, materialCode: input.materialCode } };
  if (input.weightG === 0) {
    await prisma.cartItem.deleteMany({ where: { userId: user.id, sellerId: input.sellerId, materialCode: input.materialCode } });
    return { ok: true };
  }
  if (input.sellerId === buyerId) throw Errors.unprocessable("PESAN_SENDIRI", "Stok sendiri tidak bisa dipesan");
  const st = await prisma.stock.findUnique({ where: { unitId_materialCode: { unitId: input.sellerId, materialCode: input.materialCode } } });
  const free = st ? st.stockG - st.reservedG : 0;
  if (!st?.listed || !st.sellPriceRp) throw Errors.conflict("TIDAK_DIJUAL", "Stok ini sedang tidak dijual");
  if (input.weightG > free) throw Errors.conflict("STOK_KURANG", `Stok yang tersedia ${kg(free, 1)} kg`, { freeG: free });
  await prisma.cartItem.upsert({ where: key, create: { userId: user.id, ...input }, update: { weightG: input.weightG } });
  return { ok: true };
}

export async function cartView(userId: string) {
  const rows = await prisma.cartItem.findMany({ where: { userId }, orderBy: { addedAt: "asc" }, include: { seller: { select: { id: true, code: true, name: true, district: true, lat: true, lng: true, status: true, stocks: true } } } });
  return rows.map((r) => {
    const st = r.seller.stocks.find((s) => s.materialCode === r.materialCode);
    const freeG = st ? st.stockG - st.reservedG : 0;
    return { id: r.id, sellerId: r.sellerId, sellerCode: r.seller.code, sellerName: r.seller.name, district: r.seller.district, lat: r.seller.lat, lng: r.seller.lng, materialCode: r.materialCode, name: material(r.materialCode).name, weightG: r.weightG, freeG, minOrderG: st?.minOrderG ?? 0, priceRp: st?.sellPriceRp ?? 0, tier: st?.tier ?? null, available: Boolean(st?.listed && st.sellPriceRp && r.seller.status === "AKTIF" && freeG >= r.weightG) };
  });
}
export type CartLine = Awaited<ReturnType<typeof cartView>>[number];

import { afterAll, describe, expect, it } from "vitest";
import { prisma, type Tx } from "@/lib/db";
import { AuditBuffer, type Actor } from "@/lib/audit";
import { acceptOrder, cancelOrder, checkout, completeOrder, createListing, weighOrderItem, withdrawListing } from "@/lib/market/orders";
import { lineTotal } from "@/lib/market/catalog";

/**
 * Siklus pasar dari ujung ke ujung terhadap basis data yang sudah di-seed:
 * kasir memasang barang, pembeli memesan, TPS menerima, kasir menimbang ulang, pesanan selesai.
 * Semua dijalankan di dalam transaksi yang selalu di-rollback; tidak ada data yang tertinggal.
 */
const ROLLBACK = Symbol("rollback");

async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await prisma
    .$transaction(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    }, { timeout: 30_000 })
    .catch((e) => {
      if (e !== ROLLBACK) throw e;
    });
}

let seq = 2_140_000_000;
async function reading(tx: Tx, stationId: string, weightG: number) {
  return tx.reading.create({ data: { stationId, seq: seq++, weightG, stable: true, measuredAt: new Date() } });
}

async function setup(tx: Tx) {
  const seller = await tx.unit.findUniqueOrThrow({ where: { code: "BS-SDA-01" }, include: { stations: true } });
  const op = await tx.user.findUniqueOrThrow({ where: { email: "bs1@neraca.lab" } });
  const buyer = await tx.user.findUniqueOrThrow({ where: { email: "pengepul@neraca.lab" } });
  const station = seller.stations[0].id;
  const opActor: Actor = { type: "USER", id: op.id };
  const buyerActor: Actor = { type: "USER", id: buyer.id };
  const list = async (weightG: number, price = 5_000) => {
    const r = await reading(tx, station, weightG);
    return createListing(tx, new AuditBuffer(), { actor: opActor, userId: op.id, unitId: seller.id, readingId: r.id, categoryCode: "PET_BENING", grade: "A", priceRpPerKg: price, flowStartedAt: new Date() });
  };
  return { seller, op, buyer, station, opActor, buyerActor, list };
}

describe.skipIf(!process.env.DATABASE_URL)("pasar", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("pasang, pesan, terima, timbang ulang, selesai; harga ikut berat saat diambil", async () => {
    await inRollback(async (tx) => {
      const { seller, buyer, station, opActor, buyerActor, op, list } = await setup(tx);
      const audit = new AuditBuffer();
      const b = await list(8_000);
      expect(b.saleState).toBe("TERSEDIA");
      expect(b.priceRpPerKg).toBe(5_000);

      const [order] = await checkout(tx, audit, { actor: buyerActor, userId: buyer.id, buyerUnitId: buyer.unitId!, qrs: [b.qrCode, b.qrCode], plans: {} });
      expect((await tx.batch.findUniqueOrThrow({ where: { id: b.id } })).saleState).toBe("DIPESAN");

      // Barang yang sudah dipesan tidak bisa dipesan lagi.
      await expect(checkout(tx, audit, { actor: buyerActor, userId: buyer.id, buyerUnitId: buyer.unitId!, qrs: [b.qrCode], plans: {} })).rejects.toMatchObject({ code: "NOT_AVAILABLE" });

      const r2 = await reading(tx, station, 7_950);
      const weigh = { actor: opActor, userId: op.id, unitId: seller.id, code: order.code, qr: b.qrCode, readingId: r2.id };
      // Belum dikonfirmasi: kasir belum boleh menimbang.
      await expect(weighOrderItem(tx, audit, weigh)).rejects.toMatchObject({ code: "ORDER_STATE" });
      await acceptOrder(tx, audit, { actor: opActor, unitId: seller.id, code: order.code });
      await expect(completeOrder(tx, audit, { actor: opActor, unitId: seller.id, code: order.code })).rejects.toMatchObject({ code: "NOT_ALL_WEIGHED" });

      const w = await weighOrderItem(tx, audit, weigh);
      expect(w.finalWeightG).toBe(7_950);
      expect(w.deltaG).toBe(-50);
      expect(w.ok).toBe(true);
      expect(w.lineTotal).toBe(lineTotal(7_950, 5_000));
      // Bacaan timbangan hanya sekali pakai.
      expect((await tx.reading.findUniqueOrThrow({ where: { id: r2.id } })).usedBy).toBe("HANDOFF_SEND");
      // Setelah ada barang yang ditimbang, pesanan tidak bisa dibatalkan lagi.
      await expect(cancelOrder(tx, audit, { actor: buyerActor, code: order.code, by: { buyerUnitId: buyer.unitId! }, reason: "uji" })).rejects.toMatchObject({ code: "ORDER_WEIGHING" });

      const done = await completeOrder(tx, audit, { actor: opActor, unitId: seller.id, code: order.code });
      expect(done.total).toBe(lineTotal(7_950, 5_000));
      expect((await tx.batch.findUniqueOrThrow({ where: { id: b.id } })).saleState).toBe("TERJUAL");
      expect((await tx.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("SELESAI");
      expect(audit.entries.map((e) => e.action)).toEqual(expect.arrayContaining(["order.create", "order.accept", "order.weigh", "order.complete"]));
    });
  });

  it("pembatalan mengembalikan barang ke toko; barang ditarik tidak bisa dipesan", async () => {
    await inRollback(async (tx) => {
      const { seller, buyer, opActor, buyerActor, list } = await setup(tx);
      const audit = new AuditBuffer();
      const a = await list(5_000);
      const [order] = await checkout(tx, audit, { actor: buyerActor, userId: buyer.id, buyerUnitId: buyer.unitId!, qrs: [a.qrCode], plans: {} });
      await cancelOrder(tx, audit, { actor: buyerActor, code: order.code, by: { buyerUnitId: buyer.unitId! }, reason: "Kendaraan belum ada" });
      expect((await tx.batch.findUniqueOrThrow({ where: { id: a.id } })).saleState).toBe("TERSEDIA");

      const b = await list(6_000);
      await withdrawListing(tx, audit, { actor: opActor, unitId: seller.id, qr: b.qrCode });
      await expect(checkout(tx, audit, { actor: buyerActor, userId: buyer.id, buyerUnitId: buyer.unitId!, qrs: [b.qrCode], plans: {} })).rejects.toMatchObject({ code: "NOT_AVAILABLE" });
    });
  });

  it("toko tidak bisa membeli dan harga di luar batas ditolak", async () => {
    await inRollback(async (tx) => {
      const { seller, op, station, opActor, list } = await setup(tx);
      const a = await list(4_000);
      await expect(checkout(tx, new AuditBuffer(), { actor: opActor, userId: op.id, buyerUnitId: seller.id, qrs: [a.qrCode], plans: {} })).rejects.toMatchObject({ code: "NOT_BUYER" });
      const r = await reading(tx, station, 3_000);
      await expect(
        createListing(tx, new AuditBuffer(), { actor: opActor, userId: op.id, unitId: seller.id, readingId: r.id, categoryCode: "HDPE", grade: "B", priceRpPerKg: -5, flowStartedAt: new Date() }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    });
  });
});

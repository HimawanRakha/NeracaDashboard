import { beforeEach, describe, expect, it } from "vitest";
import { createCustomer, withdraw } from "@/lib/customers";
import { prisma } from "@/lib/db";
import { AuditBuffer } from "@/lib/audit";
import { createDeposit, createDepositTx, voidDeposit } from "@/lib/deposits";
import { AppError } from "@/lib/errors";
import { createOpname } from "@/lib/opname";
import { approveOrder, closeOrder, createOrders } from "@/lib/orders";
import { orderPlan, recommendFor } from "@/lib/plans";
import { sendShipment } from "@/lib/shipments";
import { balanceIssues } from "@/lib/stock";
import { makeUnit, rejects, resetDb, sell, stockOf, stockUp, type Who } from "../bantu";

let bank: Who, pabrik: Who;
beforeEach(async () => {
  await resetDb();
  bank = await makeUnit("BANK_SAMPAH", "Bank Sampah Stok");
  pabrik = await makeUnit("RECYCLER", "Pabrik Stok");
});
const pesan = (kg: number) => createOrders(pabrik.user, pabrik.unitId, [{ sellerId: bank.unitId, materialCode: "HDPE", weightG: kg * 1000 }]);

describe("Stok tidak bisa dijual dua kali", () => {
  it("sepuluh pesanan bersamaan hanya diterima sebanyak stoknya", async () => {
    await stockUp(bank, "HDPE", 100);
    const r = await Promise.allSettled(Array.from({ length: 10 }, () => pesan(30)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(3);
    for (const x of r) if (x.status === "rejected") expect((x.reason as AppError).code).toMatch(/STOK_KURANG|DI_BAWAH_MINIMUM/);
    expect(await stockOf(bank, "HDPE")).toMatchObject({ stockG: 100_000, reservedG: 90_000 });
  });

  it("pesanan yang ditolak atau dibatalkan melepas stoknya", async () => {
    await stockUp(bank, "HDPE", 100);
    const [a] = await pesan(40), [b] = await pesan(50);
    expect(await closeOrder(bank.user, bank.unitId, a.id, "Barang basah")).toEqual({ status: "DITOLAK" });
    await approveOrder(bank.user, bank.unitId, b.id);
    expect(await closeOrder(pabrik.user, pabrik.unitId, b.id, "Truk rusak")).toEqual({ status: "DIBATALKAN" });
    expect(await stockOf(bank, "HDPE")).toMatchObject({ stockG: 100_000, reservedG: 0 });
    await rejects(closeOrder(pabrik.user, pabrik.unitId, b.id, "Lagi"), "SUDAH_DIPROSES");
  });

  it("kiriman tidak boleh jauh melebihi pesanan", async () => {
    await stockUp(bank, "HDPE", 100);
    const [o] = await pesan(20);
    const { code } = await approveOrder(bank.user, bank.unitId, o.id);
    await rejects(sendShipment(bank.user, bank.unitId, code, { items: [{ materialCode: "HDPE", weight: { weightG: 30_000 } }] }), "MELEBIHI_PESANAN");
    await rejects(sendShipment(pabrik.user, pabrik.unitId, code, { items: [{ materialCode: "HDPE", weight: { weightG: 20_000 } }] }), "BUKAN_KIRIMAN_ANDA");
  });
});

describe("Pesan di muka", () => {
  it("barang yang baru masuk mengisi pesanan yang menunggu, dan yang memesan dulu didahulukan", async () => {
    // Delapan minggu setoran rutin 50 kg memberi perkiraan stok yang akan masuk.
    await stockUp(bank, "HDPE", 1);
    for (let w = 8; w >= 1; w--) await prisma.$transaction((tx) => createDepositTx(tx, new AuditBuffer(), bank.user, bank.unitId, { source: "NASABAH", payMode: "TANPA", lines: [{ materialCode: "HDPE", weight: { weightG: 50_000 } }] }, { maxAgeSec: 60, at: new Date(Date.now() - w * 7 * 86_400_000 + 3_600_000) }));
    await sell(bank, pabrik, "HDPE", 381);
    expect(await stockOf(bank, "HDPE")).toMatchObject({ stockG: 20_000, reservedG: 0 });

    const need = { materialCode: "HDPE" as const, needG: 60_000, lat: -7.3, lng: 112.75, minTier: null, preorder: false };
    const now = await recommendFor(need, pabrik.unitId);
    expect(now.plans[0]?.complete ?? false).toBe(false);
    expect(now.canPreorder).toBe(true);
    const plan = (await recommendFor({ ...need, preorder: true }, pabrik.unitId)).plans[0];
    expect(plan).toMatchObject({ complete: true });
    expect(plan.waitDays).toBeGreaterThan(0);

    const { orders } = await orderPlan(pabrik.user, pabrik.unitId, { ...need, preorder: true, strategy: plan.strategy, totalRp: plan.totalRp });
    const ditahan = async () => (await prisma.orderItem.findFirstOrThrow({ where: { orderId: orders[0].id } })).reservedG;
    expect(await ditahan()).toBe(20_000);
    await stockUp(bank, "HDPE", 25);
    expect(await ditahan()).toBe(45_000);
    await stockUp(bank, "HDPE", 25);
    expect(await ditahan()).toBe(60_000);
    expect(await stockOf(bank, "HDPE")).toMatchObject({ stockG: 70_000, reservedG: 60_000 });
    expect(await prisma.$transaction((tx) => balanceIssues(tx))).toEqual([]);
  });
});

describe("Koreksi", () => {
  it("opname menulis selisihnya dengan alasan, dan menandai yang besar", async () => {
    await stockUp(bank, "KARDUS", 200);
    expect(await createOpname(bank.user, bank.unitId, { materialCode: "KARDUS", weight: { weightG: 196_000 }, reason: "MENGERING" })).toMatchObject({ deltaG: -4_000, flagged: false });
    expect(await createOpname(bank.user, bank.unitId, { materialCode: "KARDUS", weight: { weightG: 150_000 }, reason: "LAINNYA", note: "Dimakan rayap" })).toMatchObject({ deltaG: -46_000, flagged: true });
    expect(await createOpname(bank.user, bank.unitId, { materialCode: "KARDUS", weight: { weightG: 151_000 }, reason: "SALAH_CATAT" })).toMatchObject({ deltaG: 1_000 });
    expect(await stockOf(bank, "KARDUS")).toMatchObject({ stockG: 151_000 });
    expect(await prisma.flag.count({ where: { kind: "OPNAME_BESAR" } })).toBe(1);
    expect(await prisma.$transaction((tx) => balanceIssues(tx))).toEqual([]);
  });

  it("setoran dibatalkan mengembalikan stok dan tabungan, kecuali barangnya sudah terjual", async () => {
    const c = await createCustomer(bank.user, bank.unitId, { name: "Budi", phone: null });
    const d = await createDeposit(bank.user, bank.unitId, { source: "NASABAH", customerId: c.id, payMode: "TABUNGAN", lines: [{ materialCode: "HDPE", weight: { weightG: 10_000 }, priceRp: 4000 }] });
    await voidDeposit(bank.user, bank.unitId, d.id, "Salah nasabah");
    expect(await stockOf(bank, "HDPE")).toMatchObject({ stockG: 0 });
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: c.id } })).savingsRp).toBe(0);
    await rejects(voidDeposit(bank.user, bank.unitId, d.id, "Lagi"), "SUDAH_BATAL");

    const jual = await stockUp(bank, "HDPE", 10);
    await sell(bank, pabrik, "HDPE", 5);
    await rejects(voidDeposit(bank.user, bank.unitId, jual.id, "Terlambat"), "SETORAN_TERPAKAI");
  });

  it("tabungan tidak bisa ditarik melebihi saldo", async () => {
    const c = await createCustomer(bank.user, bank.unitId, { name: "Ani", phone: null });
    await createDeposit(bank.user, bank.unitId, { source: "NASABAH", customerId: c.id, payMode: "TABUNGAN", lines: [{ materialCode: "LOGAM", weight: { weightG: 2_000 }, priceRp: 10_000 }] });
    expect(await withdraw(bank.user, bank.unitId, c.id, 15_000)).toEqual({ savingsRp: 5_000 });
    await expect(withdraw(bank.user, bank.unitId, c.id, 6_000)).rejects.toBeInstanceOf(AppError);
    await rejects(withdraw(pabrik.user, pabrik.unitId, c.id, 1_000), "NOT_FOUND");
  });
});

describe("Basis data sendiri menolak data yang tidak masuk akal", () => {
  it("stok minus, catatan stok yang diubah, dan setoran yang dihapus", async () => {
    const d = await stockUp(bank, "HDPE", 10);
    await expect(prisma.stock.updateMany({ where: { unitId: bank.unitId }, data: { stockG: -1 } })).rejects.toThrow(/violates check constraint/);
    await expect(prisma.stock.updateMany({ where: { unitId: bank.unitId }, data: { reservedG: 20_000 } })).rejects.toThrow(/violates check constraint/);
    await expect(prisma.stockMove.updateMany({ data: { deltaG: 1 } })).rejects.toThrow(/hanya boleh ditambah/);
    await expect(prisma.auditLog.deleteMany({})).rejects.toThrow(/hanya boleh ditambah/);
    await expect(prisma.deposit.delete({ where: { id: d.id } })).rejects.toThrow();
  });
});

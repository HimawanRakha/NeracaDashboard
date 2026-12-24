import { beforeAll, describe, expect, it } from "vitest";
import { verifyAuditChain } from "@/lib/audit";
import { createCustomer } from "@/lib/customers";
import { prisma } from "@/lib/db";
import { createDeposit } from "@/lib/deposits";
import { EXPORTS, openDataset, toCsv } from "@/lib/exports";
import { savePrice } from "@/lib/opname";
import { approveOrder, createOrders, listOrders } from "@/lib/orders";
import { recentMonths } from "@/lib/period";
import { receiveShipment, scanShipment, sendShipment } from "@/lib/shipments";
import { balanceIssues } from "@/lib/stock";
import { traceShipment } from "@/lib/trace";
import { makeUnit, rejects, resetDb, sell, stockOf, stockUp, type Who } from "../bantu";

let bank: Who, tps: Who, pengepul: Who, pabrik: Who;
beforeAll(async () => {
  await resetDb();
  bank = await makeUnit("BANK_SAMPAH", "Bank Sampah Uji");
  tps = await makeUnit("TPS3R", "TPS3R Uji", { district: "Jambangan" });
  pengepul = await makeUnit("PENGEPUL", "Pengepul Uji");
  pabrik = await makeUnit("RECYCLER", "Pabrik Uji");
});

describe("Dari setoran sampai pabrik", () => {
  let resi1 = "", resi2 = "";

  it("setoran nasabah menambah stok dan tabungan", async () => {
    const siti = await createCustomer(bank.user, bank.unitId, { name: "Siti Rahasia", phone: "081234567890" });
    await savePrice(bank.user, bank.unitId, { materialCode: "PET_BENING", buyPriceRp: 3000, sellPriceRp: 5000, listed: true, minOrderG: 1000 });
    const d = await createDeposit(bank.user, bank.unitId, { source: "NASABAH", customerId: siti.id, payMode: "TABUNGAN", lines: [{ materialCode: "PET_BENING", weight: { weightG: 60_000 } }] });
    expect(d).toMatchObject({ totalG: 60_000, totalRp: 180_000, savingsRp: 180_000 });
    expect(await stockOf(bank, "PET_BENING")).toMatchObject({ stockG: 60_000, reservedG: 0 });
  });

  it("pesanan menahan stok, lalu resi terbit saat disetujui", async () => {
    const [o] = await createOrders(pengepul.user, pengepul.unitId, [{ sellerId: bank.unitId, materialCode: "PET_BENING", weightG: 50_000 }]);
    expect(await stockOf(bank, "PET_BENING")).toMatchObject({ stockG: 60_000, reservedG: 50_000 });
    await rejects(approveOrder(pengepul.user, pengepul.unitId, o.id), "FORBIDDEN");
    resi1 = (await approveOrder(bank.user, bank.unitId, o.id)).code;
    expect(resi1).toMatch(/^CS-[2-9A-Z]{8}$/);
  });

  it("pengirim dan penerima sama-sama menimbang, dan penerima tidak melihat berat kirim lebih dulu", async () => {
    await sendShipment(bank.user, bank.unitId, resi1, { items: [{ materialCode: "PET_BENING", weight: { weightG: 50_000 } }] });
    const scan = await scanShipment(pengepul.unitId, resi1);
    expect(scan).toMatchObject({ next: "terima", blind: true });
    expect(scan.items[0].sentG).toBeNull();
    expect((await listOrders({ unitId: pengepul.unitId, side: "beli" }))[0].items[0].sentG).toBeNull();
    expect((await traceShipment(resi1))!.blind).toBe(true);

    // Lembaga lain tidak melihat berat, harga, atau kendaraannya, dan tidak bisa ikut menimbang.
    expect(await scanShipment(tps.unitId, resi1)).toMatchObject({ side: null, next: null, vehicle: null, items: [] });
    await rejects(sendShipment(tps.user, tps.unitId, resi1, { items: [{ materialCode: "PET_BENING", weight: { weightG: 50_000 } }] }), "BUKAN_KIRIMAN_ANDA");
    await rejects(receiveShipment(pabrik.user, pabrik.unitId, resi1, { items: [{ materialCode: "PET_BENING", weight: { weightG: 50_000 } }] }), "BUKAN_KIRIMAN_ANDA");

    const r = await receiveShipment(pengepul.user, pengepul.unitId, resi1, { items: [{ materialCode: "PET_BENING", weight: { weightG: 49_600 } }] });
    expect(r.items[0]).toMatchObject({ gapBp: -80, flagged: false });
    // Pembayaran mengikuti berat yang diterima, bukan yang dipesan.
    expect(r.finalRp).toBe(Math.round(49.6 * 5000));
    expect(await stockOf(bank, "PET_BENING")).toMatchObject({ stockG: 10_000, reservedG: 0 });
    expect(await stockOf(pengepul, "PET_BENING")).toMatchObject({ stockG: 49_600 });
    await rejects(receiveShipment(pengepul.user, pengepul.unitId, resi1, { items: [{ materialCode: "PET_BENING", weight: { weightG: 49_600 } }] }), "SUDAH_DITERIMA");
  });

  it("penjualan ulang membuat resi baru yang tetap menyebut asalnya", async () => {
    await stockUp(tps, "PET_BENING", 30, 5000);
    const lain = await sell(tps, pengepul, "PET_BENING", 30);
    await savePrice(pengepul.user, pengepul.unitId, { materialCode: "PET_BENING", sellPriceRp: 6500, listed: true, minOrderG: 1000 });
    resi2 = (await sell(pengepul, pabrik, "PET_BENING", 70)).resi;

    const t = (await traceShipment(resi2))!;
    expect(t.parents.map((p) => p.code).sort()).toEqual([resi1, lain.resi].sort());
    expect(t.origins.map((o) => o.unit.name).sort()).toEqual(["Bank Sampah Uji", "TPS3R Uji"]);
    // Yang masuk lebih dulu keluar lebih dulu: 49,6 kg dari bank sampah, sisanya dari TPS3R.
    const by = Object.fromEntries(t.origins.map((o) => [o.unit.name, o.grams!]));
    expect(by["TPS3R Uji"]).toBeCloseTo(20_400, -1);
    expect(by["Bank Sampah Uji"] + by["TPS3R Uji"]).toBeGreaterThan(69_900);
    expect((await traceShipment(resi1))!.children.map((c) => c.code)).toEqual([resi2]);
  });

  it("nama dan nomor HP nasabah tidak pernah keluar lewat lacak resi atau berkas unduhan", async () => {
    const f = { months: recentMonths(1) };
    const files = await Promise.all([openDataset(f), ...Object.values(EXPORTS).map((make) => make(f))]);
    const text = JSON.stringify(await traceShipment(resi2)) + files.map(toCsv).join("\n");
    expect(text).toContain("Bank Sampah Uji");
    expect(text).not.toContain("Siti");
    expect(text).not.toContain("081234567890");
  });
});

describe("Selisih berat", () => {
  it("menandai resi yang melewati batas jenisnya, dan bertanya dulu bila bedanya jauh sekali", async () => {
    await stockUp(tps, "LOGAM", 100, 12_000);
    const ok = await sell(tps, pabrik, "LOGAM", 40, 39.5);
    expect(ok.items[0].flagged).toBe(false);
    const lewat = await sell(tps, pabrik, "LOGAM", 40, 38);
    expect(lewat.items[0]).toMatchObject({ gapBp: -500, flagged: true });
    expect(await prisma.flag.count({ where: { kind: "SELISIH_BERAT", unitId: tps.unitId } })).toBe(1);

    const [o] = await createOrders(pabrik.user, pabrik.unitId, [{ sellerId: tps.unitId, materialCode: "LOGAM", weightG: 20_000 }]);
    const { code } = await approveOrder(tps.user, tps.unitId, o.id);
    await sendShipment(tps.user, tps.unitId, code, { items: [{ materialCode: "LOGAM", weight: { weightG: 20_000 } }] });
    await rejects(receiveShipment(pabrik.user, pabrik.unitId, code, { items: [{ materialCode: "LOGAM", weight: { weightG: 2_000 } }] }), "SELISIH_BESAR");
    await rejects(receiveShipment(pabrik.user, pabrik.unitId, code, { items: [{ materialCode: "LOGAM", weight: { weightG: 200_000 } }] }), "BERAT_TIDAK_WAJAR");
  });
});

it("Neraca stok seimbang dan rantai jejak utuh setelah semua transaksi", async () => {
  expect(await prisma.$transaction((tx) => balanceIssues(tx))).toEqual([]);
  expect(await verifyAuditChain()).toMatchObject({ ok: true });
});

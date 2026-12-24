import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { voidDeposit } from "@/lib/deposits";
import { importDeposits, importSchema, previewImport, voidImport, type ImportInput } from "@/lib/import/save";
import { createOpname } from "@/lib/opname";
import { dayKey } from "@/lib/period";
import { balanceIssues } from "@/lib/stock";
import { admin, makeUnit, rejects, resetDb, sell, stockOf, type Who } from "../bantu";

const ago = (n: number) => dayKey(new Date(Date.now() - n * 86_400_000));
const file = (rows: [number, ImportInput["rows"][number]["c"], number, string][]): ImportInput => ({ label: "desember.xlsx", rows: rows.map(([n, c, g, r]) => ({ d: ago(n), c, g, r })) });
const balanced = async () => expect(await prisma.$transaction((tx) => balanceIssues(tx))).toEqual([]);

describe("impor setoran", () => {
  let bs: Who, tps: Who, buyer: Who;
  const first = file([[5, "PET_BENING", 1500, "a"], [5, "PET_BENING", 1500, "a"], [5, "KARDUS", 10_000, "b"], [3, "PET_BENING", 2000, "c"]]);
  let id = "";
  beforeAll(async () => {
    await resetDb();
    bs = await makeUnit("BANK_SAMPAH", "Bank Sampah Impor");
    tps = await makeUnit("TPS3R", "TPS3R Impor");
    buyer = await makeUnit("RECYCLER", "Recycler Impor");
  });

  it("menambah stok, satu setoran per hari, berat ditandai diketik", async () => {
    expect(await previewImport(bs.unitId, first)).toMatchObject({ rows: 4, repeated: 0, counted: 0, totalG: 15_000 });
    expect(await prisma.deposit.count()).toBe(0);
    const r = await importDeposits(bs.user, bs.unitId, first);
    id = r.id;
    expect(r).toMatchObject({ rows: 4, days: 2, totalG: 15_000 });
    expect((await stockOf(bs, "PET_BENING")).stockG).toBe(5000);
    const deps = await prisma.deposit.findMany({ where: { unitId: bs.unitId }, orderBy: { at: "asc" }, include: { lines: true } });
    expect(deps.map((d) => [dayKey(d.at), d.totalG, d.customerId, d.source])).toEqual([[ago(5), 13_000, null, "NASABAH"], [ago(3), 2000, null, "NASABAH"]]);
    expect(deps.flatMap((d) => d.lines.map((l) => l.weightSource))).toEqual(["DIKETIK", "DIKETIK", "DIKETIK"]);
    await balanced();
  });

  it("berkas yang sama tidak menambah stok lagi, walau jenisnya dicocokkan berbeda", async () => {
    await rejects(importDeposits(bs.user, bs.unitId, first), "TIDAK_ADA_BARU");
    const again: ImportInput = { ...first, rows: first.rows.map((r) => (r.c === "KARDUS" ? { ...r, c: "PLASTIK_CAMPUR" as const } : r)) };
    expect(await previewImport(bs.unitId, again)).toMatchObject({ rows: 0, repeated: 4 });
    const longer = { ...first, rows: [...first.rows, ...file([[5, "PET_BENING", 1500, "a"], [1, "LOGAM", 700, "d"]]).rows] };
    expect(await importDeposits(bs.user, bs.unitId, longer)).toMatchObject({ rows: 2, repeated: 4, totalG: 2200 });
    await balanced();
  });

  it("dua kali simpan bersamaan hanya masuk sekali", async () => {
    const f = file([[2, "HDPE", 900, "x"]]);
    const res = await Promise.allSettled([importDeposits(bs.user, bs.unitId, f), importDeposits(bs.user, bs.unitId, f)]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await stockOf(bs, "HDPE")).stockG).toBe(900);
  });

  it("baris sebelum opname terakhir dilewati karena sudah ikut tertimbang", async () => {
    await createOpname(bs.user, bs.unitId, { materialCode: "HDPE", weight: { weightG: 5000 }, reason: "SALAH_CATAT" });
    expect(await previewImport(bs.unitId, file([[4, "HDPE", 800, "y"], [0, "HDPE", 300, "z"], [4, "KARDUS", 100, "y"]]))).toMatchObject({ rows: 1, counted: 2, totalG: 100 });
  });

  it("TPS3R mencatatnya sebagai hasil pilah, pengepul ditolak", async () => {
    await importDeposits(tps.user, tps.unitId, first);
    expect(await prisma.deposit.findMany({ where: { unitId: tps.unitId }, distinct: ["source"], select: { source: true } })).toEqual([{ source: "HASIL_PILAH" }]);
    const pgl = await makeUnit("PENGEPUL", "Pengepul Impor");
    await rejects(importDeposits(pgl.user, pgl.unitId, first), "SUMBER_TIDAK_COCOK");
  });

  it("impor yang keliru bisa dibatalkan lalu dimasukkan ulang", async () => {
    const imp = await prisma.importBatch.findFirstOrThrow({ where: { unitId: tps.unitId } });
    const dep = await prisma.deposit.findFirstOrThrow({ where: { importId: imp.id } });
    await rejects(voidDeposit(tps.user, tps.unitId, dep.id, "Salah jenis"), "DARI_IMPOR");
    await rejects(voidImport(bs.user, bs.unitId, imp.id, "Bukan milik saya"), "NOT_FOUND");
    await voidImport(tps.user, tps.unitId, imp.id, "Salah jenis");
    expect((await stockOf(tps, "PET_BENING")).stockG).toBe(0);
    expect(await prisma.deposit.count({ where: { importId: imp.id, voidedAt: null } })).toBe(0);
    await rejects(voidImport(tps.user, tps.unitId, imp.id, "Lagi"), "SUDAH_BATAL");
    expect((await importDeposits(tps.user, tps.unitId, first)).rows).toBe(4);
    await balanced();
  });

  it("impor yang barangnya sudah terjual tidak bisa dibatalkan", async () => {
    await prisma.stock.update({ where: { unitId_materialCode: { unitId: bs.unitId, materialCode: "KARDUS" } }, data: { sellPriceRp: 2000, listed: true, minOrderG: 1000 } });
    await sell(bs, buyer, "KARDUS", 4);
    await rejects(voidImport(bs.user, bs.unitId, id, "Terlambat"), "SETORAN_TERPAKAI");
    await balanced();
  });

  it("isi impor tidak bisa diubah atau dihapus langsung di basis data", async () => {
    await expect(prisma.$executeRaw`UPDATE "ImportBatch" SET "totalG" = 1 WHERE id = ${id}`).rejects.toThrow(/tidak dapat diubah/);
    await expect(prisma.$executeRaw`DELETE FROM "ImportBatch" WHERE id = ${id}`).rejects.toThrow();
  });

  it("menolak tanggal di luar rentang dan jejaknya tercatat", async () => {
    expect(importSchema.safeParse({ label: "a", rows: [{ d: ago(-2), c: "HDPE", g: 1, r: "" }] }).success).toBe(false);
    expect(importSchema.safeParse({ label: "a", rows: [{ d: ago(500), c: "HDPE", g: 1, r: "" }] }).success).toBe(false);
    expect(await prisma.auditLog.count({ where: { action: { in: ["setoran.diimpor", "setoran.impor_batal"] } } })).toBeGreaterThanOrEqual(5);
    expect(admin.role).toBe("ADMIN");
  });
});

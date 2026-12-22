import { afterAll, describe, expect, it } from "vitest";
import { prisma, type Tx } from "@/lib/db";
import { AuditBuffer, verifyAuditChain } from "@/lib/audit";
import { availableBatches, createClaimTx } from "@/lib/claims";
import { AppError } from "@/lib/errors";

/**
 * Tes integrasi terhadap basis data yang sudah dimigrasi dan di-seed.
 * Setiap perubahan dijalankan di dalam transaksi yang selalu di-rollback, sehingga tidak ada data yang tertinggal.
 * Dilewati bila DATABASE_URL tidak diisi.
 */
const ROLLBACK = Symbol("rollback");

async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await prisma
    .$transaction(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    })
    .catch((e) => {
      if (e !== ROLLBACK) throw e;
    });
}

/** Menjalankan SQL di savepoint agar galat trigger tidak membatalkan transaksi luar. */
async function expectSqlRejected(tx: Tx, sql: string, message: RegExp) {
  await tx.$executeRawUnsafe("SAVEPOINT uji");
  await expect(tx.$executeRawUnsafe(sql)).rejects.toThrow(message);
  await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT uji");
}

describe.skipIf(!process.env.DATABASE_URL)("penjaga basis data", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("rantai hash log audit utuh", async () => {
    const r = await verifyAuditChain();
    expect(r.reason).toBeNull();
    expect(r.ok).toBe(true);
    expect(r.count).toBeGreaterThan(0);
  });

  it("log audit hanya boleh ditambah", async () => {
    await inRollback(async (tx) => {
      await expectSqlRejected(tx, `UPDATE "AuditLog" SET action = 'dipalsukan' WHERE id = (SELECT min(id) FROM "AuditLog")`, /hanya boleh ditambah/);
      await expectSqlRejected(tx, `DELETE FROM "AuditLog" WHERE id = (SELECT min(id) FROM "AuditLog")`, /hanya boleh ditambah/);
    });
  });

  it("berat pembacaan tidak dapat diubah dan pembacaan terpakai tidak dapat dipakai ulang (V6)", async () => {
    const used = await prisma.reading.findFirst({ where: { usedBy: { not: null }, testRunId: null }, select: { id: true, usedBy: true } });
    expect(used).not.toBeNull();
    const other = used!.usedBy === "BATCH_INITIAL" ? "HANDOFF_SEND" : "BATCH_INITIAL";
    await inRollback(async (tx) => {
      await expectSqlRejected(tx, `UPDATE "Reading" SET "weightG" = "weightG" + 1 WHERE id = ${used!.id}`, /tidak dapat diubah/);
      await expectSqlRejected(tx, `UPDATE "Reading" SET "usedBy" = '${other}' WHERE id = ${used!.id}`, /sudah dipakai/);
      await expectSqlRejected(tx, `DELETE FROM "Reading" WHERE id = ${used!.id}`, /tidak boleh dihapus/);
    });
  });

  it("klaim tidak dapat dihapus", async () => {
    await inRollback(async (tx) => {
      const n = await tx.claim.count();
      if (n === 0) return;
      await expectSqlRejected(tx, `DELETE FROM "Claim" WHERE id = (SELECT id FROM "Claim" LIMIT 1)`, /tidak boleh dihapus/);
    });
  });

  it("registri klaim: tonase penuh lolos, satu gram berikutnya ditolak 409", async () => {
    const claimant = await prisma.user.findFirst({ where: { role: "CLAIMANT" } });
    expect(claimant).not.toBeNull();
    const batch = (await availableBatches({ includeTest: true })).find((b) => b.available.CAPAIAN_DAERAH > 0);
    expect(batch, "butuh minimal satu batch terverifikasi yang belum diklaim penuh").toBeDefined();

    await inRollback(async (tx) => {
      const base = { qr: batch!.qrCode, claimantId: claimant!.id, purpose: "CAPAIAN_DAERAH" as const, period: batch!.period, actor: { type: "USER" as const, id: claimant!.id } };
      const ok = await createClaimTx(tx, new AuditBuffer(), { ...base, amountG: batch!.available.CAPAIAN_DAERAH });
      expect(ok).toHaveLength(1);

      const err = await createClaimTx(tx, new AuditBuffer(), { ...base, amountG: 1 }).catch((e) => e);
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).status).toBe(409);
      expect((err as AppError).code).toBe("CLAIM_EXCEEDS_AVAILABLE");
    });

    // Rollback: tonase tersedia kembali seperti semula.
    const after = (await availableBatches({ includeTest: true })).find((b) => b.id === batch!.id);
    expect(after?.available.CAPAIAN_DAERAH).toBe(batch!.available.CAPAIAN_DAERAH);
  });
});

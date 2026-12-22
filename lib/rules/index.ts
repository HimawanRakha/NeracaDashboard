import type { CheckStatus, Status, Prisma } from "@prisma/client";
import type { Tx } from "../db";
import type { AuditBuffer, Actor } from "../audit";
import { SYSTEM_ACTOR } from "../audit";

export const RULES: Record<string, { name: string; when: string; failStatus: string }> = {
  V1: { name: "Selisih kirim–terima melebihi toleransi susut", when: "Serah terima selesai", failStatus: "Perlu Dicek" },
  V2: { name: "Keluar melebihi masuk + stok awal + toleransi", when: "Setiap pengiriman keluar", failStatus: "Perlu Dicek" },
  V3: { name: "Foto mirip foto batch lain", when: "Foto diunggah", failStatus: "Perlu Dicek" },
  V4: { name: "Lot memuat batch tanpa paspor atau QR tak dikenal", when: "Lot dibuat atau dipindai", failStatus: "Ditolak" },
  V5: { name: "Berat ≤ 0 atau di atas kapasitas stasiun", when: "Pembacaan diterima", failStatus: "Ditolak di API" },
  V6: { name: "Satu pembacaan dipakai dua transaksi", when: "Transaksi disimpan", failStatus: "Ditolak" },
  V7: { name: "Waktu terima lebih awal dari waktu kirim", when: "Serah terima selesai", failStatus: "Perlu Dicek" },
};

export type CheckObjectType = "BATCH" | "LOT" | "HANDOFF" | "PHOTO";

/**
 * Satu baris per aturan per objek; dihitung ulang saat data baru masuk.
 * Bila hasil berubah, keputusan peninjau sebelumnya dilepas agar ditinjau ulang.
 */
export async function upsertCheck(
  tx: Tx,
  audit: AuditBuffer,
  input: {
    ruleCode: string;
    ruleVersion: number;
    objectType: CheckObjectType;
    objectId: string;
    status: CheckStatus;
    detail: Prisma.InputJsonValue;
    testRunId?: string | null;
  },
  actor: Actor = SYSTEM_ACTOR,
) {
  const key = { ruleCode: input.ruleCode, objectType: input.objectType, objectId: input.objectId };
  const prev = await tx.checkResult.findUnique({ where: { ruleCode_objectType_objectId: key } });
  const statusChanged = !prev || prev.status !== input.status;
  const row = await tx.checkResult.upsert({
    where: { ruleCode_objectType_objectId: key },
    create: { ...key, ruleVersion: input.ruleVersion, status: input.status, detail: input.detail, testRunId: input.testRunId ?? null },
    update: {
      ruleVersion: input.ruleVersion,
      status: input.status,
      detail: input.detail,
      ...(statusChanged
        ? { resolvedAt: null, resolvedById: null, resolution: null, resolutionNote: null, createdAt: new Date() }
        : {}),
    },
  });
  if (statusChanged) {
    audit.push({
      actor,
      action: "check.evaluate",
      objectType: "CHECK",
      objectId: row.id,
      before: prev ? { status: prev.status } : null,
      after: { ruleCode: input.ruleCode, objectType: input.objectType, objectId: input.objectId, status: input.status, ruleVersion: input.ruleVersion },
    });
  }
  return row;
}

const RANK: Record<CheckStatus, number> = { PASS: 0, NEEDS_REVIEW: 1, REJECTED: 2 };

export function effectiveCheckStatus(c: { status: CheckStatus; resolvedAt: Date | null; resolution: string | null }): CheckStatus {
  if (c.status === "PASS") return "PASS";
  if (c.resolvedAt) return c.resolution === "REJECTED" ? "REJECTED" : "PASS";
  return c.status;
}

function worst(statuses: CheckStatus[]): CheckStatus {
  return statuses.reduce<CheckStatus>((w, s) => (RANK[s] > RANK[w] ? s : w), "PASS");
}

async function checksFor(tx: Tx, keys: { objectType: string; objectId: string }[]) {
  if (keys.length === 0) return [];
  return tx.checkResult.findMany({ where: { OR: keys } });
}

/**
 * Status batch = hasil terburuk dari aturan yang menyangkut batch itu: fotonya, serah terimanya,
 * lot tempatnya bergabung, dan serah terima lot itu. Batch baru Terverifikasi setelah pernah
 * ditimbang di kedua ujung serah terima (minimal satu serah terima diterima) tanpa temuan terbuka.
 */
export async function recomputeBatchStatus(tx: Tx, audit: AuditBuffer, batchId: string): Promise<Status> {
  const b = await tx.batch.findUniqueOrThrow({
    where: { id: batchId },
    include: {
      handoffs: { select: { id: true, receiveReadingId: true } },
      lotMember: { include: { lot: { include: { handoffs: { select: { id: true, receiveReadingId: true } } } } } },
    },
  });
  const lot = b.lotMember?.lot;
  const keys = [
    { objectType: "BATCH", objectId: b.id },
    ...(b.photoId ? [{ objectType: "PHOTO", objectId: b.photoId }] : []),
    ...b.handoffs.map((h) => ({ objectType: "HANDOFF", objectId: h.id })),
    ...(lot ? [{ objectType: "LOT", objectId: lot.id }, ...lot.handoffs.map((h) => ({ objectType: "HANDOFF", objectId: h.id }))] : []),
  ];
  const checks = await checksFor(tx, keys);
  const w = worst(checks.map(effectiveCheckStatus));
  const received = b.handoffs.some((h) => h.receiveReadingId !== null) || (lot?.handoffs.some((h) => h.receiveReadingId !== null) ?? false);
  const next: Status = w === "REJECTED" ? "REJECTED" : w === "NEEDS_REVIEW" ? "NEEDS_REVIEW" : received ? "VERIFIED" : "PENDING";
  if (next !== b.status) {
    await tx.batch.update({ where: { id: b.id }, data: { status: next } });
    audit.push({ actor: SYSTEM_ACTOR, action: "batch.status", objectType: "BATCH", objectId: b.id, before: { status: b.status }, after: { status: next } });
  }
  return next;
}

export async function recomputeLotStatus(tx: Tx, audit: AuditBuffer, lotId: string): Promise<Status> {
  const lot = await tx.lot.findUniqueOrThrow({
    where: { id: lotId },
    include: { handoffs: { select: { id: true, receiveReadingId: true } }, members: { select: { batchId: true } } },
  });
  const checks = await checksFor(tx, [
    { objectType: "LOT", objectId: lot.id },
    ...lot.handoffs.map((h) => ({ objectType: "HANDOFF", objectId: h.id })),
  ]);
  const w = worst(checks.map(effectiveCheckStatus));
  const received = lot.handoffs.some((h) => h.receiveReadingId !== null);
  const next: Status = w === "REJECTED" ? "REJECTED" : w === "NEEDS_REVIEW" ? "NEEDS_REVIEW" : received ? "VERIFIED" : "PENDING";
  if (next !== lot.status) {
    await tx.lot.update({ where: { id: lot.id }, data: { status: next } });
    audit.push({ actor: SYSTEM_ACTOR, action: "lot.status", objectType: "LOT", objectId: lot.id, before: { status: lot.status }, after: { status: next } });
  }
  for (const m of lot.members) await recomputeBatchStatus(tx, audit, m.batchId);
  return next;
}

/** Menghitung ulang status objek yang terkait dengan sebuah hasil aturan. */
export async function recomputeForCheck(tx: Tx, audit: AuditBuffer, objectType: string, objectId: string) {
  if (objectType === "BATCH") return recomputeBatchStatus(tx, audit, objectId);
  if (objectType === "LOT") return recomputeLotStatus(tx, audit, objectId);
  if (objectType === "PHOTO") {
    const b = await tx.batch.findUnique({ where: { photoId: objectId }, select: { id: true } });
    if (b) await recomputeBatchStatus(tx, audit, b.id);
    return;
  }
  if (objectType === "HANDOFF") {
    const h = await tx.handoff.findUnique({ where: { id: objectId }, select: { batchId: true, lotId: true } });
    if (h?.batchId) await recomputeBatchStatus(tx, audit, h.batchId);
    if (h?.lotId) await recomputeLotStatus(tx, audit, h.lotId);
  }
}

import type { Grade } from "@prisma/client";
import type { Tx } from "./db";
import { AppError, Errors } from "./errors";
import type { Actor, AuditBuffer } from "./audit";
import { consumeReading } from "./readings";
import { newQrCode } from "./qr";
import { activeRuleConfig } from "./rules/config";
import { recomputeBatchStatus } from "./rules";

export type CreateBatchInput = {
  actor: Actor;
  userId: string;
  unitId: string;
  readingId: bigint;
  photoId?: string | null;
  categoryCode: string;
  grade: Grade;
  depositorId?: string | null;
  /** Usulan kamera yang dicatat; bila tidak diisi diambil dari foto. */
  cvSuggested?: string | null;
  flowStartedAt: Date;
  testRunId?: string | null;
  /** Hanya untuk seed/skenario: waktu terbit QR. */
  at?: Date;
  skipFreshness?: boolean;
};

/** Alur A — setoran baru: berat awal wajib berasal dari pembacaan timbangan unit ini. */
export async function createBatch(tx: Tx, audit: AuditBuffer, input: CreateBatchInput) {
  const unit = await tx.unit.findUnique({ where: { id: input.unitId } });
  if (!unit) throw Errors.notFound("Unit");
  if (unit.type !== "BANK_SAMPAH" && unit.type !== "TPS3R") {
    throw new AppError(422, "UNIT_TYPE", "Setoran baru hanya dicatat di bank sampah atau TPS3R");
  }
  const category = await tx.materialCategory.findUnique({ where: { code: input.categoryCode } });
  if (!category || !category.active) throw Errors.invalid(`Kategori ${input.categoryCode} tidak dikenal atau tidak aktif`);

  if (input.depositorId) {
    const dep = await tx.depositor.findUnique({ where: { id: input.depositorId } });
    if (!dep || dep.unitId !== input.unitId) throw Errors.invalid("Nasabah tidak terdaftar di unit ini");
    if (!dep.consent) {
      throw new AppError(422, "DEPOSITOR_NO_CONSENT", `Nasabah ${dep.code} belum memberi persetujuan pencatatan data. Catat persetujuannya dahulu.`);
    }
  }

  if (input.photoId) {
    const photo = await tx.photo.findUnique({ where: { id: input.photoId }, include: { batch: { select: { qrCode: true } } } });
    if (!photo) throw Errors.notFound("Foto");
    if (photo.batch) throw new AppError(409, "PHOTO_ALREADY_USED", `Foto ini sudah dipakai batch ${photo.batch.qrCode}`);
  }

  const cfg = await activeRuleConfig(tx);
  const reading = await consumeReading(tx, audit, input.readingId, "BATCH_INITIAL", {
    unitId: input.unitId,
    maxAgeSec: input.skipFreshness ? undefined : cfg.params.readingMaxUseSec,
    actorId: input.actor.id,
    actorType: input.actor.type === "SYSTEM" ? "SYSTEM" : "USER",
  });

  const photo = input.photoId ? await tx.photo.findUnique({ where: { id: input.photoId } }) : null;
  const cvTop = (photo?.cvTop as { label: string; p: number }[] | null) ?? null;
  const qrCode = await newQrCode(tx, "B");
  const batch = await tx.batch.create({
    data: {
      qrCode,
      originUnitId: input.unitId,
      currentUnitId: input.unitId,
      depositorId: input.depositorId ?? null,
      categoryCode: input.categoryCode,
      grade: input.grade,
      initialWeightG: reading.weightG,
      initialReadingId: reading.id,
      photoId: input.photoId ?? null,
      cvSuggested: input.cvSuggested !== undefined ? input.cvSuggested : (cvTop?.[0]?.label ?? null),
      flowStartedAt: input.flowStartedAt,
      createdById: input.userId,
      testRunId: input.testRunId ?? null,
      ...(input.at ? { createdAt: input.at } : {}),
    },
  });
  audit.push({
    actor: input.actor,
    action: "batch.create",
    objectType: "BATCH",
    objectId: batch.id,
    after: {
      qrCode,
      unitId: input.unitId,
      categoryCode: input.categoryCode,
      grade: input.grade,
      initialWeightG: reading.weightG,
      readingId: reading.id.toString(),
      photoId: input.photoId ?? null,
      cvSuggested: batch.cvSuggested,
      operatorChoice: input.categoryCode,
    },
  });
  const status = await recomputeBatchStatus(tx, audit, batch.id);
  return { ...batch, status };
}

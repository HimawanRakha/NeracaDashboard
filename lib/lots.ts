import type { Tx } from "./db";
import { AppError, Errors } from "./errors";
import type { Actor, AuditBuffer } from "./audit";
import { consumeReading } from "./readings";
import { newQrCode } from "./qr";
import { activeRuleConfig } from "./rules/config";
import { upsertCheck, recomputeLotStatus } from "./rules";
import { checkV4, v4Error } from "./rules/v4";

export type CreateLotInput = {
  actor: Actor;
  userId: string;
  unitId: string;
  qrCodes: string[];
  readingId: bigint;
  testRunId?: string | null;
  at?: Date;
  skipFreshness?: boolean;
};

/** Alur D — gabung beberapa batch sekategori menjadi lot baru dengan QR sendiri. Menjalankan V4. */
export async function createLot(tx: Tx, audit: AuditBuffer, input: CreateLotInput) {
  const unit = await tx.unit.findUnique({ where: { id: input.unitId } });
  if (!unit) throw Errors.notFound("Unit");
  if (unit.type !== "PENGEPUL") throw new AppError(422, "UNIT_TYPE", "Penggabungan lot dilakukan di unit pengepul");
  if (input.qrCodes.length < 1) throw Errors.invalid("Pindai minimal satu batch");

  const v4 = await checkV4(tx, input.unitId, input.qrCodes);
  if (!v4.ok) throw v4Error(v4.problems);

  const cfg = await activeRuleConfig(tx);
  const reading = await consumeReading(tx, audit, input.readingId, "LOT_INITIAL", {
    unitId: input.unitId,
    maxAgeSec: input.skipFreshness ? undefined : cfg.params.readingMaxUseSec,
    actorId: input.actor.id,
    actorType: input.actor.type === "SYSTEM" ? "SYSTEM" : "USER",
  });

  const qrCode = await newQrCode(tx, "L");
  const lot = await tx.lot.create({
    data: {
      qrCode,
      unitId: input.unitId,
      currentUnitId: input.unitId,
      categoryCode: v4.categoryCode!,
      weightG: reading.weightG,
      readingId: reading.id,
      createdById: input.userId,
      testRunId: input.testRunId ?? null,
      ...(input.at ? { createdAt: input.at } : {}),
      members: { create: v4.batches.map((b) => ({ batchId: b.id })) },
    },
  });
  audit.push({
    actor: input.actor,
    action: "lot.create",
    objectType: "LOT",
    objectId: lot.id,
    after: { qrCode, unitId: input.unitId, categoryCode: lot.categoryCode, weightG: reading.weightG, members: v4.qrCodes, readingId: reading.id.toString() },
  });
  await upsertCheck(tx, audit, {
    ruleCode: "V4",
    ruleVersion: cfg.version,
    objectType: "LOT",
    objectId: lot.id,
    status: "PASS",
    detail: { members: v4.qrCodes, memberCount: v4.qrCodes.length },
    testRunId: input.testRunId ?? null,
  });
  const status = await recomputeLotStatus(tx, audit, lot.id);
  return { ...lot, status, memberQrs: v4.qrCodes };
}

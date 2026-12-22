import type { Tx } from "./db";
import { AppError, Errors } from "./errors";
import type { Actor, AuditBuffer } from "./audit";
import { consumeReading, effectiveTime } from "./readings";
import { normalizeQr, qrKind } from "./qr";
import { activeRuleConfig, toleranceFor } from "./rules/config";
import { upsertCheck, recomputeBatchStatus, recomputeLotStatus } from "./rules";
import { evaluateV1 } from "./rules/v1";
import { evaluateV2 } from "./rules/v2";
import { evaluateV7 } from "./rules/v7";

/** Mencari batch atau lot dari kode QR (V4: QR tidak dikenal ditolak). */
export async function resolveQr(tx: Tx, raw: string) {
  const qr = normalizeQr(raw);
  const kind = qrKind(qr);
  if (kind === "BATCH") {
    const batch = await tx.batch.findUnique({ where: { qrCode: qr }, include: { lotMember: { include: { lot: true } } } });
    if (batch) return { kind: "BATCH" as const, qr, batch, lot: null };
  } else if (kind === "LOT") {
    const lot = await tx.lot.findUnique({ where: { qrCode: qr } });
    if (lot) return { kind: "LOT" as const, qr, batch: null, lot };
  }
  throw Errors.qrUnknown(qr);
}

export type SendInput = {
  actor: Actor;
  userId: string;
  fromUnitId: string;
  toUnitId: string;
  qr: string;
  readingId: bigint;
  testRunId?: string | null;
  at?: Date;
  skipFreshness?: boolean;
};

/** Alur B — kirim batch atau lot ke unit tujuan; berat kirim terkunci ke serah terima. Menjalankan V2. */
export async function sendHandoff(tx: Tx, audit: AuditBuffer, input: SendInput) {
  const obj = await resolveQr(tx, input.qr);
  if (input.toUnitId === input.fromUnitId) throw Errors.invalid("Unit tujuan harus berbeda dari unit pengirim");
  const toUnit = await tx.unit.findUnique({ where: { id: input.toUnitId } });
  if (!toUnit) throw Errors.notFound("Unit tujuan");

  let categoryCode: string;
  let objectId: string;
  if (obj.kind === "BATCH") {
    const b = obj.batch;
    if (b.lotMember) {
      throw new AppError(422, "BATCH_IN_LOT", `Batch ini sudah tergabung di lot ${b.lotMember.lot.qrCode}. Pindai QR lot untuk mengirim.`);
    }
    if (b.currentUnitId !== input.fromUnitId) throw new AppError(422, "NOT_AT_UNIT", "Batch ini tidak sedang berada di unit Anda");
    if (b.status === "REJECTED") throw new AppError(422, "OBJECT_REJECTED", "Batch berstatus Ditolak dan tidak dapat dikirim");
    categoryCode = b.categoryCode;
    objectId = b.id;
  } else {
    const l = obj.lot;
    if (l.currentUnitId !== input.fromUnitId) throw new AppError(422, "NOT_AT_UNIT", "Lot ini tidak sedang berada di unit Anda");
    if (l.status === "REJECTED") throw new AppError(422, "OBJECT_REJECTED", "Lot berstatus Ditolak dan tidak dapat dikirim");
    categoryCode = l.categoryCode;
    objectId = l.id;
  }

  const open = await tx.handoff.findFirst({
    where: { ...(obj.kind === "BATCH" ? { batchId: objectId } : { lotId: objectId }), receiveReadingId: null },
    include: { toUnit: true },
  });
  if (open) throw new AppError(409, "IN_TRANSIT", `Sudah ada pengiriman yang belum diterima ke ${open.toUnit.name}`);

  const cfg = await activeRuleConfig(tx);
  const reading = await consumeReading(tx, audit, input.readingId, "HANDOFF_SEND", {
    unitId: input.fromUnitId,
    maxAgeSec: input.skipFreshness ? undefined : cfg.params.readingMaxUseSec,
    actorId: input.actor.id,
    actorType: input.actor.type === "SYSTEM" ? "SYSTEM" : "USER",
  });

  const handoff = await tx.handoff.create({
    data: {
      objectType: obj.kind,
      batchId: obj.kind === "BATCH" ? objectId : null,
      lotId: obj.kind === "LOT" ? objectId : null,
      fromUnitId: input.fromUnitId,
      toUnitId: input.toUnitId,
      sendReadingId: reading.id,
      sentById: input.userId,
      testRunId: input.testRunId ?? null,
      ...(input.at ? { sentAt: input.at } : {}),
    },
  });
  audit.push({
    actor: input.actor,
    action: "handoff.send",
    objectType: "HANDOFF",
    objectId: handoff.id,
    after: { object: obj.kind, qr: obj.qr, fromUnitId: input.fromUnitId, toUnitId: input.toUnitId, sendG: reading.weightG, readingId: reading.id.toString() },
  });

  const tol = await toleranceFor(tx, categoryCode, cfg);
  const v2 = await evaluateV2(tx, input.fromUnitId, categoryCode, handoff.sentAt, tol);
  await upsertCheck(tx, audit, {
    ruleCode: "V2",
    ruleVersion: cfg.version,
    objectType: "HANDOFF",
    objectId: handoff.id,
    status: v2.status,
    detail: v2.detail,
    testRunId: input.testRunId ?? null,
  });
  if (obj.kind === "BATCH") await recomputeBatchStatus(tx, audit, objectId);
  else await recomputeLotStatus(tx, audit, objectId);

  return { handoff, qr: obj.qr, objectType: obj.kind, sendG: reading.weightG, v2 };
}

export type ReceiveInput = {
  actor: Actor;
  userId: string;
  unitId: string;
  handoffId: string;
  readingId: bigint;
  at?: Date;
  skipFreshness?: boolean;
};

/** Alur C — terima; berat terima terkunci, lalu V1 dan V7 dijalankan dan hasilnya langsung dikembalikan. */
export async function receiveHandoff(tx: Tx, audit: AuditBuffer, input: ReceiveInput) {
  const h = await tx.handoff.findUnique({
    where: { id: input.handoffId },
    include: { sendReading: true, batch: true, lot: { include: { members: true } }, fromUnit: true },
  });
  if (!h) throw Errors.notFound("Serah terima");
  if (h.toUnitId !== input.unitId) throw new AppError(403, "NOT_RECIPIENT", "Kiriman ini ditujukan ke unit lain");
  if (h.receiveReadingId) throw new AppError(409, "ALREADY_RECEIVED", "Kiriman ini sudah diterima");

  const cfg = await activeRuleConfig(tx);
  const reading = await consumeReading(tx, audit, input.readingId, "HANDOFF_RECEIVE", {
    unitId: input.unitId,
    maxAgeSec: input.skipFreshness ? undefined : cfg.params.readingMaxUseSec,
    actorId: input.actor.id,
    actorType: input.actor.type === "SYSTEM" ? "SYSTEM" : "USER",
  });
  const receivedAt = input.at ?? new Date();
  const updated = await tx.handoff.update({
    where: { id: h.id },
    data: { receiveReadingId: reading.id, receivedAt, receivedById: input.userId },
  });
  audit.push({
    actor: input.actor,
    action: "handoff.receive",
    objectType: "HANDOFF",
    objectId: h.id,
    before: { receiveReadingId: null },
    after: { receiveG: reading.weightG, readingId: reading.id.toString(), toUnitId: input.unitId },
  });

  // Objek berpindah ke unit penerima.
  if (h.batchId) {
    await tx.batch.update({ where: { id: h.batchId }, data: { currentUnitId: h.toUnitId } });
  } else if (h.lotId && h.lot) {
    await tx.lot.update({ where: { id: h.lotId }, data: { currentUnitId: h.toUnitId } });
    await tx.batch.updateMany({ where: { id: { in: h.lot.members.map((m) => m.batchId) } }, data: { currentUnitId: h.toUnitId } });
  }

  const categoryCode = h.batch?.categoryCode ?? h.lot!.categoryCode;
  const tol = await toleranceFor(tx, categoryCode, cfg);
  const v1 = evaluateV1(h.sendReading.weightG, reading.weightG, tol);
  const v7 = evaluateV7(effectiveTime(h.sendReading), effectiveTime(reading));
  const testRunId = h.testRunId;
  await upsertCheck(tx, audit, { ruleCode: "V1", ruleVersion: cfg.version, objectType: "HANDOFF", objectId: h.id, status: v1.status, detail: v1.detail, testRunId });
  await upsertCheck(tx, audit, { ruleCode: "V7", ruleVersion: cfg.version, objectType: "HANDOFF", objectId: h.id, status: v7.status, detail: v7.detail, testRunId });

  const status = h.batchId ? await recomputeBatchStatus(tx, audit, h.batchId) : await recomputeLotStatus(tx, audit, h.lotId!);
  return {
    handoff: updated,
    objectType: h.objectType,
    qr: h.batch?.qrCode ?? h.lot!.qrCode,
    status,
    sendG: h.sendReading.weightG,
    receiveG: reading.weightG,
    v1,
    v7,
  };
}

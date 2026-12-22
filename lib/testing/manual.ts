import type { Prisma, TestRun } from "@prisma/client";
import { prisma } from "../db";
import { AppError, Errors } from "../errors";
import { withTx, type Actor } from "../audit";
import { consumeReading } from "../readings";
import { normalizeQr } from "../qr";
import { addRecordTx } from "./runs";

type J = Record<string, unknown>;
const pj = (v: unknown) => v as Prisma.InputJsonValue;

async function latestFor(stationId: string, maxAgeSec: number, unusedOnly: boolean) {
  return prisma.reading.findFirst({
    where: {
      stationId,
      stable: true,
      receivedAt: { gte: new Date(Date.now() - maxAgeSec * 1000) },
      ...(unusedOnly ? { usedBy: null } : {}),
    },
    orderBy: [{ receivedAt: "desc" }, { seq: "desc" }],
  });
}

/** SCALE_ACCURACY — beban acuan diletakkan, pembacaan stabil terbaru dikunci sebagai bukti uji. */
async function recordAccuracy(run: TestRun, body: J, actor: Actor) {
  const referenceG = Number(body.referenceG);
  if (!Number.isInteger(referenceG) || referenceG <= 0) throw Errors.invalid("Pilih beban acuan dalam gram");
  const reading = body.readingId ? await prisma.reading.findUnique({ where: { id: BigInt(String(body.readingId)) } }) : await latestFor(run.stationId!, 60, true);
  if (!reading || reading.stationId !== run.stationId) {
    throw new AppError(422, "NO_READING", "Belum ada pembacaan stabil dari stasiun ini dalam 60 detik terakhir. Letakkan beban, tunggu angka stabil, lalu simpan.");
  }
  const existing = await prisma.testRecord.count({ where: { runId: run.id, input: { path: ["referenceG"], equals: referenceG } } });
  return withTx(async (tx, audit) => {
    await consumeReading(tx, audit, reading.id, "TEST", { actorId: actor.id, actorType: "USER" });
    const errorG = reading.weightG - referenceG;
    const r = await addRecordTx(tx, run.id, {
      label: `beban ${referenceG / 1000} kg ulangan ${existing + 1}`,
      input: pj({ referenceG, repetition: existing + 1 }),
      observed: pj({ readingG: reading.weightG, errorG, errorPct: Math.round((errorG / referenceG) * 100_000) / 1000, sent: "201 Tersimpan", seq: reading.seq }),
      pass: null,
      readingId: reading.id,
    });
    audit.push({ actor, action: "test.record", objectType: "TEST_RUN", objectId: run.id, after: { seq: r.seq, referenceG, readingG: reading.weightG } });
    return r;
  });
}

/** SCALE_STABILITY — direkam otomatis setiap menit dari pembacaan terbaru (tidak dikunci). */
async function recordStability(run: TestRun, body: J, actor: Actor) {
  const reading = await latestFor(run.stationId!, 90, false);
  if (!reading) throw new AppError(422, "NO_READING", "Stasiun tidak mengirim pembacaan dalam 90 detik terakhir. Periksa koneksi stasiun.");
  const first = await prisma.testRecord.findFirst({ where: { runId: run.id }, orderBy: { seq: "asc" } });
  const startG = first ? Number((first.observed as J).readingG) : reading.weightG;
  const count = await prisma.testRecord.count({ where: { runId: run.id } });
  const minute = body.minute !== undefined ? Number(body.minute) : count;
  return withTx(async (tx, audit) => {
    const r = await addRecordTx(tx, run.id, {
      label: `menit ke-${minute}`,
      input: pj({ minute, loadG: (run.config as J).loadG ?? null }),
      observed: pj({ readingG: reading.weightG, diffFromStartG: reading.weightG - startG, seq: reading.seq, receivedAt: reading.receivedAt.toISOString() }),
      readingId: reading.id,
    });
    audit.push({ actor, action: "test.record", objectType: "TEST_RUN", objectId: run.id, after: { seq: r.seq, minute, readingG: reading.weightG } });
    return r;
  });
}

/** INTEGRATION — satu transaksi alat asli: batch harus melalui timbang, batch, serah terima, hingga status final. */
async function recordIntegration(run: TestRun, body: J, actor: Actor) {
  const qr = normalizeQr(String(body.batchQr ?? ""));
  const batch = await prisma.batch.findUnique({
    where: { qrCode: qr },
    include: {
      initialReading: { include: { station: true } },
      handoffs: { include: { sendReading: { include: { station: true } }, receiveReading: { include: { station: true } } } },
    },
  });
  if (!batch) throw Errors.qrUnknown(qr);
  const readings = [
    { step: "batch", r: batch.initialReading },
    ...batch.handoffs.flatMap((h) => [
      { step: "kirim", r: h.sendReading },
      ...(h.receiveReading ? [{ step: "terima", r: h.receiveReading }] : []),
    ]),
  ];
  const realStation = readings.some((x) => x.r.stationId === run.stationId && !x.r.station.isSimulator);
  const received = batch.handoffs.some((h) => h.receiveReading);
  const finalStatus = batch.status;
  const complete = realStation && received && (finalStatus === "VERIFIED" || finalStatus === "NEEDS_REVIEW");
  const count = await prisma.testRecord.count({ where: { runId: run.id } });
  return withTx(async (tx, audit) => {
    const r = await addRecordTx(tx, run.id, {
      label: `Transaksi ${count + 1}`,
      input: pj({ transaction: count + 1, batchQr: qr }),
      expected: pj({ realStation: true, received: true, finalStatus: "VERIFIED" }),
      observed: pj({
        readings: readings.map((x) => ({ step: x.step, readingId: x.r.id.toString(), stationId: x.r.stationId, isSimulator: x.r.station.isSimulator, weightG: x.r.weightG })),
        realStation,
        received,
        finalStatus,
      }),
      pass: complete,
      readingId: batch.initialReadingId,
    });
    audit.push({ actor, action: "test.record", objectType: "TEST_RUN", objectId: run.id, after: { seq: r.seq, batchQr: qr, finalStatus } });
    return r;
  });
}

export async function recordManual(run: TestRun, body: J, actor: Actor) {
  switch (run.kind) {
    case "SCALE_ACCURACY":
      return recordAccuracy(run, body, actor);
    case "SCALE_STABILITY":
      return recordStability(run, body, actor);
    case "INTEGRATION":
      return recordIntegration(run, body, actor);
    default:
      throw new AppError(422, "NOT_MANUAL", "Uji ini dijalankan otomatis; gunakan tombol Jalankan skenario");
  }
}

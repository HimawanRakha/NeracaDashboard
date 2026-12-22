import type { Prisma, TestKind } from "@prisma/client";
import { prisma, type Tx } from "../db";
import { AppError, Errors } from "../errors";
import { withTx, type Actor } from "../audit";
import { activeRuleConfig } from "../rules/config";
import { cvStatus } from "../cv";
import { KIND_META } from "./kinds";
import { computeSummary } from "./summaries";

export async function openRun(input: {
  kind: TestKind;
  title?: string;
  config?: Record<string, unknown>;
  stationId?: string | null;
  notes?: string | null;
  userId: string;
  actor: Actor;
}) {
  const meta = KIND_META[input.kind];
  let firmware: string | null = null;
  if (meta.needsStation) {
    if (!input.stationId) throw Errors.invalid("Pilih stasiun timbang untuk uji ini");
    const st = await prisma.station.findUnique({ where: { id: input.stationId } });
    if (!st) throw Errors.notFound("Stasiun");
    firmware = st.firmware;
    const other = await prisma.testRun.findFirst({ where: { state: "RUNNING", stationId: st.id } });
    if (other) throw new AppError(409, "STATION_BUSY", `Stasiun ${st.id} sedang dipakai uji ${other.code}. Tutup uji itu dahulu.`);
  }
  const cfg = await activeRuleConfig();
  const cv = await cvStatus();
  return withTx(async (tx, audit) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"testrun:" + meta.codePrefix}))`;
    const count = await tx.testRun.count({ where: { code: { startsWith: `UJI-${meta.codePrefix}-` } } });
    const code = `UJI-${meta.codePrefix}-${String(count + 1).padStart(2, "0")}`;
    const run = await tx.testRun.create({
      data: {
        code,
        kind: input.kind,
        title: input.title?.trim() || meta.title,
        config: { ...meta.defaultConfig, ...(input.config ?? {}) } as Prisma.InputJsonValue,
        ruleVersion: cfg.version,
        modelVersion: cv.loaded ? cv.version : null,
        firmware,
        stationId: input.stationId ?? null,
        startedById: input.userId,
        notes: input.notes ?? null,
      },
    });
    audit.push({ actor: input.actor, action: "test.open", objectType: "TEST_RUN", objectId: run.id, after: { code, kind: input.kind, config: run.config } });
    return run;
  });
}

export async function getRunningRun(runId: string) {
  const run = await prisma.testRun.findUnique({ where: { id: runId } });
  if (!run) throw Errors.notFound("Uji");
  if (run.state !== "RUNNING") throw new AppError(409, "RUN_CLOSED", `Uji ${run.code} sudah ditutup dan tidak dapat diubah`);
  return run;
}

export type RecordInput = {
  label?: string | null;
  input: Prisma.InputJsonValue;
  expected?: Prisma.InputJsonValue | null;
  observed: Prisma.InputJsonValue;
  pass?: boolean | null;
  readingId?: bigint | null;
  photoId?: string | null;
};

/** Menambah satu baris rekaman; nomor baris berurutan per uji. */
export async function addRecordTx(tx: Tx, runId: string, r: RecordInput) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"testrec:" + runId}))`;
  const last = await tx.testRecord.findFirst({ where: { runId }, orderBy: { seq: "desc" }, select: { seq: true } });
  return tx.testRecord.create({
    data: {
      runId,
      seq: (last?.seq ?? 0) + 1,
      label: r.label ?? null,
      input: r.input,
      expected: r.expected ?? undefined,
      observed: r.observed,
      pass: r.pass ?? null,
      readingId: r.readingId ?? null,
      photoId: r.photoId ?? null,
    },
  });
}

export async function addRecord(runId: string, r: RecordInput, actor: Actor) {
  return withTx(async (tx, audit) => {
    const rec = await addRecordTx(tx, runId, r);
    audit.push({ actor, action: "test.record", objectType: "TEST_RUN", objectId: runId, after: { seq: rec.seq, label: rec.label, pass: rec.pass } });
    return rec;
  });
}

/** Menutup uji: ringkasan dihitung, status menjadi FINISHED, sejak itu uji tidak dapat diubah. */
export async function finishRun(runId: string, actor: Actor, opts: { abort?: boolean; notes?: string } = {}) {
  const run = await getRunningRun(runId);
  const records = await prisma.testRecord.findMany({ where: { runId }, orderBy: { seq: "asc" } });
  const summary = computeSummary(run, records);
  return withTx(async (tx, audit) => {
    const updated = await tx.testRun.update({
      where: { id: runId },
      data: {
        state: opts.abort ? "ABORTED" : "FINISHED",
        finishedAt: new Date(),
        summary: summary as Prisma.InputJsonValue,
        ...(opts.notes ? { notes: [run.notes, opts.notes].filter(Boolean).join("\n") } : {}),
      },
    });
    audit.push({ actor, action: opts.abort ? "test.abort" : "test.finish", objectType: "TEST_RUN", objectId: runId, before: { state: "RUNNING" }, after: { state: updated.state, summary } });
    return updated;
  });
}

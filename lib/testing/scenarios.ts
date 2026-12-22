import type { Prisma, TestRun } from "@prisma/client";
import sharp from "sharp";
import { prisma } from "../db";
import { AppError } from "../errors";
import { withTx, type Actor } from "../audit";
import { ingestReadings } from "../readings";
import { createBatch } from "../batches";
import { createClaim } from "../claims";
import { recommendForLot } from "../matching";
import { savePhoto, readPhotoFile } from "../photos";
import { classify } from "../cv";
import { unitCategoryFlows } from "../balance";
import { monthKey, monthRange } from "../period";
import { addRecord } from "./runs";
import {
  makeBatch,
  makeLot,
  receiveObj,
  sendObj,
  simReading,
  syntheticImage,
  testUnits,
  type ScenarioCtx,
} from "./fixtures";

type J = Record<string, unknown>;
const pj = (v: unknown) => v as Prisma.InputJsonValue;

async function rec(ctx: ScenarioCtx, r: { label: string; input: J; expected?: J | null; observed: J; pass?: boolean | null; readingId?: bigint | null; photoId?: string | null }) {
  return addRecord(
    ctx.run.id,
    { label: r.label, input: pj(r.input), expected: r.expected ? pj(r.expected) : null, observed: pj(r.observed), pass: r.pass ?? null, readingId: r.readingId ?? null, photoId: r.photoId ?? null },
    ctx.actor,
  );
}

function errInfo(e: unknown) {
  if (e instanceof AppError) return { httpCode: e.status, code: e.code, message: e.message };
  return { httpCode: 500, code: "INTERNAL", message: (e as Error).message };
}

/* ------------------------------------------------------------------ CHAIN_TRACE */

async function chainTrace(ctx: ScenarioCtx) {
  const n = Math.min(100, Math.max(1, Number((ctx.run.config as J).batches ?? 20)));
  const t = await testUnits();
  const cats = ["PET_BENING", "HDPE"];
  const batches: { qr: string; id: string; origin: string; cat: string }[] = [];
  // 1) Setoran di dua bank sampah, dikirim dan diterima di pengepul.
  for (let i = 0; i < n; i++) {
    const origin = i % 2 === 0 ? "BS-UJI-01" : "BS-UJI-02";
    const cat = cats[i % cats.length];
    const w = 2000 + ((i * 7919) % 13000);
    const b = await makeBatch(ctx, t, origin, cat, w, { image: await syntheticImage(ctx.run.id.length * 1000 + i * 31 + 7) });
    const s = await sendObj(ctx, t, b.qrCode, origin, "PG-UJI-01", w);
    await receiveObj(ctx, t, s.handoff.id, "PG-UJI-01", w - Math.round(w * 0.005));
    batches.push({ qr: b.qrCode, id: b.id, origin, cat });
  }
  // 2) Pengepul menggabungkan per kategori lalu mengirim lot ke recycler.
  for (const cat of cats) {
    const members = batches.filter((b) => b.cat === cat);
    if (members.length === 0) continue;
    const weights = await prisma.batch.findMany({ where: { id: { in: members.map((m) => m.id) } }, select: { initialWeightG: true } });
    const lotW = Math.round(weights.reduce((s, b) => s + b.initialWeightG, 0) * 0.99);
    const lot = await makeLot(ctx, t, "PG-UJI-01", members.map((m) => m.qr), lotW);
    const s = await sendObj(ctx, t, lot.qrCode, "PG-UJI-01", "RC-UJI-01", lotW);
    await receiveObj(ctx, t, s.handoff.id, "RC-UJI-01", lotW - Math.round(lotW * 0.004));
  }
  // 3) Telusuri setiap batch dari bank sampah hingga recycler.
  const recycler = t.get("RC-UJI-01").unit;
  for (const b of batches) {
    const full = await prisma.batch.findUniqueOrThrow({
      where: { id: b.id },
      include: {
        initialReading: true,
        currentUnit: true,
        handoffs: { include: { receiveReading: true, toUnit: true } },
        lotMember: { include: { lot: { include: { handoffs: { include: { receiveReading: true, toUnit: true } } } } } },
      },
    });
    const missing: string[] = [];
    if (!full.initialReading) missing.push("pembacaan awal");
    const toPg = full.handoffs.find((h) => h.toUnit.code === "PG-UJI-01" && h.receiveReading);
    if (!toPg) missing.push("serah terima bank sampah → pengepul");
    if (!full.lotMember) missing.push("silsilah lot");
    const toRc = full.lotMember?.lot.handoffs.find((h) => h.toUnitId === recycler.id && h.receiveReading);
    if (!toRc) missing.push("serah terima pengepul → recycler");
    const complete = missing.length === 0;
    await rec(ctx, {
      label: `Batch ${b.qr}`,
      input: { batchQr: b.qr, origin: b.origin, category: b.cat },
      expected: { lastPoint: recycler.code, complete: true },
      observed: { lastPoint: full.currentUnit.code, complete, status: full.status, lotQr: full.lotMember?.lot.qrCode ?? null, missing },
      pass: complete && full.currentUnit.code === recycler.code,
    });
  }
}

/* ------------------------------------------------------------ ANOMALY_DETECTION */

async function anomalyDetection(ctx: ScenarioCtx) {
  const t = await testUnits();
  const controls = Math.min(50, Math.max(0, Number((ctx.run.config as J).controlBatches ?? 5)));
  const statusOf = async (batchId: string) => (await prisma.batch.findUniqueOrThrow({ where: { id: batchId }, select: { status: true } })).status;

  // V1 — susut melebihi toleransi (15% pada kategori bertoleransi 3%).
  {
    const b = await makeBatch(ctx, t, "BS-UJI-01", "PET_BENING", 10_000);
    const s = await sendObj(ctx, t, b.qrCode, "BS-UJI-01", "PG-UJI-01", 10_000);
    const r = await receiveObj(ctx, t, s.handoff.id, "PG-UJI-01", 8_500);
    const st = await statusOf(b.id);
    await rec(ctx, { label: "V1 susut melebihi toleransi", input: { anomaly: "Susut kirim–terima melebihi toleransi", rule: "V1", sendG: 10_000, receiveG: 8_500 }, expected: { status: "NEEDS_REVIEW" }, observed: { status: st, objectQr: b.qrCode, v1: r.v1.detail }, pass: st === "NEEDS_REVIEW" });
  }

  // V2 — keluar lebih besar daripada masuk + stok awal + toleransi.
  {
    const unit = t.get("BS-UJI-03").unit;
    const b = await makeBatch(ctx, t, "BS-UJI-03", "LAINNYA", 3_000);
    const { start, end } = monthRange(monthKey(new Date()));
    const f = await prisma.$transaction((tx) => unitCategoryFlows(tx, unit.id, "LAINNYA", start, end));
    const stock = Math.max(0, f.inBefore - f.outBefore) + f.inPeriod - f.outPeriod;
    const sendG = Math.min(19_500, Math.max(stock + 4_000, 7_000));
    const s = await sendObj(ctx, t, b.qrCode, "BS-UJI-03", "PG-UJI-01", sendG);
    const st = await statusOf(b.id);
    await rec(ctx, { label: "V2 keluar > masuk", input: { anomaly: "Keluar melebihi masuk + stok awal + toleransi", rule: "V2", batchG: 3_000, sendG }, expected: { status: "NEEDS_REVIEW" }, observed: { status: st, objectQr: b.qrCode, v2: s.v2.detail }, pass: st === "NEEDS_REVIEW" });
  }

  // V3 — foto identik dan foto mirip dipakai ulang untuk batch lain.
  {
    const img = await syntheticImage(424242 + Date.now() % 1000);
    await makeBatch(ctx, t, "BS-UJI-01", "HDPE", 4_000, { image: img });
    const dup = await makeBatch(ctx, t, "BS-UJI-01", "HDPE", 4_100, { image: img });
    const st1 = await statusOf(dup.id);
    await rec(ctx, { label: "V3 foto identik", input: { anomaly: "Foto ganda dipakai ulang", rule: "V3", variant: "identik" }, expected: { status: "NEEDS_REVIEW" }, observed: { status: st1, objectQr: dup.qrCode }, pass: st1 === "NEEDS_REVIEW" });
    const similar = await sharp(img).modulate({ brightness: 1.08 }).jpeg({ quality: 70 }).toBuffer();
    const dup2 = await makeBatch(ctx, t, "BS-UJI-01", "HDPE", 3_900, { image: similar });
    const st2 = await statusOf(dup2.id);
    await rec(ctx, { label: "V3 foto mirip", input: { anomaly: "Foto ganda dipakai ulang", rule: "V3", variant: "kecerahan +8%, kompresi ulang" }, expected: { status: "NEEDS_REVIEW" }, observed: { status: st2, objectQr: dup2.qrCode }, pass: st2 === "NEEDS_REVIEW" });
  }

  // V4 — lot memuat QR tak dikenal, dan lot memuat batch tanpa paspor di unit ini.
  {
    const ok = await makeBatch(ctx, t, "BS-UJI-01", "KARDUS_KERTAS", 6_000);
    const s = await sendObj(ctx, t, ok.qrCode, "BS-UJI-01", "PG-UJI-01", 6_000);
    await receiveObj(ctx, t, s.handoff.id, "PG-UJI-01", 5_950);
    for (const variant of [
      { label: "V4 QR tidak dikenal", qrs: [ok.qrCode, "NRC-B-ZZZZZZ"], desc: "QR tidak dikenal" },
      { label: "V4 batch tanpa paspor", qrs: [ok.qrCode, (await makeBatch(ctx, t, "BS-UJI-01", "KARDUS_KERTAS", 2_000)).qrCode], desc: "batch belum diterima di pengepul" },
    ]) {
      let observed: J;
      try {
        const lot = await makeLot(ctx, t, "PG-UJI-01", variant.qrs, 8_000);
        observed = { status: "ACCEPTED", lotQr: lot.qrCode };
      } catch (e) {
        observed = { status: "REJECTED", ...errInfo(e) };
      }
      await rec(ctx, { label: variant.label, input: { anomaly: "Lot memuat batch tanpa paspor atau QR tak dikenal", rule: "V4", variant: variant.desc, qrs: variant.qrs }, expected: { status: "REJECTED" }, observed, pass: observed.status === "REJECTED" });
    }
  }

  // V5 — berat di luar rentang ditolak di API.
  {
    const station = await prisma.station.findUniqueOrThrow({ where: { id: t.get("BS-UJI-01").station.id } });
    for (const w of [-500, 0, station.capacityG + 5_000]) {
      const last = await prisma.reading.findFirst({ where: { stationId: station.id }, orderBy: { seq: "desc" }, select: { seq: true } });
      const [res] = await ingestReadings(station, [{ station_id: station.id, seq: (last?.seq ?? 0) + 1, weight_g: w, measured_at: new Date().toISOString(), stable: true, fw: "sim-scenario" }], { testRunId: ctx.run.id });
      await rec(ctx, { label: `V5 berat ${w} g`, input: { anomaly: "Berat di luar rentang", rule: "V5", weightG: w, capacityG: station.capacityG }, expected: { status: "REJECTED", httpCode: 400 }, observed: { status: res.status === 400 ? "REJECTED" : "ACCEPTED", httpCode: res.status, code: res.error?.code ?? null }, pass: res.status === 400 });
    }
  }

  // V6 — satu pembacaan dipakai untuk dua transaksi.
  {
    const { unit, station } = t.get("BS-UJI-01");
    const readingId = await simReading(ctx, station.id, 5_500);
    const mk = () =>
      withTx((tx, audit) =>
        createBatch(tx, audit, { actor: ctx.actor, userId: ctx.userId, unitId: unit.id, readingId, categoryCode: "PET_BERWARNA", grade: "B", flowStartedAt: new Date(), testRunId: ctx.run.id, skipFreshness: true }),
      );
    const first = await mk();
    let observed: J;
    try {
      const second = await mk();
      observed = { status: "ACCEPTED", objectQr: second.qrCode };
    } catch (e) {
      observed = { status: "REJECTED", ...errInfo(e) };
    }
    await rec(ctx, { label: "V6 pembacaan dipakai dua kali", input: { anomaly: "Satu pembacaan dipakai dua transaksi", rule: "V6", readingId: readingId.toString(), firstBatch: first.qrCode }, expected: { status: "REJECTED", code: "READING_ALREADY_USED" }, observed, pass: observed.status === "REJECTED" && observed.code === "READING_ALREADY_USED", readingId });
  }

  // V7 — jam stasiun penerima tertinggal sehingga waktu terima lebih awal dari waktu kirim.
  {
    const b = await makeBatch(ctx, t, "BS-UJI-01", "LOGAM", 7_000);
    const now = Date.now();
    const s = await sendObj(ctx, t, b.qrCode, "BS-UJI-01", "PG-UJI-01", 7_000, { measuredAt: new Date(now) });
    const r = await receiveObj(ctx, t, s.handoff.id, "PG-UJI-01", 6_990, { measuredAt: new Date(now - 15 * 60_000) });
    const st = await statusOf(b.id);
    await rec(ctx, { label: "V7 waktu terima sebelum kirim", input: { anomaly: "Waktu terima lebih awal dari waktu kirim", rule: "V7", skewMin: -15 }, expected: { status: "NEEDS_REVIEW" }, observed: { status: st, objectQr: b.qrCode, v7: r.v7.detail }, pass: st === "NEEDS_REVIEW" });
  }

  // Batch kontrol — alur normal tanpa anomali harus Terverifikasi.
  for (let i = 0; i < controls; i++) {
    const w = 3_000 + i * 750;
    const b = await makeBatch(ctx, t, "BS-UJI-02", i % 2 ? "PET_BENING" : "HDPE", w, { image: await syntheticImage(9_000 + i + (Date.now() % 997) * 13) });
    const s = await sendObj(ctx, t, b.qrCode, "BS-UJI-02", "PG-UJI-02", w);
    await receiveObj(ctx, t, s.handoff.id, "PG-UJI-02", w - Math.round(w * 0.01));
    const st = await statusOf(b.id);
    await rec(ctx, { label: `Kontrol ${i + 1}`, input: { control: true, anomaly: "Batch kontrol", rule: "-" }, expected: { status: "VERIFIED" }, observed: { status: st, objectQr: b.qrCode }, pass: st === "VERIFIED" });
  }
}

/* ----------------------------------------------------------------- DOUBLE_CLAIM */

async function doubleClaim(ctx: ScenarioCtx) {
  const t = await testUnits();
  const pairs = Math.min(50, Math.max(1, Number((ctx.run.config as J).pairs ?? 5)));
  const period = `${new Date().getUTCFullYear()}-Q${Math.floor(new Date().getUTCMonth() / 3) + 1}`;
  const attempt = async (qr: string, amountG: number, purpose: "EPR_PRODUSEN" | "CAPAIAN_DAERAH") => {
    try {
      const c = await createClaim({ actor: ctx.actor, claimantId: ctx.userId, qr, amountG, purpose, period, testRunId: ctx.run.id });
      return { httpCode: 201, code: null, claimIds: c.map((x) => x.id) };
    } catch (e) {
      const i = errInfo(e);
      return { httpCode: i.httpCode, code: i.code, message: i.message };
    }
  };
  for (let p = 1; p <= pairs; p++) {
    const w = 5_000 + p * 500;
    const b = await makeBatch(ctx, t, "BS-UJI-01", "PET_BENING", w);
    const s = await sendObj(ctx, t, b.qrCode, "BS-UJI-01", "PG-UJI-01", w);
    const r = await receiveObj(ctx, t, s.handoff.id, "PG-UJI-01", w - 20);
    const amount = r.receiveG;
    // Dua klaim serentak untuk tonase penuh dan tujuan yang sama.
    const results = await Promise.all([attempt(b.qrCode, amount, "EPR_PRODUSEN"), attempt(b.qrCode, amount, "EPR_PRODUSEN")]);
    const accepted = results.filter((x) => x.httpCode === 201).length;
    const ok = accepted === 1 && results.some((x) => x.httpCode === 409);
    for (let i = 0; i < results.length; i++) {
      await rec(ctx, { label: `Pasangan ${p} klaim ${i + 1}`, input: { pair: p, attempt: i + 1, batchQr: b.qrCode, amountG: amount, purpose: "EPR_PRODUSEN" }, expected: { oneAccepted: true }, observed: { ...results[i], rejected: results[i].httpCode === 409 }, pass: ok });
    }
    if (p === 1) {
      // Pembanding: tonase yang sama untuk tujuan berbeda diterima (satu klaim per tujuan pelaporan).
      const other = await attempt(b.qrCode, amount, "CAPAIAN_DAERAH");
      await rec(ctx, { label: "Tujuan berbeda", input: { pair: p, purposeVariant: true, batchQr: b.qrCode, amountG: amount, purpose: "CAPAIAN_DAERAH" }, expected: { httpCode: 201 }, observed: { ...other, rejected: other.httpCode === 409 }, pass: other.httpCode === 201 });
    }
  }
}

/* --------------------------------------------------------------------- MATCHING */

async function matching(ctx: ScenarioCtx) {
  const t = await testUnits();
  const mkReceivedBatches = async (count: number, cat: string, grade: "A" | "B" | "C", origin: "BS-UJI-01" | "BS-UJI-02", pg: "PG-UJI-01" | "PG-UJI-02", w: number) => {
    const qrs: string[] = [];
    for (let i = 0; i < count; i++) {
      const b = await makeBatch(ctx, t, origin, cat, w, { grade });
      const s = await sendObj(ctx, t, b.qrCode, origin, pg, w);
      await receiveObj(ctx, t, s.handoff.id, pg, w - 30);
      qrs.push(b.qrCode);
    }
    return qrs;
  };
  const scenarios: { name: string; cat: string; grade: "A" | "B" | "C"; pg: "PG-UJI-01" | "PG-UJI-02"; origin: "BS-UJI-01" | "BS-UJI-02"; count: number; w: number }[] = [
    { name: "Lot PET bening grade A, volume cukup", cat: "PET_BENING", grade: "A", pg: "PG-UJI-01", origin: "BS-UJI-01", count: 4, w: 15_000 },
    { name: "Lot HDPE grade B, di bawah volume minimum", cat: "HDPE", grade: "B", pg: "PG-UJI-01", origin: "BS-UJI-01", count: 2, w: 12_000 },
    { name: "Lot HDPE grade B dari pengepul lain", cat: "HDPE", grade: "B", pg: "PG-UJI-02", origin: "BS-UJI-02", count: 3, w: 14_000 },
    { name: "Lot kardus grade C", cat: "KARDUS_KERTAS", grade: "C", pg: "PG-UJI-02", origin: "BS-UJI-02", count: 2, w: 10_000 },
  ];
  const lots: { name: string; qr: string; cat: string; weightG: number; grade: string; unit: string }[] = [];
  for (const s of scenarios) {
    const qrs = await mkReceivedBatches(s.count, s.cat, s.grade, s.origin, s.pg, s.w);
    const lotW = s.count * (s.w - 30);
    const lot = await makeLot(ctx, t, s.pg, qrs, lotW);
    lots.push({ name: s.name, qr: lot.qrCode, cat: s.cat, weightG: lotW, grade: s.grade, unit: s.pg });
  }
  for (const l of lots) {
    const res = await recommendForLot(l.qr, { includeTest: true });
    await rec(ctx, {
      label: l.name,
      input: { lotQr: l.qr, category: l.cat, weightG: l.weightG, grade: l.grade, unit: l.unit },
      observed: {
        recommendations: res.recommendations.map((r) => ({
          buyer: r.buyerUnit,
          score: r.score,
          parts: r.parts,
          volumeG: r.volumeG,
          minVolumeG: r.minVolumeG,
          distanceKm: r.distanceKm,
          combinedLots: r.combinedLots.map((c) => c.qrCode),
          priceRef: r.priceRef,
          reasons: r.reasons,
        })),
        note: res.note,
        weights: (res as { weights?: unknown }).weights ?? null,
      },
      pass: res.recommendations.length > 0,
    });
  }
}

/* --------------------------------------------------------------- RECORDING_TIME */

async function recordingTime(ctx: ScenarioCtx) {
  const cfg = ctx.run.config as J;
  const since = cfg.since ? new Date(String(cfg.since)) : ctx.run.startedAt;
  const batches = await prisma.batch.findMany({
    where: { createdAt: { gte: since }, testRunId: null, ...(cfg.unitId ? { originUnitId: String(cfg.unitId) } : {}) },
    orderBy: { createdAt: "asc" },
    include: { originUnit: { select: { code: true } } },
  });
  if (batches.length === 0) {
    throw new AppError(422, "NO_TRANSACTIONS", "Belum ada transaksi alur A sejak uji dibuka. Catat setoran di aplikasi operator, lalu jalankan lagi.");
  }
  for (const b of batches) {
    const durationSec = Math.round((b.createdAt.getTime() - b.flowStartedAt.getTime()) / 100) / 10;
    await rec(ctx, { label: b.qrCode, input: { batchQr: b.qrCode, unit: b.originUnit.code }, observed: { flowStartedAt: b.flowStartedAt.toISOString(), createdAt: b.createdAt.toISOString(), durationSec }, pass: durationSec <= 60 });
  }
}

/* ---------------------------------------------------------------- OFFLINE_QUEUE */

async function offlineQueue(ctx: ScenarioCtx) {
  const run = ctx.run;
  if (!run.stationId) throw new AppError(422, "NO_STATION", "Uji ini belum memilih stasiun");
  const thr = Number((run.config as J).resendThresholdSec ?? 10);
  const readings = await prisma.reading.findMany({ where: { stationId: run.stationId, testRunId: run.id }, orderBy: { seq: "asc" } });
  if (readings.length === 0) {
    throw new AppError(422, "NO_READINGS", "Belum ada pembacaan dari stasiun ini sejak uji dibuka. Jalankan simulator skenario offline atau timbang dengan alat, lalu coba lagi.");
  }
  const dups = await prisma.auditLog.findMany({ where: { action: "reading.duplicate", actorType: "STATION", actorId: run.stationId, at: { gte: run.startedAt } } });
  const dupBySeq = new Map<number, number>();
  for (const d of dups) {
    const seq = Number((d.after as J | null)?.seq);
    dupBySeq.set(seq, (dupBySeq.get(seq) ?? 0) + 1);
  }
  const minSeq = readings[0].seq;
  const maxSeq = readings[readings.length - 1].seq;
  const bySeq = new Map(readings.map((r) => [r.seq, r]));
  for (let seq = minSeq; seq <= maxSeq; seq++) {
    const r = bySeq.get(seq);
    const delaySec = r && r.measuredAt ? Math.round((r.receivedAt.getTime() - r.measuredAt.getTime()) / 1000) : null;
    await rec(ctx, {
      label: `seq ${seq}`,
      input: { seq },
      expected: { stored: true, storedCopies: 1 },
      observed: {
        stored: !!r,
        storedCopies: r ? 1 : 0,
        weightG: r?.weightG ?? null,
        measuredAt: r?.measuredAt?.toISOString() ?? null,
        receivedAt: r?.receivedAt.toISOString() ?? null,
        delaySec,
        resent: delaySec !== null && delaySec > thr,
        duplicateSubmissions: dupBySeq.get(seq) ?? 0,
      },
      pass: !!r,
      readingId: r?.id ?? null,
    });
  }
}

/* ---------------------------------------------------------------------- CV_EVAL */

/** Menjalankan model atas satu foto uji berlabel dan merekam hasilnya. */
export async function evalCvImage(ctx: ScenarioCtx, buffer: Buffer, label: string, fileName: string) {
  const p = await savePhoto(buffer, { uploadedById: ctx.userId, actor: ctx.actor, testRunId: ctx.run.id });
  const predicted = p.top[0]?.label ?? null;
  return rec(ctx, {
    label: fileName,
    input: { label, file: fileName },
    expected: { label },
    observed: { predicted, p: p.top[0]?.p ?? null, top: p.top, suggest: p.suggest, latencyMs: p.cvLatencyMs, modelVersion: p.modelVersion, reason: p.cvReason ?? null },
    pass: predicted === label,
    photoId: p.photoId,
  });
}

/** Mengulang evaluasi foto dari uji CV sebelumnya dengan model yang sedang aktif. */
async function cvReplay(ctx: ScenarioCtx) {
  const source = String((ctx.run.config as J).sourceRunId ?? "");
  if (!source) throw new AppError(422, "NO_SOURCE", "Unggah foto uji berlabel, atau pilih uji CV sebelumnya sebagai sumber foto.");
  const records = await prisma.testRecord.findMany({ where: { runId: source, photoId: { not: null } }, orderBy: { seq: "asc" } });
  if (records.length === 0) throw new AppError(422, "NO_SOURCE", "Uji sumber tidak memiliki foto");
  for (const r of records) {
    const file = await readPhotoFile(r.photoId!);
    if (!file) continue;
    const label = String((r.input as J).label);
    const cv = await classify(file.data);
    await rec(ctx, {
      label: r.label ?? file.photo.id,
      input: { label, file: (r.input as J).file ?? null, sourceRunId: source },
      expected: { label },
      observed: { predicted: cv.top[0]?.label ?? null, p: cv.top[0]?.p ?? null, top: cv.top, suggest: cv.suggest, latencyMs: cv.latencyMs, modelVersion: cv.modelVersion, reason: cv.reason ?? null },
      pass: cv.top[0]?.label === label,
      photoId: r.photoId,
    });
  }
}

/* ------------------------------------------------------------------- dispatcher */

const EXECUTORS: Partial<Record<TestRun["kind"], (ctx: ScenarioCtx) => Promise<void>>> = {
  CHAIN_TRACE: chainTrace,
  ANOMALY_DETECTION: anomalyDetection,
  DOUBLE_CLAIM: doubleClaim,
  MATCHING: matching,
  RECORDING_TIME: recordingTime,
  OFFLINE_QUEUE: offlineQueue,
  CV_EVAL: cvReplay,
};

export async function executeRun(run: TestRun, userId: string, actor: Actor) {
  const fn = EXECUTORS[run.kind];
  if (!fn) throw new AppError(422, "NOT_AUTOMATIC", "Uji ini direkam manual baris demi baris, bukan dijalankan otomatis");
  const existing = await prisma.testRecord.count({ where: { runId: run.id } });
  if (existing > 0) throw new AppError(409, "ALREADY_EXECUTED", "Skenario uji ini sudah dijalankan. Buka uji baru untuk mengulang.");
  const t0 = Date.now();
  await fn({ run, userId, actor });
  const records = await prisma.testRecord.count({ where: { runId: run.id } });
  return { records, durationMs: Date.now() - t0 };
}

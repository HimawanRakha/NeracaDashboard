import type { CaptureSession, Grade, Photo } from "@prisma/client";
import { prisma } from "./db";
import { AppError, Errors } from "./errors";
import { withTx, type Actor } from "./audit";
import type { SessionUser } from "./auth";
import { latestReading } from "./readings";
import { activeRuleConfig } from "./rules/config";
import { savePhoto } from "./photos";
import { aggregateShots, CAPTURE_MAX, type Aggregate, type CvTop } from "./capture-votes";

/**
 * Sesi foto & aduk. HP kamera menanyakan sesi aktif tiap detik, memotret saat timbangan stabil lagi
 * (setelah material diaduk), lalu mengunggah fotonya ke sini. Kasir memantau hasil gabungannya.
 */

export const CAMERA_ONLINE_MS = 8000;

export function cameraOnline(seenAt: Date | null | undefined): boolean {
  return Boolean(seenAt && Date.now() - seenAt.getTime() < CAMERA_ONLINE_MS);
}

/** Stasiun milik unit pengguna (operator), atau semua stasiun untuk admin/penguji. */
export async function ownStation(user: SessionUser, stationId: string) {
  const station = await prisma.station.findUnique({ where: { id: stationId } });
  if (!station) throw Errors.notFound("Timbangan");
  if (user.role === "OPERATOR" && station.unitId !== user.unitId) throw Errors.forbidden();
  return station;
}

async function ownSession(user: SessionUser, id: string) {
  const s = await prisma.captureSession.findUnique({ where: { id } });
  if (!s) throw Errors.notFound("Sesi foto");
  if (user.role === "OPERATOR" && s.unitId !== user.unitId) throw Errors.forbidden();
  return s;
}

function assertOpen(s: CaptureSession) {
  if (s.state !== "BERJALAN") throw new AppError(409, "CAPTURE_CLOSED", "Sesi foto ini sudah selesai atau dibatalkan. Mulai timbang ulang.");
}

export async function startCapture(user: SessionUser, stationId: string, actor: Actor) {
  const station = await ownStation(user, stationId);
  return withTx(async (tx, audit) => {
    // Satu timbangan hanya punya satu sesi berjalan: sesi lama yang tertinggal dibatalkan.
    await tx.captureSession.updateMany({ where: { stationId, state: "BERJALAN" }, data: { state: "DIBATALKAN", finishedAt: new Date() } });
    const s = await tx.captureSession.create({ data: { unitId: station.unitId, stationId, createdById: user.id } });
    audit.push({ actor, action: "capture.start", objectType: "CAPTURE", objectId: s.id, after: { stationId } });
    return s;
  });
}

export type CaptureShot = {
  id: string;
  shotIndex: number;
  weightG: number | null;
  readingId: string | null;
  retakes: number | null;
  cvTop: CvTop;
  url: string;
  createdAt: string;
};

export type CaptureView = {
  id: string;
  stationId: string;
  state: CaptureSession["state"];
  manualShots: number;
  createdAt: string;
  cameraOnline: boolean;
  shots: CaptureShot[];
  agg: Aggregate;
  lastShotAt: string | null;
  lastReadingId: string | null;
  lastReadingSeq: number | null;
  batchQr: string | null;
};

function shotOf(p: Photo): CaptureShot {
  return {
    id: p.id,
    shotIndex: p.shotIndex ?? 0,
    weightG: p.weightG,
    readingId: p.readingId?.toString() ?? null,
    retakes: p.retakes,
    cvTop: (p.cvTop as CvTop) ?? null,
    url: `/api/v1/photos/${p.id}`,
    createdAt: p.createdAt.toISOString(),
  };
}

async function viewOf(s: CaptureSession): Promise<CaptureView> {
  const [photos, station, batch] = await Promise.all([
    prisma.photo.findMany({ where: { captureSessionId: s.id }, orderBy: { shotIndex: "asc" } }),
    prisma.station.findUnique({ where: { id: s.stationId }, select: { cameraSeenAt: true } }),
    s.batchId ? prisma.batch.findUnique({ where: { id: s.batchId }, select: { qrCode: true } }) : null,
  ]);
  const shots = photos.map(shotOf);
  const last = photos[photos.length - 1];
  const lastReading = last?.readingId ? await prisma.reading.findUnique({ where: { id: last.readingId }, select: { seq: true } }) : null;
  return {
    id: s.id,
    stationId: s.stationId,
    state: s.state,
    manualShots: s.manualShots,
    createdAt: s.createdAt.toISOString(),
    cameraOnline: cameraOnline(station?.cameraSeenAt),
    shots,
    agg: aggregateShots(shots),
    lastShotAt: last?.createdAt.toISOString() ?? null,
    lastReadingId: last?.readingId?.toString() ?? null,
    lastReadingSeq: lastReading?.seq ?? null,
    batchQr: batch?.qrCode ?? null,
  };
}

export async function captureView(user: SessionUser, id: string) {
  return viewOf(await ownSession(user, id));
}

/**
 * Dipanggil HP kamera tiap detik: menandai kamera terhubung, lalu mengembalikan sesi berjalan
 * dan bacaan stabil terbaru agar HP tahu kapan memotret. `touch=false` untuk kasir (hanya melihat).
 */
export async function cameraPoll(user: SessionUser, stationId: string, touch: boolean) {
  const station = await ownStation(user, stationId);
  const now = new Date();
  if (touch) await prisma.station.update({ where: { id: stationId }, data: { cameraSeenAt: now } });
  const cfg = await activeRuleConfig();
  const [session, reading] = await Promise.all([
    prisma.captureSession.findFirst({ where: { stationId, state: "BERJALAN" }, orderBy: { createdAt: "desc" } }),
    latestReading(stationId, cfg.params.readingFreshSec),
  ]);
  return {
    station: { id: station.id, cameraOnline: touch || cameraOnline(station.cameraSeenAt), lastSeenAt: station.lastSeenAt },
    reading: reading ? { id: reading.id.toString(), seq: reading.seq, weightG: reading.weightG, ageSec: Math.round((Date.now() - reading.receivedAt.getTime()) / 1000) } : null,
    session: session ? await viewOf(session) : null,
  };
}

export async function addShot(
  user: SessionUser,
  sessionId: string,
  file: Buffer,
  meta: { readingId?: string | null; retakes?: number | null },
  actor: Actor,
) {
  const s = await ownSession(user, sessionId);
  assertOpen(s);
  const count = await prisma.photo.count({ where: { captureSessionId: s.id } });
  if (count >= CAPTURE_MAX) throw new AppError(409, "CAPTURE_FULL", `Sesi ini sudah berisi ${CAPTURE_MAX} foto`);

  // Berat diambil dari bacaan timbangan di server, bukan dari isian HP.
  let reading: { id: bigint; weightG: number } | null = null;
  if (meta.readingId) {
    const r = await prisma.reading.findUnique({ where: { id: BigInt(meta.readingId) }, select: { id: true, weightG: true, stationId: true } });
    if (!r || r.stationId !== s.stationId) throw Errors.invalid("Bacaan timbangan tidak cocok dengan timbangan sesi ini");
    reading = r;
  }

  const saved = await savePhoto(file, { uploadedById: user.id, actor });
  await prisma.photo.update({
    where: { id: saved.photoId },
    data: {
      captureSessionId: s.id,
      shotIndex: count + 1,
      weightG: reading?.weightG ?? null,
      readingId: reading?.id ?? null,
      retakes: meta.retakes ?? null,
    },
  });
  return viewOf(s);
}

export async function requestManualShot(user: SessionUser, sessionId: string) {
  const s = await ownSession(user, sessionId);
  assertOpen(s);
  const u = await prisma.captureSession.update({ where: { id: s.id }, data: { manualShots: { increment: 1 } } });
  return viewOf(u);
}

export async function cancelCapture(user: SessionUser, sessionId: string, actor: Actor) {
  const s = await ownSession(user, sessionId);
  if (s.state !== "BERJALAN") return viewOf(s);
  return withTx(async (tx, audit) => {
    const u = await tx.captureSession.update({ where: { id: s.id }, data: { state: "DIBATALKAN", finishedAt: new Date() } });
    audit.push({ actor, action: "capture.cancel", objectType: "CAPTURE", objectId: s.id });
    return u;
  }).then(viewOf);
}

/** Bahan untuk menyimpan karung dari sebuah sesi: foto, bacaan terakhir, dan usulan gabungan. */
export async function sessionForListing(user: SessionUser, sessionId: string) {
  const s = await ownSession(user, sessionId);
  assertOpen(s);
  const photos = await prisma.photo.findMany({ where: { captureSessionId: s.id }, orderBy: { shotIndex: "asc" } });
  if (photos.length === 0) throw new AppError(400, "PHOTO_REQUIRED", "Belum ada foto di sesi ini");
  const shots = photos.map((p) => ({ id: p.id, shotIndex: p.shotIndex ?? 0, cvTop: (p.cvTop as CvTop) ?? null, weightG: p.weightG, readingId: p.readingId }));
  return { session: s, shots, agg: aggregateShots(shots) };
}

export type FinalDecision = { category: string; grade: Grade; reasons: string[] };

export function decisionRecord(agg: Aggregate, d: FinalDecision) {
  const cvCategory = agg.category?.code ?? null;
  const cvGrade = (agg.grade?.code as Grade | undefined) ?? null;
  const corrected = cvCategory === null ? null : cvCategory !== d.category || (cvGrade !== null && cvGrade !== d.grade);
  return {
    cvCategory,
    cvGrade,
    cvAgreement: agg.category ? agg.category.share : null,
    finalCategory: d.category,
    finalGrade: d.grade,
    corrected,
    reasons: d.reasons,
  };
}

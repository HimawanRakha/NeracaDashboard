import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { withTx } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { prisma } from "./db";
import { Errors } from "./errors";
import { MATERIAL_CODES, material, type MaterialCode } from "./materials";
import { dropPhoto, readPhoto, storePhoto } from "./photos";
import { assess, engines } from "./quality";
import { cleanPctOf, mergeResults, sameCounts, toShares, totalOf, type PhotoResult, type ReadyResult } from "./quality/counts";
import { consumeReading } from "./readings";
import { activeRules, tierFor } from "./rules";
import { lockStock } from "./stock";

/** Pemeriksaan mutu: foto sampel di baki, dinilai AI, dikoreksi petugas bila perlu, lalu disimpan ke stok. */
export const MAX_PHOTOS = 3;
const OPEN_MS = 2 * 3_600_000;
const STUCK_MS = 60_000;

export const startCheckSchema = z.object({ materialCode: z.enum(MATERIAL_CODES) });
const n = z.number().int().min(0).max(5_000);
export const saveCheckSchema = z.object({
  counts: z.object({ bersih: n, sedang: n, kotor: n, salah: n }),
  moisture: z.union([z.object({ readingId: z.string().regex(/^\d+$/) }), z.object({ pct: z.number().min(1).max(60) })]).nullish(),
});

const running = (): PhotoResult => ({ state: "JALAN", at: new Date().toISOString() });
const asJson = (v: unknown) => v as Prisma.InputJsonValue;
function resultOf(raw: unknown): PhotoResult {
  const r = raw as PhotoResult | null;
  if (!r) return { state: "GAGAL", reason: "ai_mati", engine: null, model: null, ms: 0, at: new Date(0).toISOString() };
  // Server mungkin dimatikan saat foto sedang dinilai; jangan menunggu selamanya.
  if (r.state === "JALAN" && Date.now() - Date.parse(r.at) > STUCK_MS) return { state: "GAGAL", reason: "ai_mati", engine: null, model: null, ms: STUCK_MS, at: r.at };
  return r;
}

export async function openCheckId(unitId: string, code: MaterialCode) {
  const c = await prisma.qualityCheck.findFirst({ where: { unitId, materialCode: code, status: "BERJALAN", startedAt: { gte: new Date(Date.now() - OPEN_MS) } }, orderBy: { startedAt: "desc" }, select: { id: true } });
  return c?.id ?? null;
}

/** Melanjutkan pemeriksaan yang masih terbuka, atau memulai yang baru. */
export async function startCheck(user: SessionUser, unitId: string, code: MaterialCode) {
  const open = await openCheckId(unitId, code);
  if (open) return checkView(open, unitId);
  const stock = await prisma.stock.findUnique({ where: { unitId_materialCode: { unitId, materialCode: code } }, select: { stockG: true } });
  await prisma.qualityCheck.updateMany({ where: { unitId, materialCode: code, status: "BERJALAN" }, data: { status: "DIBATALKAN", finishedAt: new Date() } });
  const c = await prisma.qualityCheck.create({ data: { unitId, materialCode: code, stockG: stock?.stockG ?? 0, actorId: user.id } });
  return checkView(c.id, unitId);
}

export async function checkView(id: string, unitId?: string) {
  const c = await prisma.qualityCheck.findUnique({ where: { id }, include: { photos: { orderBy: { at: "asc" }, select: { id: true, result: true } }, unit: { select: { name: true } } } });
  if (!c || (unitId && c.unitId !== unitId)) throw Errors.notFound("Pemeriksaan");
  const photos = c.photos.map((p) => ({ id: p.id, result: resultOf(p.result) }));
  return { id: c.id, code: c.materialCode as MaterialCode, unit: c.unit.name, status: c.status, photos, left: Math.max(0, MAX_PHOTOS - photos.length), result: mergeResults(photos.map((p) => p.result).filter((r): r is ReadyResult => r.state === "SIAP")), engines: engines() };
}
export type CheckView = Awaited<ReturnType<typeof checkView>>;

/** Menyimpan satu foto. Penilaiannya dijalankan terpisah lewat evaluatePhoto supaya petugas tidak menunggu. */
export async function addPhoto(checkId: string, input: Buffer, unitId?: string) {
  const c = await prisma.qualityCheck.findUnique({ where: { id: checkId }, select: { id: true, unitId: true, status: true, actorId: true, _count: { select: { photos: true } } } });
  if (!c || (unitId && c.unitId !== unitId)) throw Errors.notFound("Pemeriksaan");
  const guard = (status: string, count: number) => {
    if (status !== "BERJALAN") throw Errors.conflict("PEMERIKSAAN_SELESAI", "Pemeriksaan ini sudah selesai. Mulai lagi dari halaman stok.");
    if (count >= MAX_PHOTOS) throw Errors.unprocessable("FOTO_PENUH", `Paling banyak ${MAX_PHOTOS} foto untuk satu sampel`);
  };
  guard(c.status, c._count.photos);
  const f = await storePhoto(input);
  try {
    await prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text AS status FROM "QualityCheck" WHERE id = ${checkId} FOR UPDATE`;
      guard(row.status, await tx.photo.count({ where: { checkId } }));
      // Foto yang sama persis tidak boleh dipakai dua kali, juga tidak untuk pemeriksaan lain.
      if (await tx.photo.findFirst({ where: { unitId: c.unitId, sha256: f.sha256 }, select: { id: true } })) throw Errors.conflict("FOTO_SAMA", "Foto ini sudah pernah dipakai. Ambil foto baru.");
      await tx.photo.create({ data: { ...f, unitId: c.unitId, checkId, actorId: c.actorId, result: asJson(running()) } });
    });
  } catch (e) {
    await dropPhoto(f.path);
    throw e;
  }
  return f.id;
}

/** Meminta AI menilai foto lalu menyimpan jawabannya. Tidak pernah melempar galat. */
export async function evaluatePhoto(photoId: string) {
  try {
    const p = await prisma.photo.findUnique({ where: { id: photoId }, include: { check: { select: { status: true, materialCode: true } } } });
    if (!p?.check || p.check.status !== "BERJALAN") return;
    const result = await assess(await readPhoto(p.path), p.check.materialCode as MaterialCode);
    await prisma.photo.updateMany({ where: { id: photoId }, data: { result: asJson(result) } });
  } catch (e) {
    console.error("[mutu] foto gagal dinilai", e);
    await prisma.photo.updateMany({ where: { id: photoId }, data: { result: asJson({ state: "GAGAL", reason: "ai_mati", engine: null, model: null, ms: 0, at: new Date().toISOString() } satisfies PhotoResult) } }).catch(() => undefined);
  }
}

async function ownPhoto(unitId: string, checkId: string, photoId: string) {
  const p = await prisma.photo.findFirst({ where: { id: photoId, checkId, unitId, check: { status: "BERJALAN" } } });
  if (!p) throw Errors.notFound("Foto");
  return p;
}
export async function retryPhoto(unitId: string, checkId: string, photoId: string) {
  await ownPhoto(unitId, checkId, photoId);
  await prisma.photo.update({ where: { id: photoId }, data: { result: asJson(running()) } });
}
export async function removePhoto(unitId: string, checkId: string, photoId: string) {
  const p = await ownPhoto(unitId, checkId, photoId);
  await prisma.photo.delete({ where: { id: p.id } });
  await dropPhoto(p.path);
}

/** Menyimpan hasil akhir. Jawaban asli AI tetap disimpan walau petugas mengoreksi hitungannya. */
export async function saveCheck(user: SessionUser, unitId: string, id: string, input: z.infer<typeof saveCheckSchema>) {
  const rules = await activeRules();
  return withTx(async (tx, audit) => {
    const c = await tx.qualityCheck.findUnique({ where: { id }, include: { photos: true } });
    if (!c || c.unitId !== unitId) throw Errors.notFound("Pemeriksaan");
    const stock = await lockStock(tx, unitId, c.materialCode);
    const claimed = await tx.qualityCheck.updateMany({ where: { id, status: "BERJALAN" }, data: { status: "SELESAI" } });
    if (!claimed.count) throw Errors.conflict("PEMERIKSAAN_SELESAI", "Pemeriksaan ini sudah disimpan");
    if (!c.photos.length) throw Errors.unprocessable("TANPA_FOTO", "Ambil foto sampelnya dulu");
    const total = totalOf(input.counts);
    if (!total) throw Errors.unprocessable("HITUNGAN_KOSONG", "Isi jumlah barang di foto dulu");

    const ai = mergeResults(c.photos.map((p) => resultOf(p.result)).filter((r): r is ReadyResult => r.state === "SIAP"));
    const corrected = ai ? !sameCounts(ai.counts, input.counts) : false;
    const cleanPct = cleanPctOf(input.counts), tier = tierFor(cleanPct, rules);
    let moisturePct: number | null = null, readingId: bigint | null = null;
    if (input.moisture && material(c.materialCode).needsMoisture) {
      if ("readingId" in input.moisture) {
        const r = await consumeReading(tx, audit, BigInt(input.moisture.readingId), "KUALITAS", { unitId, maxAgeSec: rules.readingHoldSec, actorId: user.id, kind: "KADAR_AIR" });
        moisturePct = Math.round(r.value / 10) / 10;
        readingId = r.id;
      } else moisturePct = Math.round(input.moisture.pct * 10) / 10;
    }
    const partsTotal = (p: { count: number }[]) => p.reduce((a, x) => a + x.count, 0);
    const colors = ai ? toShares(ai.colors, partsTotal(ai.colors)) : [];
    const brands = ai ? toShares(ai.brands, Math.max(partsTotal(ai.brands), totalOf(ai.counts) - ai.counts.salah)) : [];
    const now = new Date();
    const profile = { tier, cleanPct, moisturePct, colors: asJson(colors), brands: asJson(brands) };
    await tx.qualityCheck.update({ where: { id }, data: {
      ...profile, engine: ai?.engine ?? "MANUAL", model: ai?.model ?? null, latencyMs: ai?.ms ?? null, corrected, stockG: stock.stockG, finishedAt: now, actorId: user.id,
      itemCount: ai?.engine === "LOKAL" && !corrected ? null : total, moistureSource: moisturePct === null ? null : readingId ? "TIMBANGAN" : "DIKETIK", moistureReadingId: readingId,
      ...(ai ? { aiResult: asJson({ cleanPct: ai.cleanPct, tier: tierFor(ai.cleanPct, rules), counts: ai.counts, colors: ai.colors, brands: ai.brands, others: ai.others, engine: ai.engine, model: ai.model }) } : {}),
    } });
    await tx.stock.update({ where: { unitId_materialCode: { unitId, materialCode: c.materialCode } }, data: { ...profile, qualityAt: now } });
    audit.push({ actor: userActor(user), action: "stok.mutu", objectType: "QUALITY_CHECK", objectId: id, after: { jenis: c.materialCode, tingkat: tier, bersihPersen: cleanPct, kadarAir: moisturePct, penilai: ai?.engine ?? "MANUAL", dikoreksi: corrected, foto: c.photos.map((p) => p.sha256.slice(0, 16)) } });
    return { id, tier, cleanPct, moisturePct, corrected };
  });
}

/** Foto sampel hanya untuk lembaga pemiliknya dan admin selama diperiksa; setelah selesai, semua pengguna yang masuk boleh melihat. */
export async function photoFor(user: SessionUser, id: string) {
  const p = await prisma.photo.findUnique({ where: { id }, include: { check: { select: { status: true } } } });
  if (!p || !(user.role === "ADMIN" || p.unitId === user.unitId || p.check?.status === "SELESAI")) throw Errors.notFound("Foto");
  return { body: await readPhoto(p.path), mime: p.mime };
}

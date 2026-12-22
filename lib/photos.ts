import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "./db";
import { AppError } from "./errors";
import { withTx, type Actor } from "./audit";
import { phashFromBuffer } from "./phash";
import { classify, type CvPrediction } from "./cv";
import { evaluateV3 } from "./rules/v3";
import { upsertCheck } from "./rules";
import { activeRuleConfig } from "./rules/config";

export function photoDir() {
  return path.resolve(process.env.PHOTO_DIR || "./data/photos");
}

export function maxPhotoBytes() {
  return Number(process.env.MAX_PHOTO_MB || 8) * 1024 * 1024;
}

export type PhotoUploadResult = {
  photoId: string;
  suggest: boolean;
  top: { label: string; p: number }[];
  modelVersion: string | null;
  duplicateOf: { batchQr: string; distance: number } | null;
  cvLatencyMs: number | null;
  cvReason?: string;
};

/**
 * Simpan foto (dinormalkan ke JPEG tanpa metadata), hitung SHA-256 dan pHash,
 * jalankan model CV, lalu jalankan V3 terhadap foto batch lain.
 */
export async function savePhoto(
  input: Buffer,
  opts: { uploadedById: string; actor: Actor; testRunId?: string | null; runCv?: boolean },
): Promise<PhotoUploadResult & { cv: CvPrediction }> {
  if (input.length > maxPhotoBytes()) {
    throw new AppError(413, "PHOTO_TOO_LARGE", `Ukuran foto melebihi ${process.env.MAX_PHOTO_MB || 8} MB`);
  }
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new AppError(400, "PHOTO_INVALID", "Berkas bukan gambar yang dapat dibaca. Gunakan JPG, PNG, atau WebP.");
  }
  if (!meta.format || !["jpeg", "png", "webp", "heif", "avif"].includes(meta.format)) {
    throw new AppError(400, "PHOTO_INVALID", "Format foto tidak didukung. Gunakan JPG, PNG, atau WebP.");
  }

  // Metadata (termasuk lokasi GPS) dibuang; foto diputar sesuai EXIF.
  const normalized = await sharp(input).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  const sha256 = createHash("sha256").update(normalized).digest("hex");
  const phash = await phashFromBuffer(normalized);
  const cv = opts.runCv === false ? { top: [], suggest: false, modelVersion: null, latencyMs: null } : await classify(normalized);

  const id = randomUUID();
  const now = new Date();
  const rel = path.join(String(now.getUTCFullYear()), String(now.getUTCMonth() + 1).padStart(2, "0"), `${id}.jpg`);
  const abs = path.join(photoDir(), rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, normalized);

  const result = await withTx(async (tx, audit) => {
    const cfg = await activeRuleConfig(tx);
    const photo = await tx.photo.create({
      data: {
        id,
        path: rel.split(path.sep).join("/"),
        sha256,
        phash,
        cvTop: cv.top.length ? cv.top : undefined,
        modelVersion: cv.modelVersion,
        cvLatencyMs: cv.latencyMs,
        uploadedById: opts.uploadedById,
        testRunId: opts.testRunId ?? null,
      },
    });
    audit.push({ actor: opts.actor, action: "photo.create", objectType: "PHOTO", objectId: photo.id, after: { sha256, phash, modelVersion: cv.modelVersion, top: cv.top } });
    const v3 = await evaluateV3(tx, photo, cfg.params.phashMaxDistance);
    await upsertCheck(tx, audit, {
      ruleCode: "V3",
      ruleVersion: cfg.version,
      objectType: "PHOTO",
      objectId: photo.id,
      status: v3.status,
      detail: v3.detail,
      testRunId: opts.testRunId ?? null,
    });
    return { photo, v3 };
  });

  return {
    photoId: result.photo.id,
    suggest: cv.suggest,
    top: cv.top,
    modelVersion: cv.modelVersion,
    cvLatencyMs: cv.latencyMs,
    cvReason: cv.reason,
    duplicateOf: result.v3.duplicateOf ? { batchQr: result.v3.duplicateOf.batchQr, distance: result.v3.duplicateOf.distance } : null,
    cv,
  };
}

export async function readPhotoFile(photoId: string) {
  const photo = await prisma.photo.findUnique({ where: { id: photoId } });
  if (!photo) return null;
  // Foto contoh dari seed tersimpan di public/foto; foto operator di PHOTO_DIR.
  const isStatic = photo.path.startsWith("/foto/");
  const root = isStatic ? path.resolve("public") : photoDir();
  const abs = path.join(root, photo.path);
  if (!abs.startsWith(root)) return null;
  try {
    return { photo, data: await readFile(abs), contentType: isStatic && abs.endsWith(".webp") ? "image/webp" : "image/jpeg" };
  } catch {
    return null;
  }
}

/** Alamat gambar untuk ditampilkan: foto contoh langsung dari /foto, foto operator lewat API pasar. */
export function photoSrc(p: { id: string; path: string } | null | undefined): string | null {
  if (!p) return null;
  return p.path.startsWith("/foto/") ? p.path : `/api/v1/market/photos/${p.id}`;
}

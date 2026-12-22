import type { CheckStatus } from "@prisma/client";
import type { Tx } from "../db";
import { hammingDistance } from "../phash";

/**
 * V3 — jarak pHash foto ≤ ambang terhadap foto batch lain → Perlu Dicek.
 * SHA-256 identik juga dianggap foto sama (jarak 0).
 */
export async function evaluateV3(
  tx: Tx,
  photo: { id: string; sha256: string; phash: string },
  maxDistance: number,
) {
  const others = await tx.photo.findMany({
    where: { id: { not: photo.id }, batch: { isNot: null } },
    select: { id: true, sha256: true, phash: true, batch: { select: { id: true, qrCode: true } } },
  });
  let best: { photoId: string; batchQr: string; batchId: string; distance: number } | null = null;
  for (const o of others) {
    const d = o.sha256 === photo.sha256 ? 0 : hammingDistance(photo.phash, o.phash);
    if (!best || d < best.distance) {
      best = { photoId: o.id, batchQr: o.batch!.qrCode, batchId: o.batch!.id, distance: d };
    }
  }
  const status: CheckStatus = best && best.distance <= maxDistance ? "NEEDS_REVIEW" : "PASS";
  return {
    status,
    detail: {
      phash: photo.phash,
      maxDistance,
      nearestDistance: best?.distance ?? null,
      nearestBatchQr: best?.batchQr ?? null,
      nearestPhotoId: best?.photoId ?? null,
      compared: others.length,
    },
    duplicateOf: status === "NEEDS_REVIEW" ? best : null,
  };
}

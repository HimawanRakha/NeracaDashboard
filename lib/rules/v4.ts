import type { Tx } from "../db";
import { AppError } from "../errors";

export type V4Problem = { qr: string; reason: string };

/**
 * V4 — lot memuat batch tanpa paspor, atau QR tidak dikenal → Ditolak.
 * Batch dianggap berpaspor bila: dikenal sistem, berada di unit ini, sudah diterima
 * di unit ini lewat serah terima yang tercatat, belum masuk lot lain, dan tidak ditolak.
 */
export async function checkV4(tx: Tx, unitId: string, qrCodes: string[]) {
  const unique = [...new Set(qrCodes.map((q) => q.trim().toUpperCase()))];
  const problems: V4Problem[] = [];
  const batches = await tx.batch.findMany({
    where: { qrCode: { in: unique } },
    include: {
      lotMember: { include: { lot: { select: { qrCode: true } } } },
      handoffs: { where: { toUnitId: unitId, receiveReadingId: { not: null } }, select: { id: true } },
    },
  });
  const byQr = new Map(batches.map((b) => [b.qrCode, b]));
  for (const qr of unique) {
    const b = byQr.get(qr);
    if (!b) {
      problems.push({ qr, reason: "QR tidak dikenal sistem" });
      continue;
    }
    if (b.currentUnitId !== unitId) problems.push({ qr, reason: "Batch tidak berada di unit ini" });
    else if (b.handoffs.length === 0 && b.originUnitId !== unitId)
      problems.push({ qr, reason: "Batch belum diterima di unit ini lewat serah terima tercatat" });
    if (b.lotMember) problems.push({ qr, reason: `Batch sudah masuk lot ${b.lotMember.lot.qrCode}` });
    if (b.status === "REJECTED") problems.push({ qr, reason: "Batch berstatus Ditolak" });
  }
  const categories = new Set(batches.map((b) => b.categoryCode));
  if (categories.size > 1) {
    problems.push({ qr: "*", reason: `Kategori batch berbeda: ${[...categories].join(", ")}` });
  }
  return { ok: problems.length === 0, problems, batches, categoryCode: batches[0]?.categoryCode ?? null, qrCodes: unique };
}

export function v4Error(problems: V4Problem[]) {
  return new AppError(
    422,
    "LOT_REJECTED_V4",
    `Lot ditolak: ${problems.map((p) => `${p.qr} — ${p.reason}`).join("; ")}`,
    { rule: "V4", problems },
  );
}

import type { Tx } from "./db";
import { prisma } from "./db";
import { effectiveCheckStatus } from "./rules";

/**
 * Berat terverifikasi sebuah batch = berat terima pada serah terima terakhirnya yang lolos V1;
 * bila belum pernah berpindah, berat awalnya.
 */
export async function verifiedWeightG(tx: Tx | typeof prisma, batchId: string): Promise<number> {
  const batch = await tx.batch.findUniqueOrThrow({
    where: { id: batchId },
    select: {
      initialWeightG: true,
      handoffs: {
        where: { receiveReadingId: { not: null } },
        orderBy: { receivedAt: "desc" },
        select: { id: true, receiveReading: { select: { weightG: true } } },
      },
    },
  });
  if (batch.handoffs.length === 0) return batch.initialWeightG;
  const v1 = await tx.checkResult.findMany({
    where: { ruleCode: "V1", objectType: "HANDOFF", objectId: { in: batch.handoffs.map((h) => h.id) } },
  });
  const passed = new Set(v1.filter((c) => effectiveCheckStatus(c) === "PASS").map((c) => c.objectId));
  const last = batch.handoffs.find((h) => passed.has(h.id));
  return last?.receiveReading?.weightG ?? batch.initialWeightG;
}

/** Versi massal untuk dasbor dan registri klaim. */
export async function verifiedWeightsG(batchIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (batchIds.length === 0) return out;
  const batches = await prisma.batch.findMany({
    where: { id: { in: batchIds } },
    select: {
      id: true,
      initialWeightG: true,
      handoffs: {
        where: { receiveReadingId: { not: null } },
        orderBy: { receivedAt: "desc" },
        select: { id: true, receiveReading: { select: { weightG: true } } },
      },
    },
  });
  const handoffIds = batches.flatMap((b) => b.handoffs.map((h) => h.id));
  const v1 = handoffIds.length
    ? await prisma.checkResult.findMany({ where: { ruleCode: "V1", objectType: "HANDOFF", objectId: { in: handoffIds } } })
    : [];
  const passed = new Set(v1.filter((c) => effectiveCheckStatus(c) === "PASS").map((c) => c.objectId));
  for (const b of batches) {
    const last = b.handoffs.find((h) => passed.has(h.id));
    out.set(b.id, last?.receiveReading?.weightG ?? b.initialWeightG);
  }
  return out;
}

import type { CheckStatus } from "@prisma/client";
import { prisma } from "./db";
import { AppError, Errors } from "./errors";
import { withTx, type Actor } from "./audit";
import { RULES, recomputeForCheck } from "./rules";

/** Antrean tinjauan: hasil aturan berstatus Perlu Dicek beserta objek dan angka pembandingnya. */
export async function reviewQueue(opts: { status?: CheckStatus; resolved?: boolean; includeTest?: boolean; limit?: number } = {}) {
  const checks = await prisma.checkResult.findMany({
    where: {
      status: opts.status ?? "NEEDS_REVIEW",
      ...(opts.resolved === undefined ? {} : opts.resolved ? { resolvedAt: { not: null } } : { resolvedAt: null }),
      ...(opts.includeTest ? {} : { testRunId: null }),
    },
    orderBy: { createdAt: "desc" },
    take: opts.limit ?? 200,
  });
  const handoffIds = checks.filter((c) => c.objectType === "HANDOFF").map((c) => c.objectId);
  const photoIds = checks.filter((c) => c.objectType === "PHOTO").map((c) => c.objectId);
  const [handoffs, photos, resolvers] = await Promise.all([
    prisma.handoff.findMany({
      where: { id: { in: handoffIds } },
      include: { batch: { select: { qrCode: true, categoryCode: true } }, lot: { select: { qrCode: true, categoryCode: true } }, fromUnit: { select: { name: true } }, toUnit: { select: { name: true } } },
    }),
    prisma.photo.findMany({ where: { id: { in: photoIds } }, include: { batch: { select: { qrCode: true, categoryCode: true, originUnit: { select: { name: true } } } } } }),
    prisma.user.findMany({ where: { id: { in: checks.map((c) => c.resolvedById).filter(Boolean) as string[] } }, select: { id: true, name: true } }),
  ]);
  const hBy = new Map(handoffs.map((h) => [h.id, h]));
  const pBy = new Map(photos.map((p) => [p.id, p]));
  const uBy = new Map(resolvers.map((u) => [u.id, u.name]));
  return checks.map((c) => {
    let objectQr: string | null = null;
    let context = "";
    let categoryCode: string | null = null;
    if (c.objectType === "HANDOFF") {
      const h = hBy.get(c.objectId);
      objectQr = h?.batch?.qrCode ?? h?.lot?.qrCode ?? null;
      categoryCode = h?.batch?.categoryCode ?? h?.lot?.categoryCode ?? null;
      context = h ? `${h.fromUnit.name} → ${h.toUnit.name}` : "";
    } else if (c.objectType === "PHOTO") {
      const p = pBy.get(c.objectId);
      objectQr = p?.batch?.qrCode ?? null;
      categoryCode = p?.batch?.categoryCode ?? null;
      context = p?.batch ? `Foto setoran di ${p.batch.originUnit.name}` : "Foto belum dipakai batch";
    }
    return {
      id: c.id,
      ruleCode: c.ruleCode,
      ruleName: RULES[c.ruleCode]?.name ?? c.ruleCode,
      ruleVersion: c.ruleVersion,
      objectType: c.objectType,
      objectId: c.objectId,
      objectQr,
      categoryCode,
      context,
      status: c.status,
      detail: c.detail,
      createdAt: c.createdAt,
      resolvedAt: c.resolvedAt,
      resolution: c.resolution,
      resolutionNote: c.resolutionNote,
      resolvedBy: c.resolvedById ? uBy.get(c.resolvedById) ?? null : null,
    };
  });
}

/**
 * Peninjau menutup temuan dengan catatan wajib. Berat asli tidak pernah diubah;
 * keputusan dan catatan masuk log audit, lalu status objek dihitung ulang.
 */
export async function resolveCheck(id: string, input: { decision: "ACCEPTED" | "REJECTED"; note: string }, by: { id: string }, actor: Actor) {
  return withTx(async (tx, audit) => {
    const c = await tx.checkResult.findUnique({ where: { id } });
    if (!c) throw Errors.notFound("Temuan");
    if (c.status === "PASS") throw new AppError(409, "NOTHING_TO_RESOLVE", "Aturan ini lolos sehingga tidak perlu ditinjau");
    if (c.resolvedAt) throw new AppError(409, "ALREADY_RESOLVED", "Temuan ini sudah ditutup");
    const updated = await tx.checkResult.update({
      where: { id },
      data: { resolvedAt: new Date(), resolvedById: by.id, resolution: input.decision, resolutionNote: input.note },
    });
    audit.push({ actor, action: "check.resolve", objectType: "CHECK", objectId: id, before: { resolvedAt: null }, after: { decision: input.decision, note: input.note, ruleCode: c.ruleCode, objectType: c.objectType, objectId: c.objectId } });
    const status = await recomputeForCheck(tx, audit, c.objectType, c.objectId);
    return { check: updated, objectStatus: status ?? null };
  });
}

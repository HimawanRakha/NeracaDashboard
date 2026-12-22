import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, parseQuery } from "@/lib/http";
import { requireUnit, userActor } from "@/lib/auth";
import { withTx } from "@/lib/audit";
import { createBatch } from "@/lib/batches";
import { withRejectionAudit } from "@/lib/rules/rejections";

export const runtime = "nodejs";

const listSchema = z.object({
  status: z.enum(["PENDING", "VERIFIED", "NEEDS_REVIEW", "REJECTED"]).optional(),
  at: z.enum(["here", "origin"]).optional(),
  q: z.string().optional(),
  includeTest: z.enum(["0", "1"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

/** Daftar batch: operator hanya unitnya (asal atau sedang berada), peran lain semua. */
export const GET = route("any", async (req, { user }) => {
  const q = parseQuery(req, listSchema);
  const scope =
    user.role === "OPERATOR"
      ? q.at === "here"
        ? { currentUnitId: user.unitId ?? "-" }
        : { OR: [{ originUnitId: user.unitId ?? "-" }, { currentUnitId: user.unitId ?? "-" }] }
      : {};
  const batches = await prisma.batch.findMany({
    where: {
      ...scope,
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { qrCode: { contains: q.q.toUpperCase() } } : {}),
      ...(q.includeTest === "1" ? {} : { testRunId: null }),
    },
    include: { originUnit: { select: { name: true, code: true } }, currentUnit: { select: { name: true } }, category: { select: { name: true, localTerm: true } }, lotMember: { select: { lot: { select: { qrCode: true } } } } },
    orderBy: { createdAt: "desc" },
    take: q.limit ?? 100,
  });
  return { batches };
});

const createSchema = z.object({
  readingId: z.string().regex(/^\d+$/),
  photoId: z.string().nullable().optional(),
  categoryCode: z.string().min(1),
  grade: z.enum(["A", "B", "C"]),
  depositorId: z.string().nullable().optional(),
  flowStartedAt: z.string().datetime({ offset: true }),
});

/** Alur A — buat batch dari readingId, photoId, kategori, grade, nasabah; mengembalikan kode QR. */
export const POST = route(["OPERATOR", "ADMIN", "TESTER"], async (req, { user }) => {
  const unitId = requireUnit(user);
  const body = await parseBody(req, createSchema);
  const flowStartedAt = new Date(body.flowStartedAt);
  const now = Date.now();
  // Waktu mulai alur dari klien dibatasi agar uji waktu pencatatan tidak dapat dimanipulasi.
  const safeStart = new Date(Math.min(now, Math.max(now - 3_600_000, flowStartedAt.getTime())));
  const batch = await withRejectionAudit(userActor(user), { flow: "A", readingId: body.readingId }, () =>
    withTx((tx, audit) =>
      createBatch(tx, audit, {
        actor: userActor(user),
        userId: user.id,
        unitId,
        readingId: BigInt(body.readingId),
        photoId: body.photoId ?? null,
        categoryCode: body.categoryCode,
        grade: body.grade,
        depositorId: body.depositorId ?? null,
        flowStartedAt: safeStart,
      }),
    ),
  );
  return Response.json(
    { batch: { id: batch.id, qrCode: batch.qrCode, initialWeightG: batch.initialWeightG, status: batch.status, categoryCode: batch.categoryCode, grade: batch.grade, createdAt: batch.createdAt, durationSec: Math.round((batch.createdAt.getTime() - safeStart.getTime()) / 1000) } },
    { status: 201 },
  );
});

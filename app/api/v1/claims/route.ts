import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { createClaim } from "@/lib/claims";

export const runtime = "nodejs";

/** Klaim milik pengklaim (admin melihat semua). */
export const GET = route(["CLAIMANT", "ADMIN", "GOVERNMENT"], async (_req, { user }) => {
  const claims = await prisma.claim.findMany({
    where: { ...(user.role !== "ADMIN" ? { claimantId: user.id } : {}), testRunId: null },
    include: { batch: { select: { qrCode: true, categoryCode: true, originUnit: { select: { name: true } } } }, claimant: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return { claims };
});

const schema = z.object({
  qr: z.string().min(3),
  amountG: z.number().int().positive(),
  purpose: z.enum(["EPR_PRODUSEN", "CAPAIAN_DAERAH"]),
  period: z.string().regex(/^\d{4}-Q[1-4]$/, "Format periode 2027-Q1"),
});

/** Ajukan klaim; 409 bila melebihi tonase tersedia. */
export const POST = route(["CLAIMANT", "ADMIN", "GOVERNMENT"], async (req, { user }) => {
  const body = await parseBody(req, schema);
  const claims = await createClaim({ actor: userActor(user), claimantId: user.id, ...body });
  return Response.json({ claims: claims.map((c) => ({ id: c.id, batchId: c.batchId, amountG: c.amountG, purpose: c.purpose, period: c.period, status: c.status })) }, { status: 201 });
});

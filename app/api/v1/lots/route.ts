import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/http";
import { requireUnit, userActor } from "@/lib/auth";
import { withTx } from "@/lib/audit";
import { createLot } from "@/lib/lots";
import { withRejectionAudit } from "@/lib/rules/rejections";

export const runtime = "nodejs";

export const GET = route("any", async (_req, { user }) => {
  const lots = await prisma.lot.findMany({
    where: { ...(user.role === "OPERATOR" ? { OR: [{ unitId: user.unitId ?? "-" }, { currentUnitId: user.unitId ?? "-" }] } : {}), testRunId: null },
    include: { currentUnit: { select: { name: true } }, category: { select: { name: true } }, _count: { select: { members: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { lots };
});

const schema = z.object({
  qrCodes: z.array(z.string().min(3)).min(1).max(200),
  readingId: z.string().regex(/^\d+$/),
});

/** Alur D — gabung batch menjadi lot dengan readingId lot; menjalankan V4. */
export const POST = route(["OPERATOR", "ADMIN", "TESTER"], async (req, { user }) => {
  const unitId = requireUnit(user);
  const body = await parseBody(req, schema);
  const lot = await withRejectionAudit(userActor(user), { flow: "D", qrCodes: body.qrCodes }, () =>
    withTx((tx, audit) => createLot(tx, audit, { actor: userActor(user), userId: user.id, unitId, qrCodes: body.qrCodes, readingId: BigInt(body.readingId) })),
  );
  return Response.json({ lot: { id: lot.id, qrCode: lot.qrCode, weightG: lot.weightG, categoryCode: lot.categoryCode, members: lot.memberQrs, status: lot.status } }, { status: 201 });
});

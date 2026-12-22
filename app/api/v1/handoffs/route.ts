import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, parseQuery } from "@/lib/http";
import { requireUnit, userActor } from "@/lib/auth";
import { withTx } from "@/lib/audit";
import { sendHandoff } from "@/lib/handoffs";
import { withRejectionAudit } from "@/lib/rules/rejections";

export const runtime = "nodejs";

const listSchema = z.object({ direction: z.enum(["incoming", "outgoing"]).default("incoming"), open: z.enum(["0", "1"]).default("1") });

/** Kiriman masuk/keluar unit operator. */
export const GET = route(["OPERATOR", "ADMIN", "TESTER"], async (req, { user }) => {
  const unitId = requireUnit(user);
  const q = parseQuery(req, listSchema);
  const handoffs = await prisma.handoff.findMany({
    where: {
      ...(q.direction === "incoming" ? { toUnitId: unitId } : { fromUnitId: unitId }),
      ...(q.open === "1" ? { receiveReadingId: null } : {}),
    },
    include: {
      batch: { select: { qrCode: true, categoryCode: true } },
      lot: { select: { qrCode: true, categoryCode: true } },
      fromUnit: { select: { name: true } },
      toUnit: { select: { name: true } },
      sendReading: { select: { weightG: true } },
      receiveReading: { select: { weightG: true } },
    },
    orderBy: { sentAt: "desc" },
    take: 100,
  });
  return { handoffs };
});

const schema = z.object({
  qr: z.string().min(3),
  toUnitId: z.string().min(1),
  readingId: z.string().regex(/^\d+$/),
});

/** Alur B — kirim batch atau lot dengan readingId kirim; menjalankan V2. */
export const POST = route(["OPERATOR", "ADMIN", "TESTER"], async (req, { user }) => {
  const unitId = requireUnit(user);
  const body = await parseBody(req, schema);
  const r = await withRejectionAudit(userActor(user), { flow: "B", qr: body.qr, readingId: body.readingId }, () =>
    withTx((tx, audit) => sendHandoff(tx, audit, { actor: userActor(user), userId: user.id, fromUnitId: unitId, toUnitId: body.toUnitId, qr: body.qr, readingId: BigInt(body.readingId) })),
  );
  return Response.json({ handoff: { id: r.handoff.id, qr: r.qr, objectType: r.objectType, sendG: r.sendG, sentAt: r.handoff.sentAt }, v2: { status: r.v2.status, detail: r.v2.detail } }, { status: 201 });
});

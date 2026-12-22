import { z } from "zod";
import { route, parseBody } from "@/lib/http";
import { requireUnit, userActor } from "@/lib/auth";
import { withTx } from "@/lib/audit";
import { receiveHandoff } from "@/lib/handoffs";
import { withRejectionAudit } from "@/lib/rules/rejections";

export const runtime = "nodejs";

/** Alur C — terima dengan readingId terima; menjalankan V1 dan V7 dan langsung mengembalikan hasilnya. */
export const POST = route<{ id: string }>(["OPERATOR", "ADMIN", "TESTER"], async (req, { params, user }) => {
  const unitId = requireUnit(user);
  const body = await parseBody(req, z.object({ readingId: z.string().regex(/^\d+$/) }));
  const r = await withRejectionAudit(userActor(user), { flow: "C", handoffId: params.id, readingId: body.readingId }, () =>
    withTx((tx, audit) => receiveHandoff(tx, audit, { actor: userActor(user), userId: user.id, unitId, handoffId: params.id, readingId: BigInt(body.readingId) })),
  );
  return {
    handoffId: r.handoff.id,
    qr: r.qr,
    objectType: r.objectType,
    status: r.status,
    sendG: r.sendG,
    receiveG: r.receiveG,
    v1: r.v1,
    v7: r.v7,
  };
});

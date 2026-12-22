import { route } from "@/lib/http";
import { batchPassport } from "@/lib/passport";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

/** Paspor batch: lini waktu, berat, foto, status, hasil aturan. Operator hanya batch yang pernah melewati unitnya. */
export const GET = route<{ qr: string }>("any", async (_req, { params, user }) => {
  const p = await batchPassport(decodeURIComponent(params.qr));
  if (user.role === "OPERATOR" && !p.involvedUnitIds.includes(user.unitId ?? "-")) throw Errors.forbidden();
  return p;
});

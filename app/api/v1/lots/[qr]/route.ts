import { route } from "@/lib/http";
import { lotPassport } from "@/lib/passport";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

/** Paspor lot beserta silsilah batch. */
export const GET = route<{ qr: string }>("any", async (_req, { params, user }) => {
  const p = await lotPassport(decodeURIComponent(params.qr));
  if (user.role === "OPERATOR" && !p.involvedUnitIds.includes(user.unitId ?? "-")) throw Errors.forbidden();
  return p;
});

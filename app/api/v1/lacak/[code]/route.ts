import { publicRoute } from "@/lib/http";
import { normalizeResi } from "@/lib/codes";
import { Errors } from "@/lib/errors";
import { traceShipment } from "@/lib/trace";

export const GET = publicRoute<{ code: string }>("lacak", async (_req, { params }) => {
  const code = normalizeResi(params.code);
  const t = code ? await traceShipment(code) : null;
  if (!t) throw Errors.notFound("Resi");
  return t;
});

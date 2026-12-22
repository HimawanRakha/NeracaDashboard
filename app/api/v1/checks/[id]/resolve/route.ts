import { z } from "zod";
import { route, parseBody } from "@/lib/http";
import { resolveCheck } from "@/lib/reviews";
import { userActor } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z.object({
  decision: z.enum(["ACCEPTED", "REJECTED"]),
  note: z.string().trim().min(10, "Catatan minimal 10 karakter: jelaskan dasar keputusan"),
});

/** Tutup temuan dengan catatan wajib. */
export const POST = route<{ id: string }>(["REVIEWER", "ADMIN"], async (req, { params, user }) => {
  const body = await parseBody(req, schema);
  return resolveCheck(params.id, body, { id: user.id }, userActor(user));
});

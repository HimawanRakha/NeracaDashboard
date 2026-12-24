import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { verifyUnit } from "@/lib/registration";

const schema = z.object({ decision: z.enum(["terima", "tolak"]), note: z.string().trim().max(300).nullish() }).refine((v) => v.decision === "terima" || (v.note?.length ?? 0) >= 3, { path: ["note"], message: "Tulis alasan penolakannya" });

export const POST = route<{ id: string }>(["ADMIN"], async (req, { user, params }) => {
  const b = await parseBody(req, schema);
  return verifyUnit(user, params.id, b.decision, b.note);
});

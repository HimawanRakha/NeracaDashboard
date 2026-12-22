import { z } from "zod";
import { route, parseBody } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { finishRun } from "@/lib/testing/runs";

export const runtime = "nodejs";

/** Tutup uji, hitung ringkasan, kunci rekaman. */
export const POST = route<{ id: string }>(["TESTER", "ADMIN"], async (req, { params, user }) => {
  const body = await parseBody(req, z.object({ abort: z.boolean().optional(), notes: z.string().max(2000).optional() })).catch(() => ({}) as { abort?: boolean; notes?: string });
  const run = await finishRun(params.id, userActor(user), body);
  return { run };
});

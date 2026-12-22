import { z } from "zod";
import { route, parseBody } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { getRunningRun } from "@/lib/testing/runs";
import { recordManual } from "@/lib/testing/manual";

export const runtime = "nodejs";

const schema = z.object({
  referenceG: z.number().int().positive().optional(),
  readingId: z.string().regex(/^\d+$/).optional(),
  minute: z.number().int().min(0).max(240).optional(),
  batchQr: z.string().optional(),
});

/** Rekam satu baris uji manual (uji timbangan dan integrasi alat asli). */
export const POST = route<{ id: string }>(["TESTER", "ADMIN"], async (req, { params, user }) => {
  const run = await getRunningRun(params.id);
  const body = await parseBody(req, schema);
  const record = await recordManual(run, body, userActor(user));
  return Response.json({ record }, { status: 201 });
});

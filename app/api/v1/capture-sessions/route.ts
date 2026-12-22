import { z } from "zod";
import { route, parseBody } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { captureView, startCapture } from "@/lib/capture";

export const runtime = "nodejs";

const schema = z.object({ stationId: z.string().min(1) });

/** POST /api/v1/capture-sessions — kasir memulai sesi foto & aduk untuk satu karung di timbangan ini. */
export const POST = route(["OPERATOR", "ADMIN", "TESTER"], async (req, { user }) => {
  const body = await parseBody(req, schema);
  const s = await startCapture(user, body.stationId, userActor(user));
  return Response.json(await captureView(user, s.id), { status: 201 });
});

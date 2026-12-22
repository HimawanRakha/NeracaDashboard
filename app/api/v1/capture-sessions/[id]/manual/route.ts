import { route } from "@/lib/http";
import { requestManualShot } from "@/lib/capture";

export const runtime = "nodejs";

/** POST /api/v1/capture-sessions/:id/manual — kasir meminta HP memotret sekarang tanpa menunggu timbangan stabil. */
export const POST = route<{ id: string }>(["OPERATOR", "ADMIN", "TESTER"], async (_req, { params, user }) => requestManualShot(user, params.id));

import { route } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { cancelCapture } from "@/lib/capture";

export const runtime = "nodejs";

/** POST /api/v1/capture-sessions/:id/cancel — batalkan sesi; foto tetap tersimpan sebagai data latih. */
export const POST = route<{ id: string }>(["OPERATOR", "ADMIN", "TESTER"], async (_req, { params, user }) => cancelCapture(user, params.id, userActor(user)));

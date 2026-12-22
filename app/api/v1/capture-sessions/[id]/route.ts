import { route } from "@/lib/http";
import { captureView } from "@/lib/capture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/v1/capture-sessions/:id — foto terkumpul, suara per foto, dan usulan gabungan. */
export const GET = route<{ id: string }>(["OPERATOR", "ADMIN", "TESTER"], async (_req, { params, user }) => captureView(user, params.id));

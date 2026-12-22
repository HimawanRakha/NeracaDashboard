import { route } from "@/lib/http";
import { cameraPoll } from "@/lib/capture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/stations/:id/camera — dipanggil HP kamera tiap detik (menandai kamera terhubung).
 * Kasir memakai ?peek=1 untuk melihat status tanpa dihitung sebagai kamera.
 */
export const GET = route<{ id: string }>(["OPERATOR", "ADMIN", "TESTER"], async (req, { params, user }) => {
  const peek = req.nextUrl.searchParams.get("peek") === "1";
  return cameraPoll(user, params.id, !peek);
});

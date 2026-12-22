import { route } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { Errors } from "@/lib/errors";
import { addShot } from "@/lib/capture";

export const runtime = "nodejs";

/**
 * POST /api/v1/capture-sessions/:id/photos (multipart) — satu foto dari HP kamera atau unggahan kasir.
 * Kolom: file (wajib), readingId (bacaan stabil yang memicu foto), retakes (jumlah ulang karena buram/gelap).
 */
export const POST = route<{ id: string }>(["OPERATOR", "ADMIN", "TESTER"], async (req, { params, user }) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") throw Errors.invalid('Lampirkan foto pada kolom "file"');
  const readingId = form?.get("readingId");
  const retakes = Number(form?.get("retakes") ?? "");
  const view = await addShot(
    user,
    params.id,
    Buffer.from(await file.arrayBuffer()),
    { readingId: typeof readingId === "string" && /^\d+$/.test(readingId) ? readingId : null, retakes: Number.isInteger(retakes) && retakes >= 0 ? retakes : null },
    userActor(user),
  );
  return Response.json(view, { status: 201 });
});

import { route } from "@/lib/http";
import { savePhoto } from "@/lib/photos";
import { userActor } from "@/lib/auth";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

/**
 * POST /api/v1/photos (multipart, kolom "file") — simpan berkas, jalankan model CV di dalam aplikasi,
 * hitung pHash, jalankan V3. Mengembalikan photoId dan tiga usulan.
 */
export const POST = route(["OPERATOR", "ADMIN", "TESTER"], async (req, { user }) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") throw Errors.invalid("Lampirkan foto pada kolom \"file\"");
  const buffer = Buffer.from(await file.arrayBuffer());
  const r = await savePhoto(buffer, { uploadedById: user.id, actor: userActor(user) });
  return Response.json(
    { photoId: r.photoId, suggest: r.suggest, top: r.top, modelVersion: r.modelVersion, duplicateOf: r.duplicateOf, cvLatencyMs: r.cvLatencyMs, cvReason: r.cvReason ?? null },
    { status: 201 },
  );
});

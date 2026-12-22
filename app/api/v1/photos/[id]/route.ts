import { route } from "@/lib/http";
import { readPhotoFile } from "@/lib/photos";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

/** Berkas foto material (hanya untuk pengguna yang masuk). */
export const GET = route<{ id: string }>("any", async (_req, { params }) => {
  const f = await readPhotoFile(params.id);
  if (!f) throw Errors.notFound("Foto");
  return new Response(new Uint8Array(f.data), {
    headers: { "Content-Type": f.contentType, "Cache-Control": "private, max-age=86400", "X-Photo-Sha256": f.photo.sha256 },
  });
});

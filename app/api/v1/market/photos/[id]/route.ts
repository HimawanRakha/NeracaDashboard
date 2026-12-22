import { prisma } from "@/lib/db";
import { readPhotoFile } from "@/lib/photos";
import { errorResponse } from "@/lib/http";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

/** Foto barang di pasar. Terbuka tanpa masuk, tetapi hanya untuk foto yang menempel pada barang toko. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const listed = await prisma.batch.findFirst({ where: { photoId: id, saleState: { not: null } }, select: { id: true } });
    if (!listed) throw Errors.notFound("Foto");
    const f = await readPhotoFile(id);
    if (!f) throw Errors.notFound("Foto");
    return new Response(new Uint8Array(f.data), { headers: { "Content-Type": f.contentType, "Cache-Control": "public, max-age=86400" } });
  } catch (e) {
    return errorResponse(e);
  }
}

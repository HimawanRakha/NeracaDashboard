import { after } from "next/server";
import { readCameraToken } from "@/lib/camera-token";
import { addPhoto, checkView, evaluatePhoto } from "@/lib/checks";
import { AppError } from "@/lib/errors";
import { json, publicRoute } from "@/lib/http";
import { photoFromRequest } from "@/lib/photos";

/** Penilaian foto oleh Gemini berjalan setelah jawaban dikirim; di Vercel fungsinya diberi waktu sampai 60 detik. */
export const maxDuration = 60;

/** Dipakai HP lewat tautan bertanda tangan. Hanya jumlah foto dan jenisnya yang terlihat, bukan data lembaga lain. */
function open(token: string) {
  const t = readCameraToken(token);
  if (!t) throw new AppError(410, "TAUTAN_HABIS", "Tautan kamera sudah tidak berlaku. Buka QR baru dari komputer.");
  return t;
}
const brief = async (checkId: string) => { const c = await checkView(checkId); return { status: c.status, left: c.left, photos: c.photos.map((p) => ({ id: p.id, state: p.result.state, reason: p.result.state === "GAGAL" ? p.result.reason : null })) }; };

export const GET = publicRoute<{ token: string }>("kamera", async (_req, { params }) => brief(open(params.token).checkId), 120);

export const POST = publicRoute<{ token: string }>("kamera-kirim", async (req, { params }) => {
  const { checkId } = open(params.token);
  const photoId = await addPhoto(checkId, await photoFromRequest(req));
  after(() => evaluatePhoto(photoId));
  return json(await brief(checkId), 201);
}, 20);

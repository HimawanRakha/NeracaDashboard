import { after } from "next/server";
import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { addPhoto, checkView, evaluatePhoto } from "@/lib/checks";
import { json, route } from "@/lib/http";
import { photoFromRequest } from "@/lib/photos";

/** Penilaian foto oleh Gemini berjalan setelah jawaban dikirim; di Vercel fungsinya diberi waktu sampai 60 detik. */
export const maxDuration = 60;

export const POST = route<{ id: string }>(SELLER_ROLES, async (req, { user, params }) => {
  const unitId = requireUnit(user);
  const photoId = await addPhoto(params.id, await photoFromRequest(req), unitId);
  after(() => evaluatePhoto(photoId));
  return json(await checkView(params.id, unitId), 201);
});

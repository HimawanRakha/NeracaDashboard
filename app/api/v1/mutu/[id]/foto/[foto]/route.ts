import { after } from "next/server";
import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { checkView, evaluatePhoto, removePhoto, retryPhoto } from "@/lib/checks";
import { route } from "@/lib/http";

/** Penilaian foto oleh Gemini berjalan setelah jawaban dikirim; di Vercel fungsinya diberi waktu sampai 60 detik. */
export const maxDuration = 60;

type P = { id: string; foto: string };

/** Menilai ulang satu foto. */
export const POST = route<P>(SELLER_ROLES, async (_req, { user, params }) => {
  const unitId = requireUnit(user);
  await retryPhoto(unitId, params.id, params.foto);
  after(() => evaluatePhoto(params.foto));
  return checkView(params.id, unitId);
});

/** Membuang foto selama pemeriksaan belum disimpan. */
export const DELETE = route<P>(SELLER_ROLES, async (_req, { user, params }) => {
  const unitId = requireUnit(user);
  await removePhoto(unitId, params.id, params.foto);
  return checkView(params.id, unitId);
});

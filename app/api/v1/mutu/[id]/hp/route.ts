import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { cameraToken } from "@/lib/camera-token";
import { checkView } from "@/lib/checks";
import { qrSvg } from "@/lib/codes";
import { route } from "@/lib/http";
import { phoneBase } from "@/lib/lan-url";

/** Tautan dan QR supaya HP bisa dipakai sebagai kamera tanpa masuk akun. */
export const POST = route<{ id: string }>(SELLER_ROLES, async (_req, { user, params }) => {
  const c = await checkView(params.id, requireUnit(user));
  const { token, until } = cameraToken(c.id);
  const base = await phoneBase();
  const url = `${base.url}/kamera/${token}`;
  return { url, until, lan: base.lan, svg: await qrSvg(url) };
});

import { route } from "@/lib/http";
import { requireUnit } from "@/lib/auth";
import { normalizeResi } from "@/lib/resi";
import { Errors } from "@/lib/errors";
import { scanShipment } from "@/lib/shipments";

export const GET = route<{ code: string }>(["PEMASOK", "PENGEPUL", "RECYCLER"], async (_req, { user, params }) => {
  const code = normalizeResi(params.code);
  if (!code) throw Errors.unprocessable("RESI_SALAH", "QR ini bukan resi CycleSale.");
  return scanShipment(requireUnit(user), code);
});

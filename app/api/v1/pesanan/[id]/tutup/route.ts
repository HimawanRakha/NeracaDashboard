import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { requireUnit } from "@/lib/auth";
import { closeOrder } from "@/lib/orders";

/** Penjual menolak, atau pembeli membatalkan. Alasannya wajib dan masuk jejak perubahan. */
export const POST = route<{ id: string }>(["PEMASOK", "PENGEPUL", "RECYCLER"], async (req, { user, params }) => {
  const { reason } = await parseBody(req, z.object({ reason: z.string().trim().min(3, "Tulis alasannya, minimal 3 huruf").max(200) }));
  return closeOrder(user, requireUnit(user), params.id, reason);
});

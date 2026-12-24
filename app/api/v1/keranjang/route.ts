import { parseBody, route } from "@/lib/http";
import { BUYER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { cartSchema, cartView, setCart } from "@/lib/orders";

export const GET = route(BUYER_ROLES, async (_req, { user }) => ({ lines: await cartView(user.id) }));
/** Berat 0 menghapus barisnya. */
export const PUT = route(BUYER_ROLES, async (req, { user }) => {
  await setCart(user, requireUnit(user), await parseBody(req, cartSchema));
  return { lines: await cartView(user.id) };
});

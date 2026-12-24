import { route } from "@/lib/http";
import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { approveOrder } from "@/lib/orders";

export const POST = route<{ id: string }>(SELLER_ROLES, async (_req, { user, params }) => approveOrder(user, requireUnit(user), params.id));

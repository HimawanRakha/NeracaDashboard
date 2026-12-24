import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { checkView } from "@/lib/checks";
import { route } from "@/lib/http";

export const GET = route<{ id: string }>(SELLER_ROLES, async (_req, { user, params }) => checkView(params.id, requireUnit(user)));

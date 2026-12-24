import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { saveCheck, saveCheckSchema } from "@/lib/checks";
import { parseBody, route } from "@/lib/http";

export const POST = route<{ id: string }>(SELLER_ROLES, async (req, { user, params }) => saveCheck(user, requireUnit(user), params.id, await parseBody(req, saveCheckSchema)));

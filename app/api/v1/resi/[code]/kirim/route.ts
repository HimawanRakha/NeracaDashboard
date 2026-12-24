import { parseBody, route } from "@/lib/http";
import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { sendSchema, sendShipment } from "@/lib/shipments";

export const POST = route<{ code: string }>(SELLER_ROLES, async (req, { user, params }) => sendShipment(user, requireUnit(user), params.code, await parseBody(req, sendSchema)));

import { parseBody, route } from "@/lib/http";
import { BUYER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { receiveSchema, receiveShipment } from "@/lib/shipments";

export const POST = route<{ code: string }>(BUYER_ROLES, async (req, { user, params }) => receiveShipment(user, requireUnit(user), params.code, await parseBody(req, receiveSchema)));

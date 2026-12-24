import { requireUnit } from "@/lib/auth";
import { parseBody, route } from "@/lib/http";
import { priceSchema, savePrice } from "@/lib/opname";

export const PUT = route(["PEMASOK", "PENGEPUL"], async (req, { user }) => savePrice(user, requireUnit(user), await parseBody(req, priceSchema)));

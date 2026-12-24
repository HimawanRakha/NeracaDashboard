import { z } from "zod";
import { json, parseBody, route } from "@/lib/http";
import { BUYER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { createOrders, orderItemsSchema } from "@/lib/orders";

export const POST = route(BUYER_ROLES, async (req, { user }) => {
  const body = await parseBody(req, z.object({ lines: orderItemsSchema, note: z.string().trim().max(200).nullish() }));
  return json(await createOrders(user, requireUnit(user), body.lines, body.note), 201);
});

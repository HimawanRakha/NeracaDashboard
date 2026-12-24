import { json, parseBody, route } from "@/lib/http";
import { BUYER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { orderPlan, orderPlanSchema } from "@/lib/plans";

export const POST = route(BUYER_ROLES, async (req, { user }) => json(await orderPlan(user, requireUnit(user), await parseBody(req, orderPlanSchema)), 201));

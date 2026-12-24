import { requireUnit } from "@/lib/auth";
import { json, parseBody, route } from "@/lib/http";
import { createOpname, opnameSchema } from "@/lib/opname";

export const POST = route(["PEMASOK", "PENGEPUL"], async (req, { user }) => json(await createOpname(user, requireUnit(user), await parseBody(req, opnameSchema)), 201));

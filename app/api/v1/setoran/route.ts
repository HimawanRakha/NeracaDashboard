import { requireUnit } from "@/lib/auth";
import { createDeposit, depositSchema, recentDeposits } from "@/lib/deposits";
import { json, parseBody, route } from "@/lib/http";

export const GET = route(["PEMASOK", "PENGEPUL"], async (_req, { user }) => ({ items: await recentDeposits(requireUnit(user), 20) }));
export const POST = route(["PEMASOK", "PENGEPUL"], async (req, { user }) => json(await createDeposit(user, requireUnit(user), await parseBody(req, depositSchema)), 201));

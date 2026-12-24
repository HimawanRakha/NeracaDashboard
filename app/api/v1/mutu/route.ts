import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { startCheck, startCheckSchema } from "@/lib/checks";
import { json, parseBody, route } from "@/lib/http";

/** Memulai pemeriksaan mutu, atau melanjutkan yang masih terbuka. */
export const POST = route(SELLER_ROLES, async (req, { user }) => json(await startCheck(user, requireUnit(user), (await parseBody(req, startCheckSchema)).materialCode), 201));

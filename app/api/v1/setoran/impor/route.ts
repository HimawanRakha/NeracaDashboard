import { requireUnit } from "@/lib/auth";
import { json, parseBody, route } from "@/lib/http";
import { importDeposits, importSchema } from "@/lib/import/save";

export const POST = route(["PEMASOK"], async (req, { user }) => json(await importDeposits(user, requireUnit(user), await parseBody(req, importSchema)), 201));

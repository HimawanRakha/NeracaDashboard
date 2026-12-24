import { json, parseBody, route } from "@/lib/http";
import { saveRules, saveRulesSchema } from "@/lib/rules-admin";

export const POST = route(["ADMIN"], async (req, { user }) => json(await saveRules(user, await parseBody(req, saveRulesSchema)), 201));

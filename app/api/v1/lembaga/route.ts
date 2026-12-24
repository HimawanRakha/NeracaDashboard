import { saveUnitProfile, unitProfileSchema } from "@/lib/account";
import { parseBody, route } from "@/lib/http";

export const PUT = route("any", async (req, { user }) => saveUnitProfile(user, await parseBody(req, unitProfileSchema)));

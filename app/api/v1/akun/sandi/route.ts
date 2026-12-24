import { changePassword, passwordSchema } from "@/lib/account";
import { parseBody, route } from "@/lib/http";

export const PUT = route("any", async (req, { user }) => changePassword(user, await parseBody(req, passwordSchema)));

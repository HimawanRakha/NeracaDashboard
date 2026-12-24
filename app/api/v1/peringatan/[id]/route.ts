import { flagSchema, handleFlag } from "@/lib/flags";
import { parseBody, route } from "@/lib/http";
import { requireRegion } from "@/lib/region-access";

export const POST = route<{ id: string }>(["PEMERINTAH", "ADMIN"], async (req, { user, params }) => {
  await requireRegion(user);
  return handleFlag(user, params.id, await parseBody(req, flagSchema));
});

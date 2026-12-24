import { parseQuery, publicRoute } from "@/lib/http";
import { getSessionUser } from "@/lib/auth";
import { needSchema, recommendFor } from "@/lib/plans";

export const GET = publicRoute("rekomendasi", async (req) => {
  const user = await getSessionUser();
  return recommendFor(parseQuery(req, needSchema), user?.unitId);
}, 90);

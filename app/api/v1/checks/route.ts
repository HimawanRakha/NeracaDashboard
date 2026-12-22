import { z } from "zod";
import { route, parseQuery } from "@/lib/http";
import { reviewQueue } from "@/lib/reviews";

export const runtime = "nodejs";

const schema = z.object({
  status: z.enum(["PASS", "NEEDS_REVIEW", "REJECTED"]).default("NEEDS_REVIEW"),
  resolved: z.enum(["0", "1", "all"]).default("0"),
  includeTest: z.enum(["0", "1"]).default("0"),
});

/** GET /checks?status=NEEDS_REVIEW — antrean tinjauan. */
export const GET = route(["REVIEWER", "ADMIN"], async (req) => {
  const q = parseQuery(req, schema);
  const items = await reviewQueue({ status: q.status, resolved: q.resolved === "all" ? undefined : q.resolved === "1", includeTest: q.includeTest === "1" });
  return { checks: items };
});

import { z } from "zod";
import { route, parseQuery } from "@/lib/http";
import { availableBatches, availableSummary } from "@/lib/claims";

export const runtime = "nodejs";

/** Tonase tersedia per kategori, periode, dan tujuan; dengan ?detail=1 juga per batch. */
export const GET = route(["CLAIMANT", "ADMIN", "GOVERNMENT"], async (req) => {
  const q = parseQuery(req, z.object({ detail: z.enum(["0", "1"]).default("0"), category: z.string().optional() }));
  const summary = await availableSummary();
  return { summary, ...(q.detail === "1" ? { batches: await availableBatches({ categoryCode: q.category }) } : {}) };
});

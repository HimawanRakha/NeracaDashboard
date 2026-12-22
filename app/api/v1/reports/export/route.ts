import { z } from "zod";
import { route, parseQuery } from "@/lib/http";
import { unitPeriodExport, toCsv } from "@/lib/reports";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

const schema = z.object({
  format: z.enum(["csv", "json"]).default("csv"),
  from: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  unitId: z.string().optional(),
  includeTest: z.enum(["0", "1"]).default("0"),
});

/** Rekap per unit per periode dalam CSV atau JSON. Operator hanya unitnya sendiri. */
export const GET = route(["ADMIN", "OPERATOR", "GOVERNMENT"], async (req, { user }) => {
  const q = parseQuery(req, schema);
  if (user.role === "OPERATOR") {
    if (q.unitId && q.unitId !== user.unitId) throw Errors.forbidden();
    q.unitId = user.unitId ?? "-";
  }
  const rows = await unitPeriodExport({ from: q.from, to: q.to, unitId: q.unitId, includeTest: q.includeTest === "1" });
  const stamp = new Date().toISOString().slice(0, 10);
  if (q.format === "json") {
    return new Response(JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="neraca-rekap-${stamp}.json"` },
    });
  }
  return new Response(toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="neraca-rekap-${stamp}.csv"` },
  });
});

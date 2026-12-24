import { BUYER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { toCsv } from "@/lib/exports";
import { route } from "@/lib/http";
import { materialBySlug } from "@/lib/materials";
import { originTable } from "@/lib/origins";
import { reportMonths } from "@/lib/unit-report";

/** Unduhan CSV asal bahan baku milik pembeli sendiri. */
export const GET = route(BUYER_ROLES, async (req, { user }) => {
  const q = req.nextUrl.searchParams, months = reportMonths(q.get("bulan") ?? undefined);
  const t = await originTable(requireUnit(user), months, materialBySlug(q.get("jenis"))?.code);
  return new Response(toCsv(t), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${t.name}-${months[0]}-${months[months.length - 1]}.csv"`, "Cache-Control": "no-store" } });
});

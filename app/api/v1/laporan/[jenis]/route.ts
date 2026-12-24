import { SELLER_ROLES } from "@/lib/access";
import { requireUnit } from "@/lib/auth";
import { Errors } from "@/lib/errors";
import { toCsv } from "@/lib/exports";
import { route } from "@/lib/http";
import { reportMonths, UNIT_EXPORTS, type UnitExport } from "@/lib/unit-report";

/** Unduhan CSV milik lembaga sendiri. */
export const GET = route<{ jenis: string }>(SELLER_ROLES, async (req, { user, params }) => {
  if (!Object.hasOwn(UNIT_EXPORTS, params.jenis)) throw Errors.notFound("Laporan");
  const months = reportMonths(req.nextUrl.searchParams.get("bulan") ?? undefined);
  const t = await UNIT_EXPORTS[params.jenis as UnitExport](requireUnit(user), months);
  return new Response(toCsv(t), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${t.name}-${months[0]}-${months[months.length - 1]}.csv"`, "Cache-Control": "no-store" } });
});

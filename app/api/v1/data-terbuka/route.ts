import { publicRoute } from "@/lib/http";
import { openDataset, toCsv } from "@/lib/exports";
import { lastMonths } from "@/lib/region";

/** Dataset terbuka: agregat 12 bulan per kecamatan dan jenis, tanpa data pribadi. */
export const GET = publicRoute("data-terbuka", async () => {
  const t = await openDataset({ months: lastMonths(12) });
  return new Response(toCsv(t), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${t.name}.csv"`, "Cache-Control": "public, max-age=300" } });
}, 20, 60);

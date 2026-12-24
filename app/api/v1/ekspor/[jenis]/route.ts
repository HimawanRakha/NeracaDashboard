import { Errors } from "@/lib/errors";
import { EXPORTS, toCsv, type ExportKind, today } from "@/lib/exports";
import { route } from "@/lib/http";
import { filterFrom, requireRegion } from "@/lib/region-access";
import { readRegionQuery } from "@/lib/region-query";

/** Berkas CSV untuk pemerintah daerah, mengikuti saringan yang sedang dipakai di layar. */
export const GET = route<{ jenis: string }>(["PEMERINTAH", "ADMIN"], async (req, { user, params }) => {
  await requireRegion(user);
  if (!Object.hasOwn(EXPORTS, params.jenis)) throw Errors.notFound("Berkas");
  const f = await filterFrom(readRegionQuery({ bulan: "3", ...Object.fromEntries(req.nextUrl.searchParams) }));
  const t = await EXPORTS[params.jenis as ExportKind](f);
  const name = [t.name, ...(params.jenis === "stok" || params.jenis === "pemasok" || params.jenis === "uji" ? [today()] : [f.months[0], f.months[f.months.length - 1]]), f.district?.toLowerCase().replace(/[^a-z]+/g, "-")].filter(Boolean).join("_");
  return new Response(toCsv(t), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" } });
});

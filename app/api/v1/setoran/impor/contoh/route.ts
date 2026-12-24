import { route } from "@/lib/http";
import { sampleFile } from "@/lib/import/sample";

export const GET = route(["PEMASOK"], async () => new Response(sampleFile(), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="contoh-setoran.csv"', "Cache-Control": "no-store" } }));

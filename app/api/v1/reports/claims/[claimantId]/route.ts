import { z } from "zod";
import { route, parseQuery } from "@/lib/http";
import { claimReport } from "@/lib/claims";
import { toCsv } from "@/lib/reports";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

/** Laporan ketertelusuran klaim: batch, asal, riwayat serah terima, nomor klaim (CSV atau JSON). */
export const GET = route<{ claimantId: string }>(["CLAIMANT", "ADMIN", "GOVERNMENT"], async (req, { params, user }) => {
  const claimantId = params.claimantId === "me" ? user.id : params.claimantId;
  if (user.role !== "ADMIN" && claimantId !== user.id) throw Errors.forbidden();
  const { format } = parseQuery(req, z.object({ format: z.enum(["csv", "json"]).default("json") }));
  const rows = await claimReport(claimantId);
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "csv") {
    const flat = rows.map((r) => ({
      nomor_klaim: r.claimNo,
      status: r.status,
      tujuan: r.purpose,
      periode: r.period,
      tonase_kg: r.amountG / 1000,
      batch: r.batchQr,
      kategori: r.category,
      asal: r.origin,
      wilayah_asal: r.originRegion,
      riwayat_serah_terima: r.chain.map((c) => `${c.from} → ${c.to} (${c.via}; kirim ${c.sendG / 1000} kg, terima ${c.receiveG === null ? "-" : c.receiveG / 1000} kg)`).join(" | "),
      diajukan: r.createdAt.toISOString(),
      dibatalkan: r.cancelledAt?.toISOString() ?? "",
    }));
    return new Response(toCsv(flat), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="neraca-klaim-${stamp}.csv"` },
    });
  }
  return { claimantId, generatedAt: new Date().toISOString(), claims: rows };
});

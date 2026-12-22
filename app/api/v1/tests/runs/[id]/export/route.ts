import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseQuery } from "@/lib/http";
import { Errors } from "@/lib/errors";
import { exportRecords, exportTable } from "@/lib/testing/export";

export const runtime = "nodejs";

/** Tabel Lampiran dengan kolom sesuai proposal (?rows=all untuk semua baris rekaman). */
export const GET = route<{ id: string }>(["TESTER", "ADMIN"], async (req, { params }) => {
  const q = parseQuery(req, z.object({ format: z.enum(["csv"]).default("csv"), rows: z.enum(["table", "all"]).default("table") }));
  const run = await prisma.testRun.findUnique({ where: { id: params.id } });
  if (!run) throw Errors.notFound("Uji");
  const records = await prisma.testRecord.findMany({ where: { runId: run.id }, orderBy: { seq: "asc" } });
  const body = q.rows === "all" ? exportRecords(run, records) : exportTable(run, records);
  const name = `${run.code}${q.rows === "all" ? "-rekaman" : ""}.csv`;
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` } });
});

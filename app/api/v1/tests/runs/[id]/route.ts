import { prisma } from "@/lib/db";
import { route } from "@/lib/http";
import { Errors } from "@/lib/errors";
import { computeSummary } from "@/lib/testing/summaries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Rincian uji per baris, dengan ringkasan sementara bila uji masih berjalan. */
export const GET = route<{ id: string }>(["TESTER", "ADMIN"], async (_req, { params }) => {
  const run = await prisma.testRun.findUnique({ where: { id: params.id }, include: { startedBy: { select: { name: true } } } });
  if (!run) throw Errors.notFound("Uji");
  const records = await prisma.testRecord.findMany({ where: { runId: run.id }, orderBy: { seq: "asc" } });
  return { run, records, summary: run.summary ?? computeSummary(run, records), provisional: run.state === "RUNNING" };
});

import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, parseQuery } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { openRun } from "@/lib/testing/runs";

export const runtime = "nodejs";

const KINDS = ["SCALE_ACCURACY", "SCALE_STABILITY", "OFFLINE_QUEUE", "CHAIN_TRACE", "ANOMALY_DETECTION", "DOUBLE_CLAIM", "CV_EVAL", "MATCHING", "RECORDING_TIME", "INTEGRATION"] as const;

export const GET = route(["TESTER", "ADMIN"], async (req) => {
  const q = parseQuery(req, z.object({ kind: z.enum(KINDS).optional() }));
  const runs = await prisma.testRun.findMany({
    where: q.kind ? { kind: q.kind } : {},
    include: { startedBy: { select: { name: true } }, _count: { select: { records: true } } },
    orderBy: { startedAt: "desc" },
    take: 200,
  });
  return { runs };
});

const schema = z.object({
  kind: z.enum(KINDS),
  title: z.string().trim().max(120).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  stationId: z.string().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

/** Buka uji baru: jenis, judul, konfigurasi; mengembalikan kode uji. */
export const POST = route(["TESTER", "ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, schema);
  const run = await openRun({ ...body, userId: user.id, actor: userActor(user) });
  return Response.json({ run }, { status: 201 });
});

import { prisma } from "@/lib/db";
import { route } from "@/lib/http";
import { Errors } from "@/lib/errors";
import { latestReading } from "@/lib/readings";
import { activeRuleConfig } from "@/lib/rules/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Pembacaan stabil terbaru yang belum dipakai, maksimal 60 detik. */
export const GET = route<{ id: string }>(["OPERATOR", "ADMIN", "TESTER"], async (_req, { params, user }) => {
  const station = await prisma.station.findUnique({ where: { id: params.id } });
  if (!station) throw Errors.notFound("Stasiun");
  if (user.role === "OPERATOR" && station.unitId !== user.unitId) throw Errors.forbidden();
  const cfg = await activeRuleConfig();
  const r = await latestReading(station.id, cfg.params.readingFreshSec);
  return {
    station: { id: station.id, lastSeenAt: station.lastSeenAt, capacityG: station.capacityG, isSimulator: station.isSimulator },
    freshSec: cfg.params.readingFreshSec,
    reading: r
      ? { id: r.id.toString(), seq: r.seq, weightG: r.weightG, measuredAt: r.measuredAt, receivedAt: r.receivedAt, ageSec: Math.round((Date.now() - r.receivedAt.getTime()) / 1000) }
      : null,
  };
});

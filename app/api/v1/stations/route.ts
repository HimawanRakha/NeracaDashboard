import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/http";
import { generateApiKey } from "@/lib/readings";
import { withTx } from "@/lib/audit";
import { userActor } from "@/lib/auth";

export const runtime = "nodejs";

/** Daftar stasiun: admin/penguji melihat semua, operator hanya stasiun unitnya. */
export const GET = route("any", async (_req, { user }) => {
  const where = user.role === "ADMIN" || user.role === "TESTER" ? {} : { unitId: user.unitId ?? "-" };
  const stations = await prisma.station.findMany({ where, include: { unit: { select: { code: true, name: true, isTest: true } } }, orderBy: { id: "asc" } });
  const since = new Date(Date.now() - 24 * 3_600_000);
  const counts = await prisma.reading.groupBy({ by: ["stationId"], _count: { _all: true }, _max: { receivedAt: true } });
  const today = await prisma.reading.groupBy({ by: ["stationId"], where: { receivedAt: { gte: since } }, _count: { _all: true } });
  const rejected = await prisma.auditLog.groupBy({ by: ["actorId"], where: { action: "reading.rejected", actorType: "STATION" }, _count: { _all: true } });
  const dups = await prisma.auditLog.groupBy({ by: ["actorId"], where: { action: "reading.duplicate", actorType: "STATION" }, _count: { _all: true } });
  const m = <T extends { stationId?: string; actorId?: string }>(rows: T[], key: "stationId" | "actorId") => new Map(rows.map((r) => [r[key] as string, r]));
  const c = m(counts, "stationId");
  const t = m(today, "stationId");
  const r = m(rejected, "actorId");
  const d = m(dups, "actorId");
  return {
    stations: stations.map(({ apiKeyHash: _h, ...s }) => ({
      ...s,
      readings: c.get(s.id)?._count._all ?? 0,
      readings24h: t.get(s.id)?._count._all ?? 0,
      rejected: r.get(s.id)?._count._all ?? 0,
      duplicates: d.get(s.id)?._count._all ?? 0,
    })),
  };
});

const createSchema = z.object({
  id: z.string().regex(/^[A-Z0-9-]{2,32}$/, "Gunakan huruf kapital, angka, dan tanda hubung, mis. BS-03"),
  unitId: z.string().min(1),
  capacityG: z.number().int().positive(),
  isSimulator: z.boolean().default(false),
});

/** Mendaftarkan stasiun; kunci API asli hanya ditampilkan sekali. */
export const POST = route(["ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, createSchema);
  const apiKey = generateApiKey(body.id);
  const station = await withTx(async (tx, audit) => {
    const s = await tx.station.create({ data: { ...body, apiKeyHash: await bcrypt.hash(apiKey, 10) } });
    audit.push({ actor: userActor(user), action: "station.create", objectType: "STATION", objectId: s.id, after: { unitId: s.unitId, capacityG: s.capacityG, isSimulator: s.isSimulator } });
    return s;
  });
  return Response.json({ station: { id: station.id, unitId: station.unitId, capacityG: station.capacityG }, apiKey, note: "Simpan kunci ini sekarang; kunci tidak dapat ditampilkan lagi." }, { status: 201 });
});

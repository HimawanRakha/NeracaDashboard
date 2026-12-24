import bcrypt from "bcryptjs";
import { z } from "zod";
import { withTx } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { prisma } from "./db";
import { Errors } from "./errors";
import { generateApiKey, latestReading } from "./readings";
import { activeRules } from "./rules";

export const stationSchema = z.object({ unitId: z.string().min(1, "Pilih lembaganya"), name: z.string().trim().min(3, "Nama minimal 3 huruf").max(60), capacityKg: z.number().int().min(5).max(5000), hasMoisture: z.boolean().default(false) });

export const ONLINE_MS = 90_000;

export async function listStations() {
  const since = new Date(Date.now() - 86_400_000);
  const [rows, counts] = await Promise.all([
    prisma.station.findMany({ include: { unit: { select: { name: true, code: true, district: true, type: true } } }, orderBy: [{ active: "desc" }, { id: "asc" }] }),
    prisma.reading.groupBy({ by: ["stationId"], where: { receivedAt: { gte: since } }, _count: { _all: true } }),
  ]);
  return rows.map((s) => ({
    id: s.id, name: s.name, unit: s.unit, capacityKg: s.capacityG / 1000, firmware: s.firmware, hasMoisture: s.hasMoisture, active: s.active, lastSeenAt: s.lastSeenAt, calibratedAt: s.calibratedAt,
    online: Boolean(s.active && s.lastSeenAt && Date.now() - s.lastSeenAt.getTime() < ONLINE_MS), readings24h: counts.find((c) => c.stationId === s.id)?._count._all ?? 0,
  }));
}
export type StationRow = Awaited<ReturnType<typeof listStations>>[number];

/** Angka terbaru satu timbangan, untuk layar kalibrasi. */
export async function stationLive(id: string) {
  const s = await prisma.station.findUnique({ where: { id }, select: { id: true, name: true, active: true, lastSeenAt: true } });
  if (!s) throw Errors.notFound("Timbangan");
  const r = await latestReading(id, (await activeRules()).readingFreshSec);
  return { online: Boolean(s.active && s.lastSeenAt && Date.now() - s.lastSeenAt.getTime() < ONLINE_MS), weight: r ? { id: r.id.toString(), value: r.value } : null };
}

/** Kunci API hanya dikembalikan sekali; yang tersimpan hanya hash-nya. */
export async function createStation(user: SessionUser, input: z.infer<typeof stationSchema>) {
  const key = generateApiKey();
  const apiKeyHash = await bcrypt.hash(key, 10);
  return withTx(async (tx, audit) => {
    const unit = await tx.unit.findUnique({ where: { id: input.unitId }, select: { id: true, name: true, type: true } });
    if (!unit || unit.type === "PEMERINTAH") throw Errors.notFound("Lembaga");
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7243002)`;
    const ids = await tx.station.findMany({ select: { id: true } });
    const next = Math.max(0, ...ids.map((s) => Number(s.id.match(/(\d+)$/)?.[1] ?? 0))) + 1;
    const s = await tx.station.create({ data: { id: `TB-${String(next).padStart(2, "0")}`, unitId: unit.id, name: input.name, capacityG: input.capacityKg * 1000, hasMoisture: input.hasMoisture, apiKeyHash } });
    audit.push({ actor: userActor(user), action: "timbangan.didaftarkan", objectType: "STATION", objectId: s.id, after: { lembaga: unit.name, kapasitasKg: input.capacityKg, sensorAir: input.hasMoisture } });
    return { id: s.id, key };
  });
}

export async function rotateKey(user: SessionUser, id: string) {
  const key = generateApiKey();
  const apiKeyHash = await bcrypt.hash(key, 10);
  return withTx(async (tx, audit) => {
    if (!(await tx.station.findUnique({ where: { id }, select: { id: true } }))) throw Errors.notFound("Timbangan");
    await tx.station.update({ where: { id }, data: { apiKeyHash } });
    audit.push({ actor: userActor(user), action: "timbangan.kunci", objectType: "STATION", objectId: id });
    return { id, key };
  });
}

export async function setStationActive(user: SessionUser, id: string, active: boolean) {
  return withTx(async (tx, audit) => {
    const s = await tx.station.findUnique({ where: { id }, select: { active: true } });
    if (!s) throw Errors.notFound("Timbangan");
    await tx.station.update({ where: { id }, data: { active } });
    audit.push({ actor: userActor(user), action: active ? "timbangan.diaktifkan" : "timbangan.dimatikan", objectType: "STATION", objectId: id, before: { aktif: s.active }, after: { aktif: active } });
    return { id, active };
  });
}

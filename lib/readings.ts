import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Reading, ReadingKind, Station, UsedBy } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { AppError, Errors } from "./errors";
import { auditNow, type AuditBuffer } from "./audit";

/**
 * Kontrak perangkat: berat (weight_g) atau kadar air (moisture_pct).
 * Kontrak berat sama dengan firmware lama, jadi timbangan yang sudah dirakit tetap jalan.
 */
export const readingSchema = z
  .object({
    station_id: z.string().min(1).max(64),
    seq: z.number().int().min(0).max(2_147_483_647),
    weight_g: z.number().int().optional(),
    moisture_pct: z.number().min(0.1).max(100).optional(),
    measured_at: z.string().datetime({ offset: true }).nullable().optional(),
    stable: z.boolean(),
    fw: z.string().max(32).optional(),
  })
  .refine((r) => (r.weight_g === undefined) !== (r.moisture_pct === undefined), { message: "Isi salah satu: weight_g atau moisture_pct" });
export type ReadingInput = z.infer<typeof readingSchema>;
export const readingsBodySchema = z.union([readingSchema, z.array(readingSchema).min(1).max(50)]);

export type IngestResult = { seq: number; status: 200 | 201 | 400; readingId?: string; error?: { code: string; message: string } };

// Hasil cek kunci disimpan sebentar agar bcrypt tidak dijalankan di setiap kiriman.
const keyCache = new Map<string, { id: string; at: number }>();
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export function generateApiKey() {
  return `csk_${randomBytes(24).toString("base64url")}`;
}

export async function authenticateStation(authHeader: string | null, stationId: string): Promise<Station> {
  const key = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!key) throw new AppError(401, "API_KEY_MISSING", "Header Authorization: Bearer <kunci API> wajib diisi");
  const station = await prisma.station.findUnique({ where: { id: stationId } });
  const wrong = () => new AppError(401, "API_KEY_INVALID", "Kunci API atau station_id salah");
  if (!station || !station.active) throw wrong();
  const cacheKey = sha(`${station.apiKeyHash}:${key}`);
  const hit = keyCache.get(cacheKey);
  if (hit && hit.id === station.id && Date.now() - hit.at < 10 * 60_000) return station;
  if (!(await bcrypt.compare(key, station.apiKeyHash))) throw wrong();
  keyCache.set(cacheKey, { id: station.id, at: Date.now() });
  return station;
}

function reject(item: ReadingInput, station: Station): { code: string; message: string } | null {
  if (item.moisture_pct !== undefined) return station.hasMoisture ? null : { code: "NO_MOISTURE_SENSOR", message: "Stasiun ini tidak terdaftar memiliki sensor kadar air" };
  const g = item.weight_g!;
  if (g <= 0) return { code: "WEIGHT_NOT_POSITIVE", message: "Berat harus lebih dari 0 gram" };
  if (g > station.capacityG) return { code: "OVER_CAPACITY", message: `Berat ${g} g melebihi kapasitas timbangan ${station.capacityG} g` };
  return null;
}

/** Menyimpan pembacaan. Kiriman ulang dengan nomor urut yang sama dijawab 200 tanpa menggandakan data. */
export async function ingestReadings(station: Station, items: ReadingInput[], opts: { receivedAt?: Date } = {}): Promise<IngestResult[]> {
  const results: IngestResult[] = [];
  const actor = { type: "STATION" as const, id: station.id };
  for (const item of items) {
    const bad = reject(item, station);
    if (bad) {
      results.push({ seq: item.seq, status: 400, error: bad });
      await auditNow({ actor, action: "pembacaan.ditolak", objectType: "STATION", objectId: station.id, after: { seq: item.seq, weightG: item.weight_g ?? null, moisture: item.moisture_pct ?? null, code: bad.code } });
      continue;
    }
    const kind: ReadingKind = item.moisture_pct !== undefined ? "KADAR_AIR" : "BERAT";
    const value = kind === "BERAT" ? item.weight_g! : Math.round(item.moisture_pct! * 100);
    const inserted = await prisma.reading.createManyAndReturn({
      data: [{ stationId: station.id, seq: item.seq, kind, value, stable: item.stable, measuredAt: item.measured_at ? new Date(item.measured_at) : null, receivedAt: opts.receivedAt ?? new Date() }],
      skipDuplicates: true,
      select: { id: true },
    });
    if (inserted.length === 0) {
      const old = await prisma.reading.findUnique({ where: { stationId_seq: { stationId: station.id, seq: item.seq } }, select: { id: true } });
      results.push({ seq: item.seq, status: 200, readingId: old?.id.toString() });
    } else results.push({ seq: item.seq, status: 201, readingId: inserted[0].id.toString() });
  }
  const fw = items.find((i) => i.fw)?.fw;
  await prisma.station.update({ where: { id: station.id }, data: { lastSeenAt: new Date(), ...(fw ? { firmware: fw } : {}) } });
  return results;
}

/** Angka stabil terbaru yang belum dipakai. */
export async function latestReading(stationId: string, freshSec: number, kind: ReadingKind = "BERAT") {
  return prisma.reading.findFirst({
    where: { stationId, kind, stable: true, usedBy: null, receivedAt: { gte: new Date(Date.now() - freshSec * 1000) } },
    orderBy: [{ receivedAt: "desc" }, { seq: "desc" }],
  });
}

/** Mengunci satu pembacaan untuk satu catatan. Gagal bila sudah dipakai, terlalu lama, atau milik unit lain. */
export async function consumeReading(tx: Tx, audit: AuditBuffer, readingId: bigint, usedBy: UsedBy, opts: { unitId: string; maxAgeSec: number; actorId: string; kind?: ReadingKind }): Promise<Reading> {
  const r = await tx.reading.findUnique({ where: { id: readingId }, include: { station: true } });
  if (!r) throw Errors.notFound("Pembacaan timbangan");
  if (r.station.unitId !== opts.unitId) throw new AppError(403, "READING_OTHER_UNIT", "Pembacaan ini berasal dari timbangan unit lain");
  if (r.kind !== (opts.kind ?? "BERAT")) throw Errors.unprocessable("READING_KIND", "Jenis pembacaan tidak cocok");
  if (!r.stable) throw Errors.unprocessable("READING_UNSTABLE", "Angka belum stabil. Tunggu timbangan berhenti bergerak.");
  if (Date.now() - r.receivedAt.getTime() > opts.maxAgeSec * 1000) throw Errors.readingStale();
  const n = await tx.reading.updateMany({ where: { id: readingId, usedBy: null }, data: { usedBy, usedAt: new Date() } });
  if (n.count === 0) throw Errors.readingUsed();
  audit.push({ actor: { type: "USER", id: opts.actorId }, action: "pembacaan.dipakai", objectType: "READING", objectId: readingId.toString(), after: { usedBy, value: r.value } });
  return r;
}

/** Berat dari timbangan (readingId) atau dari ketikan (weightG). Label sumber mengikuti asalnya. */
export const weightInput = z.union([
  z.object({ readingId: z.string().regex(/^\d+$/) }),
  z.object({ weightG: z.number().int().positive().max(50_000_000) }),
]);
export type WeightInput = z.infer<typeof weightInput>;

export async function resolveWeight(tx: Tx, audit: AuditBuffer, input: WeightInput, usedBy: UsedBy, opts: { unitId: string; maxAgeSec: number; actorId: string }) {
  if ("readingId" in input) {
    const r = await consumeReading(tx, audit, BigInt(input.readingId), usedBy, opts);
    return { weightG: r.value, weightSource: "TIMBANGAN" as const, readingId: r.id };
  }
  return { weightG: input.weightG, weightSource: "DIKETIK" as const, readingId: null };
}

/** Timbangan utama milik unit beserta angka terbarunya, untuk layar meja setoran. */
export async function unitScale(unitId: string, freshSec: number) {
  const stations = await prisma.station.findMany({ where: { unitId, active: true }, orderBy: { lastSeenAt: { sort: "desc", nulls: "last" } } });
  if (!stations.length) return null;
  const s = stations[0];
  const [weight, moisture] = await Promise.all([latestReading(s.id, freshSec), s.hasMoisture ? latestReading(s.id, freshSec, "KADAR_AIR") : null]);
  const view = (r: Reading | null) => (r ? { id: r.id.toString(), value: r.value, ageSec: Math.max(0, Math.round((Date.now() - r.receivedAt.getTime()) / 1000)) } : null);
  return { id: s.id, name: s.name, hasMoisture: s.hasMoisture, online: Boolean(s.lastSeenAt && Date.now() - s.lastSeenAt.getTime() < 90_000), weight: view(weight), moisture: view(moisture) };
}


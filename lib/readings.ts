import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Reading, Station, UsedBy } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { AppError, Errors } from "./errors";
import { withTx, auditNow, type AuditBuffer } from "./audit";
import { checkV5 } from "./rules/v5";

/** Kontrak firmware: satu objek pembacaan. */
export const readingSchema = z.object({
  station_id: z.string().min(1).max(64),
  seq: z.number().int().min(0).max(2_147_483_647),
  weight_g: z.number().int(),
  measured_at: z.string().datetime({ offset: true }).nullable().optional(),
  stable: z.boolean(),
  fw: z.string().max(32).optional(),
});
export type ReadingInput = z.infer<typeof readingSchema>;

export const readingsBodySchema = z.union([readingSchema, z.array(readingSchema).min(1).max(50)]);

export type IngestResult = {
  seq: number;
  status: 200 | 201 | 400;
  readingId?: string;
  error?: { code: string; message: string };
};

// Cache verifikasi kunci API agar bcrypt tidak dijalankan di setiap kiriman.
const keyCache = new Map<string, string>();
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export function generateApiKey(stationId: string) {
  const secret = createHash("sha256").update(`${stationId}:${crypto.randomUUID()}:${Date.now()}`).digest("base64url").slice(0, 32);
  return `nrc_${secret}`;
}

/** Memeriksa header Authorization: Bearer <kunci API stasiun>. */
export async function authenticateStation(authHeader: string | null, stationId: string): Promise<Station> {
  const key = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!key) throw new AppError(401, "API_KEY_MISSING", "Header Authorization: Bearer <kunci API> wajib diisi");
  const station = await prisma.station.findUnique({ where: { id: stationId } });
  if (!station) throw new AppError(401, "API_KEY_INVALID", "Kunci API atau station_id salah");
  const cacheKey = sha(key);
  if (keyCache.get(cacheKey) === station.id) return station;
  const ok = await bcrypt.compare(key, station.apiKeyHash);
  if (!ok) throw new AppError(401, "API_KEY_INVALID", "Kunci API atau station_id salah");
  keyCache.set(cacheKey, station.id);
  return station;
}

/** Uji yang sedang berjalan untuk stasiun ini; pembacaannya otomatis ditandai testRunId. */
async function runningTestFor(stationId: string): Promise<string | null> {
  const run = await prisma.testRun.findFirst({
    where: {
      state: "RUNNING",
      stationId,
      kind: { in: ["SCALE_ACCURACY", "SCALE_STABILITY", "OFFLINE_QUEUE", "INTEGRATION"] },
    },
    orderBy: { startedAt: "desc" },
    select: { id: true },
  });
  return run?.id ?? null;
}

/**
 * Menyimpan pembacaan dari stasiun. Idempoten per (station_id, seq):
 * kiriman ulang dengan nomor urut yang sama dijawab 200 tanpa menggandakan data.
 */
export async function ingestReadings(
  station: Station,
  items: ReadingInput[],
  opts: { receivedAt?: Date; testRunId?: string | null } = {},
): Promise<IngestResult[]> {
  const results: IngestResult[] = [];
  const testRunId = opts.testRunId !== undefined ? opts.testRunId : await runningTestFor(station.id);
  const actor = { type: "STATION" as const, id: station.id };

  for (const item of items) {
    const v5 = checkV5(item.weight_g, station.capacityG);
    if (v5) {
      results.push({ seq: item.seq, status: 400, error: v5 });
      await auditNow({
        actor,
        action: "reading.rejected",
        objectType: "STATION",
        objectId: station.id,
        after: { rule: "V5", seq: item.seq, weightG: item.weight_g, capacityG: station.capacityG, code: v5.code },
      });
      continue;
    }
    const measuredAt = item.measured_at ? new Date(item.measured_at) : null;
    const res = await withTx(async (tx, audit) => {
      const inserted = await tx.$queryRaw<{ id: bigint }[]>`
        INSERT INTO "Reading" ("stationId", "seq", "weightG", "measuredAt", "receivedAt", "stable", "testRunId")
        VALUES (${station.id}, ${item.seq}, ${item.weight_g}, ${measuredAt}, ${opts.receivedAt ?? new Date()}, ${item.stable}, ${testRunId})
        ON CONFLICT ("stationId", "seq") DO NOTHING
        RETURNING id`;
      if (inserted.length === 0) {
        const existing = await tx.reading.findUnique({
          where: { stationId_seq: { stationId: station.id, seq: item.seq } },
          select: { id: true, weightG: true },
        });
        audit.push({
          actor,
          action: "reading.duplicate",
          objectType: "READING",
          objectId: existing?.id.toString() ?? "-",
          after: { seq: item.seq, weightG: item.weight_g, storedWeightG: existing?.weightG ?? null },
        });
        return { seq: item.seq, status: 200 as const, readingId: existing?.id.toString() };
      }
      const id = inserted[0].id;
      audit.push({
        actor,
        action: "reading.create",
        objectType: "READING",
        objectId: id.toString(),
        after: { seq: item.seq, weightG: item.weight_g, measuredAt, stable: item.stable, fw: item.fw ?? null },
      });
      return { seq: item.seq, status: 201 as const, readingId: id.toString() };
    });
    results.push(res);
  }

  const fw = items.find((i) => i.fw)?.fw;
  await prisma.station.update({
    where: { id: station.id },
    data: { lastSeenAt: new Date(), ...(fw ? { firmware: fw } : {}) },
  });
  return results;
}

/** Pembacaan stabil terbaru yang belum dipakai, maksimal `freshSec` detik sejak diterima server. */
export async function latestReading(stationId: string, freshSec: number) {
  const since = new Date(Date.now() - freshSec * 1000);
  return prisma.reading.findFirst({
    where: { stationId, stable: true, usedBy: null, receivedAt: { gte: since } },
    orderBy: [{ receivedAt: "desc" }, { seq: "desc" }],
  });
}

/**
 * Mengunci pembacaan ke satu transaksi (V6). Hanya berhasil bila `usedBy` masih kosong;
 * nol baris berarti pembacaan sudah dipakai dan transaksi dibatalkan.
 */
export async function consumeReading(
  tx: Tx,
  audit: AuditBuffer,
  readingId: bigint,
  usedBy: UsedBy,
  opts: { unitId?: string | null; maxAgeSec?: number; actorId: string; actorType?: "USER" | "SYSTEM" },
): Promise<Reading & { station: Station }> {
  const reading = await tx.reading.findUnique({ where: { id: readingId }, include: { station: true } });
  if (!reading) throw Errors.notFound("Pembacaan timbangan");
  if (opts.unitId && reading.station.unitId !== opts.unitId) {
    throw new AppError(403, "READING_OTHER_UNIT", "Pembacaan ini berasal dari stasiun unit lain");
  }
  if (!reading.stable) {
    throw new AppError(422, "READING_UNSTABLE", "Pembacaan belum stabil. Tunggu angka di timbangan berhenti berubah.");
  }
  if (opts.maxAgeSec && Date.now() - reading.receivedAt.getTime() > opts.maxAgeSec * 1000) {
    throw Errors.readingStale();
  }
  const updated = await tx.$queryRaw<{ id: bigint }[]>`
    UPDATE "Reading" SET "usedBy" = ${usedBy}::"UsedBy", "usedAt" = now()
    WHERE id = ${readingId} AND "usedBy" IS NULL
    RETURNING id`;
  if (updated.length === 0) throw Errors.readingUsed();
  audit.push({
    actor: { type: opts.actorType ?? "USER", id: opts.actorId },
    action: "reading.use",
    objectType: "READING",
    objectId: readingId.toString(),
    before: { usedBy: null },
    after: { usedBy },
  });
  return { ...reading, usedBy, usedAt: new Date() };
}

/** Waktu efektif pembacaan: jam stasiun bila tersinkron, selain itu waktu terima server (dengan penanda). */
export function effectiveTime(r: Pick<Reading, "measuredAt" | "receivedAt">) {
  return { at: r.measuredAt ?? r.receivedAt, clockSynced: r.measuredAt !== null };
}

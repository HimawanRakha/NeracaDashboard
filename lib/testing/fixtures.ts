import sharp from "sharp";
import type { Grade, TestRun } from "@prisma/client";
import { prisma } from "../db";
import { withTx, type Actor } from "../audit";
import { ingestReadings } from "../readings";
import { createBatch } from "../batches";
import { sendHandoff, receiveHandoff } from "../handoffs";
import { createLot } from "../lots";
import { savePhoto } from "../photos";
import { AppError } from "../errors";

/** Unit dan stasiun bertanda uji (isTest, isSimulator) — dibuat oleh seed. */
export const TEST_UNIT_CODES = ["BS-UJI-01", "BS-UJI-02", "BS-UJI-03", "PG-UJI-01", "PG-UJI-02", "RC-UJI-01", "RC-UJI-02"] as const;
export type TestUnitCode = (typeof TEST_UNIT_CODES)[number];

export type ScenarioCtx = { run: TestRun; userId: string; actor: Actor };

export async function testUnits() {
  const units = await prisma.unit.findMany({
    where: { code: { in: [...TEST_UNIT_CODES] }, isTest: true },
    include: { stations: { where: { isSimulator: true } } },
  });
  const map = new Map(units.map((u) => [u.code, u]));
  for (const code of TEST_UNIT_CODES) {
    const u = map.get(code);
    if (!u || u.stations.length === 0) {
      throw new AppError(422, "TEST_FIXTURE_MISSING", `Unit uji ${code} atau stasiun simulatornya belum ada. Jalankan seed: npm run db:seed`);
    }
  }
  return {
    get(code: TestUnitCode) {
      const u = map.get(code)!;
      return { unit: u, station: u.stations[0] };
    },
  };
}

/** Pembacaan simulator langsung lewat layanan yang sama dengan API perangkat. */
export async function simReading(
  ctx: ScenarioCtx,
  stationId: string,
  weightG: number,
  opts: { measuredAt?: Date | null } = {},
): Promise<bigint> {
  const station = await prisma.station.findUniqueOrThrow({ where: { id: stationId } });
  const last = await prisma.reading.findFirst({ where: { stationId }, orderBy: { seq: "desc" }, select: { seq: true } });
  const seq = (last?.seq ?? 0) + 1;
  const [res] = await ingestReadings(
    station,
    [{ station_id: stationId, seq, weight_g: weightG, measured_at: (opts.measuredAt === undefined ? new Date() : opts.measuredAt)?.toISOString() ?? null, stable: true, fw: "sim-scenario" }],
    { testRunId: ctx.run.id },
  );
  if (res.status !== 201 || !res.readingId) {
    throw new AppError(500, "SIM_READING_FAILED", `Pembacaan simulator gagal disimpan (${res.status} ${res.error?.code ?? ""})`);
  }
  return BigInt(res.readingId);
}

/** Generator angka acak berbiji agar foto sintetis dapat diulang. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

/** Foto sintetis bermotif serpihan (mirip lembaran daur ulang) untuk skenario uji. */
export async function syntheticImage(seed: number, size = 320): Promise<Buffer> {
  const rand = rng(seed);
  const palette = [
    [229, 72, 59],
    [244, 194, 31],
    [47, 107, 216],
    [24, 24, 24],
    [63, 143, 90],
    [242, 141, 160],
    [107, 75, 184],
  ];
  const bg = palette[Math.floor(rand() * palette.length)];
  const px = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    px[i * 3] = Math.min(255, bg[0] + 40);
    px[i * 3 + 1] = Math.min(255, bg[1] + 40);
    px[i * 3 + 2] = Math.min(255, bg[2] + 40);
  }
  const flakes = 60 + Math.floor(rand() * 60);
  for (let f = 0; f < flakes; f++) {
    const c = palette[Math.floor(rand() * palette.length)];
    const cx = Math.floor(rand() * size);
    const cy = Math.floor(rand() * size);
    const rx = 4 + Math.floor(rand() * 22);
    const ry = 3 + Math.floor(rand() * 14);
    for (let y = -ry; y <= ry; y++) {
      for (let x = -rx; x <= rx; x++) {
        if ((x * x) / (rx * rx) + (y * y) / (ry * ry) > 1) continue;
        const px_ = cx + x;
        const py_ = cy + y;
        if (px_ < 0 || py_ < 0 || px_ >= size || py_ >= size) continue;
        const o = (py_ * size + px_) * 3;
        px[o] = c[0];
        px[o + 1] = c[1];
        px[o + 2] = c[2];
      }
    }
  }
  return sharp(px, { raw: { width: size, height: size, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
}

export async function makeBatch(
  ctx: ScenarioCtx,
  t: Awaited<ReturnType<typeof testUnits>>,
  unitCode: TestUnitCode,
  categoryCode: string,
  weightG: number,
  opts: { grade?: Grade; image?: Buffer; flowStartedAt?: Date } = {},
) {
  const { unit, station } = t.get(unitCode);
  const readingId = await simReading(ctx, station.id, weightG);
  let photoId: string | null = null;
  if (opts.image) {
    const p = await savePhoto(opts.image, { uploadedById: ctx.userId, actor: ctx.actor, testRunId: ctx.run.id });
    photoId = p.photoId;
  }
  return withTx((tx, audit) =>
    createBatch(tx, audit, {
      actor: ctx.actor,
      userId: ctx.userId,
      unitId: unit.id,
      readingId,
      photoId,
      categoryCode,
      grade: opts.grade ?? "B",
      flowStartedAt: opts.flowStartedAt ?? new Date(Date.now() - 30_000),
      testRunId: ctx.run.id,
      skipFreshness: true,
    }),
  );
}

export async function sendObj(
  ctx: ScenarioCtx,
  t: Awaited<ReturnType<typeof testUnits>>,
  qr: string,
  fromCode: TestUnitCode,
  toCode: TestUnitCode,
  weightG: number,
  opts: { measuredAt?: Date | null } = {},
) {
  const from = t.get(fromCode);
  const to = t.get(toCode);
  const readingId = await simReading(ctx, from.station.id, weightG, opts);
  return withTx((tx, audit) =>
    sendHandoff(tx, audit, { actor: ctx.actor, userId: ctx.userId, fromUnitId: from.unit.id, toUnitId: to.unit.id, qr, readingId, testRunId: ctx.run.id, skipFreshness: true }),
  );
}

export async function receiveObj(
  ctx: ScenarioCtx,
  t: Awaited<ReturnType<typeof testUnits>>,
  handoffId: string,
  atCode: TestUnitCode,
  weightG: number,
  opts: { measuredAt?: Date | null } = {},
) {
  const at = t.get(atCode);
  const readingId = await simReading(ctx, at.station.id, weightG, opts);
  return withTx((tx, audit) =>
    receiveHandoff(tx, audit, { actor: ctx.actor, userId: ctx.userId, unitId: at.unit.id, handoffId, readingId, skipFreshness: true }),
  );
}

export async function makeLot(
  ctx: ScenarioCtx,
  t: Awaited<ReturnType<typeof testUnits>>,
  unitCode: TestUnitCode,
  qrs: string[],
  weightG: number,
) {
  const { unit, station } = t.get(unitCode);
  const readingId = await simReading(ctx, station.id, weightG);
  return withTx((tx, audit) =>
    createLot(tx, audit, { actor: ctx.actor, userId: ctx.userId, unitId: unit.id, qrCodes: qrs, readingId, testRunId: ctx.run.id, skipFreshness: true }),
  );
}

import { prisma, Prisma, type Tx } from "./db";

/**
 * Aliran massa per unit dan kategori.
 *  - Masuk  = berat awal batch yang terbit di unit + berat terima serah terima ke unit.
 *  - Keluar = berat kirim serah terima dari unit.
 * Penggabungan lot terjadi di dalam unit sehingga tidak dihitung sebagai masuk/keluar.
 */
function flowsCte(unitFilter: Prisma.Sql, includeTest: boolean) {
  const testFilterB = includeTest ? Prisma.empty : Prisma.sql`AND b."testRunId" IS NULL`;
  const testFilterH = includeTest ? Prisma.empty : Prisma.sql`AND h."testRunId" IS NULL`;
  return Prisma.sql`
    WITH flows AS (
      SELECT b."originUnitId" AS "unitId", b."categoryCode" AS cat, b."createdAt" AS at, b."initialWeightG" AS g, 'IN' AS dir
        FROM "Batch" b WHERE TRUE ${testFilterB}
      UNION ALL
      SELECT h."toUnitId", COALESCE(b."categoryCode", l."categoryCode"), h."receivedAt", r."weightG", 'IN'
        FROM "Handoff" h
        JOIN "Reading" r ON r.id = h."receiveReadingId"
        LEFT JOIN "Batch" b ON b.id = h."batchId"
        LEFT JOIN "Lot" l ON l.id = h."lotId"
        WHERE h."receivedAt" IS NOT NULL ${testFilterH}
      UNION ALL
      SELECT h."fromUnitId", COALESCE(b."categoryCode", l."categoryCode"), h."sentAt", r."weightG", 'OUT'
        FROM "Handoff" h
        JOIN "Reading" r ON r.id = h."sendReadingId"
        LEFT JOIN "Batch" b ON b.id = h."batchId"
        LEFT JOIN "Lot" l ON l.id = h."lotId"
        WHERE TRUE ${testFilterH}
    ),
    scoped AS (SELECT * FROM flows WHERE ${unitFilter})`;
}

export type PeriodFlows = { inBefore: number; outBefore: number; inPeriod: number; outPeriod: number };

/** Masuk/keluar satu unit-kategori sebelum dan di dalam rentang [start, end). Dipakai V2. */
export async function unitCategoryFlows(
  tx: Tx,
  unitId: string,
  categoryCode: string,
  start: Date,
  end: Date,
): Promise<PeriodFlows> {
  const rows = await tx.$queryRaw<
    { inBefore: bigint; outBefore: bigint; inPeriod: bigint; outPeriod: bigint }[]
  >`${flowsCte(Prisma.sql`"unitId" = ${unitId} AND cat = ${categoryCode}`, true)}
    SELECT
      COALESCE(SUM(g) FILTER (WHERE dir = 'IN'  AND at <  ${start}), 0)::bigint AS "inBefore",
      COALESCE(SUM(g) FILTER (WHERE dir = 'OUT' AND at <  ${start}), 0)::bigint AS "outBefore",
      COALESCE(SUM(g) FILTER (WHERE dir = 'IN'  AND at >= ${start} AND at < ${end}), 0)::bigint AS "inPeriod",
      COALESCE(SUM(g) FILTER (WHERE dir = 'OUT' AND at >= ${start} AND at < ${end}), 0)::bigint AS "outPeriod"
    FROM scoped`;
  const r = rows[0];
  return {
    inBefore: Number(r.inBefore),
    outBefore: Number(r.outBefore),
    inPeriod: Number(r.inPeriod),
    outPeriod: Number(r.outPeriod),
  };
}

export type BalanceRow = { unitId: string; categoryCode: string; month: string; inG: number; outG: number };

/** Rekap masuk/keluar per unit, kategori, dan bulan (WIB). */
export async function balanceRows(opts: {
  unitId?: string | null;
  from?: Date;
  to?: Date;
  includeTest?: boolean;
}): Promise<BalanceRow[]> {
  const unitFilter = opts.unitId ? Prisma.sql`"unitId" = ${opts.unitId}` : Prisma.sql`TRUE`;
  const from = opts.from ?? new Date("2000-01-01T00:00:00Z");
  const to = opts.to ?? new Date("2999-01-01T00:00:00Z");
  const rows = await prisma.$queryRaw<
    { unitId: string; categoryCode: string; month: string; inG: bigint; outG: bigint }[]
  >`${flowsCte(unitFilter, opts.includeTest ?? false)}
    SELECT s."unitId", s.cat AS "categoryCode",
      to_char(s.at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS month,
      COALESCE(SUM(s.g) FILTER (WHERE s.dir = 'IN'), 0)::bigint AS "inG",
      COALESCE(SUM(s.g) FILTER (WHERE s.dir = 'OUT'), 0)::bigint AS "outG"
    FROM scoped s
    JOIN "Unit" u ON u.id = s."unitId"
    WHERE s.at >= ${from} AND s.at < ${to} ${opts.includeTest ? Prisma.empty : Prisma.sql`AND u."isTest" = false`}
    GROUP BY 1, 2, 3
    ORDER BY 3, 1, 2`;
  return rows.map((r) => ({ ...r, inG: Number(r.inG), outG: Number(r.outG) }));
}

/** Stok berjalan per unit dan kategori hingga saat ini. */
export async function stockRows(opts: { unitId?: string | null; includeTest?: boolean }) {
  const rows = await balanceRows({ unitId: opts.unitId, includeTest: opts.includeTest });
  const map = new Map<string, { unitId: string; categoryCode: string; stockG: number }>();
  for (const r of rows) {
    const k = `${r.unitId}|${r.categoryCode}`;
    const cur = map.get(k) ?? { unitId: r.unitId, categoryCode: r.categoryCode, stockG: 0 };
    cur.stockG += r.inG - r.outG;
    map.set(k, cur);
  }
  return [...map.values()];
}

import { prisma } from "./db";
import { memo } from "./memo";
import { monthKey, monthRange } from "./period";

export type LiveNumbers = { monthG: number; suppliers: number; shipments: number; scaleShare: number; month: string; hasSample: boolean };

/** Angka beranda, selalu dihitung dari catatan. */
export const liveNumbers = memo(20_000, async (): Promise<LiveNumbers> => {
  const month = monthKey(new Date());
  const { start } = monthRange(month);
  const active = new Date(Date.now() - 30 * 86_400_000);
  const [m, suppliers, shipments, s, sample] = await Promise.all([
    prisma.deposit.aggregate({ _sum: { totalG: true }, where: { at: { gte: start }, voidedAt: null, source: { not: "BELI_LUAR" } } }),
    prisma.unit.count({ where: { type: { in: ["BANK_SAMPAH", "TPS3R"] }, status: "AKTIF", deposits: { some: { at: { gte: active } } } } }),
    prisma.shipment.count({ where: { status: { in: ["DIKIRIM", "DITERIMA"] } } }),
    prisma.$queryRaw<{ scale: bigint | null; total: bigint | null }[]>`
      SELECT SUM(CASE WHEN l."weightSource" = 'TIMBANGAN' THEN l."weightG" ELSE 0 END)::bigint AS scale, SUM(l."weightG")::bigint AS total
      FROM "DepositLine" l JOIN "Deposit" d ON d.id = l."depositId" WHERE d.at >= ${start} AND d."voidedAt" IS NULL AND d.source <> 'BELI_LUAR'`,
    hasSampleData(),
  ]);
  const total = Number(s[0]?.total ?? 0);
  return { monthG: m._sum.totalG ?? 0, suppliers, shipments, scaleShare: total ? Number(s[0].scale ?? 0) / total : 0, month, hasSample: sample };
});

export const hasSampleData = memo(60_000, async () => (await prisma.unit.count({ where: { isSample: true } })) > 0);

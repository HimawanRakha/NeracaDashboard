import { prisma } from "./db";

/** Nilai keandalan pemasok 0–100, dari empat hal yang tercatat otomatis. Rumusnya terbuka dan sama untuk semua. */
export type ReliabilityStats = { shipments: number; matched: number; complaints: number; scaleG: number; totalG: number; decided: number; approved: number };
export type ReliabilityPart = { key: "berat" | "mutu" | "timbangan" | "respons"; label: string; points: number; max: number; text: string };
export type Reliability = { score: number; parts: ReliabilityPart[]; shipments: number; scaleShare: number };

export const EMPTY_STATS: ReliabilityStats = { shipments: 0, matched: 0, complaints: 0, scaleG: 0, totalG: 0, decided: 0, approved: 0 };

/** Pemasok baru mulai dari nilai tengah, lalu bergerak mengikuti catatannya sendiri. */
const smooth = (good: number, n: number, prior: number, weight: number) => (good + prior * weight) / (n + weight);
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function reliabilityScore(s: ReliabilityStats): Reliability {
  const match = smooth(s.matched, s.shipments, 0.8, 3);
  const clean = 1 - Math.min(1, smooth(s.complaints, s.shipments, 0.08, 3) * 4);
  const scale = s.totalG > 0 ? s.scaleG / s.totalG : 0;
  const answer = smooth(s.approved, s.decided, 0.8, 3);
  const parts: ReliabilityPart[] = [
    { key: "berat", label: "Berat kirim cocok", max: 40, points: Math.round(40 * match), text: s.shipments ? `${s.matched} dari ${s.shipments} resi dalam batas selisih` : "Belum ada resi selesai" },
    { key: "mutu", label: "Tanpa keluhan mutu", max: 25, points: Math.round(25 * clean), text: s.shipments ? `${s.complaints} keluhan dari ${s.shipments} resi` : "Belum ada resi selesai" },
    { key: "timbangan", label: "Berat dari timbangan", max: 25, points: Math.round(25 * scale), text: s.totalG ? `${pct(scale)} setoran lewat timbangan terhubung` : "Belum ada setoran" },
    { key: "respons", label: "Pesanan disetujui", max: 10, points: Math.round(10 * answer), text: s.decided ? `${s.approved} dari ${s.decided} pesanan disetujui` : "Belum ada pesanan" },
  ];
  return { score: parts.reduce((a, p) => a + p.points, 0), parts, shipments: s.shipments, scaleShare: scale };
}

/** Statistik 180 hari terakhir untuk semua atau sebagian pemasok. */
export async function reliabilityMap(unitIds?: string[]): Promise<Map<string, Reliability>> {
  const since = new Date(Date.now() - 180 * 86_400_000);
  const ids = unitIds ?? (await prisma.unit.findMany({ where: { type: { in: ["BANK_SAMPAH", "TPS3R", "PENGEPUL"] } }, select: { id: true } })).map((u) => u.id);
  if (!ids.length) return new Map();
  const [ship, scale, orders] = await Promise.all([
    prisma.$queryRaw<{ id: string; n: number; matched: number; complaints: number }[]>`
      SELECT o."sellerId" AS id, COUNT(*)::int AS n, SUM(CASE WHEN bad THEN 0 ELSE 1 END)::int AS matched, SUM(CASE WHEN sad THEN 1 ELSE 0 END)::int AS complaints
      FROM (SELECT s."orderId", bool_or(i.flagged) AS bad, bool_or(i.complaint IS NOT NULL) AS sad FROM "Shipment" s JOIN "ShipmentItem" i ON i."shipmentId" = s.id
            WHERE s.status = 'DITERIMA' AND s."receivedAt" >= ${since} GROUP BY s."orderId") x JOIN "Order" o ON o.id = x."orderId"
      WHERE o."sellerId" = ANY(${ids}) GROUP BY o."sellerId"`,
    prisma.$queryRaw<{ id: string; scale: bigint; total: bigint }[]>`
      SELECT "unitId" AS id, SUM(CASE WHEN "weightSource" = 'TIMBANGAN' THEN "deltaG" ELSE 0 END)::bigint AS scale, SUM("deltaG")::bigint AS total
      FROM "StockMove" WHERE kind IN ('SETORAN', 'TERIMA') AND at >= ${since} AND "unitId" = ANY(${ids}) GROUP BY "unitId"`,
    prisma.$queryRaw<{ id: string; decided: number; approved: number }[]>`
      SELECT "sellerId" AS id, COUNT(*)::int AS decided, SUM(CASE WHEN status <> 'DITOLAK' THEN 1 ELSE 0 END)::int AS approved
      FROM "Order" WHERE "decidedAt" >= ${since} AND "sellerId" = ANY(${ids}) GROUP BY "sellerId"`,
  ]);
  const out = new Map<string, Reliability>();
  for (const id of ids) {
    const a = ship.find((x) => x.id === id), b = scale.find((x) => x.id === id), c = orders.find((x) => x.id === id);
    out.set(id, reliabilityScore({ shipments: a?.n ?? 0, matched: a?.matched ?? 0, complaints: a?.complaints ?? 0, scaleG: Number(b?.scale ?? 0), totalG: Number(b?.total ?? 0), decided: c?.decided ?? 0, approved: c?.approved ?? 0 }));
  }
  return out;
}

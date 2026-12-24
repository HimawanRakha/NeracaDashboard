import { prisma, Prisma } from "./db";
import { MATERIALS, material } from "./materials";
import { dayKey, dayStart } from "./period";
import { reliabilityMap } from "./reliability";

const DAY = 86_400_000;
const WIB = Prisma.sql`AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta'`;

export type Todo = { key: string; icon: "pesanan" | "kirim" | "mutu" | "harga" | "opname" | "impor"; title: string; text: string; href: string; count?: number };

/** Isi halaman ringkasan pemasok: angka hari ini, 7 hari terakhir, stok, dan hal yang perlu dikerjakan. */
export async function sellerHome(unitId: string, base = "/kelola") {
  const now = new Date();
  const today = dayStart(now);
  const weekAgo = new Date(today.getTime() - 6 * DAY);
  const [agg, byDay, waiting, ready, stocks, opnames, rel] = await Promise.all([
    prisma.deposit.aggregate({ where: { unitId, voidedAt: null, at: { gte: today } }, _sum: { totalG: true, totalRp: true }, _count: true }),
    prisma.$queryRaw<{ day: string; g: bigint }[]>`SELECT to_char(at ${WIB}, 'YYYY-MM-DD') AS day, SUM("totalG")::bigint AS g FROM "Deposit" WHERE "unitId" = ${unitId} AND "voidedAt" IS NULL AND at >= ${weekAgo} GROUP BY 1`,
    prisma.order.count({ where: { sellerId: unitId, status: "MENUNGGU" } }),
    prisma.shipment.count({ where: { status: "SIAP", order: { sellerId: unitId, status: "DISETUJUI" } } }),
    prisma.stock.findMany({ where: { unitId } }),
    prisma.opname.groupBy({ by: ["materialCode"], where: { unitId }, _max: { at: true } }),
    reliabilityMap([unitId]),
  ]);
  const by = new Map(stocks.map((s) => [s.materialCode, s]));
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekAgo.getTime() + i * DAY + DAY / 2); return { key: dayKey(d), date: d, grams: Number(byDay.find((r) => r.day === dayKey(d))?.g ?? 0) }; });

  const big = stocks.filter((s) => s.stockG >= 50_000);
  const oldCheck = big.filter((s) => !s.qualityAt || now.getTime() - s.qualityAt.getTime() > 21 * DAY).sort((a, b) => b.stockG - a.stockG);
  const hidden = big.filter((s) => !s.listed || !s.sellPriceRp).sort((a, b) => b.stockG - a.stockG);
  const lastOp = new Map(opnames.map((o) => [o.materialCode, o._max.at]));
  const oldOp = big.filter((s) => { const at = lastOp.get(s.materialCode); return !at || now.getTime() - at.getTime() > 45 * DAY; }).sort((a, b) => b.stockG - a.stockG);
  const names = (list: typeof stocks) => { const n = list.slice(0, 2).map((s) => material(s.materialCode).short).join(", "); return list.length > 2 ? `${n}, dan ${list.length - 2} lainnya` : n; };
  const slug = (s: (typeof stocks)[number]) => material(s.materialCode).slug;
  const todo: Todo[] = [];
  if (!stocks.length && base === "/kelola") todo.push({ key: "impor", icon: "impor", title: "Masukkan catatan lama", text: "Dari Excel atau aplikasi lain", href: "/kelola/setoran/impor" });
  if (waiting) todo.push({ key: "pesanan", icon: "pesanan", title: "Pesanan baru", text: "Setujui atau tolak", href: `${base}/pesanan`, count: waiting });
  if (ready) todo.push({ key: "kirim", icon: "kirim", title: "Siap dikirim", text: "Timbang dan pindai resinya", href: `${base}/kirim`, count: ready });
  if (oldCheck.length) todo.push({ key: "mutu", icon: "mutu", title: "Foto sampel baru", text: names(oldCheck), href: `${base}/stok/${slug(oldCheck[0])}/mutu` });
  if (hidden.length) todo.push({ key: "harga", icon: "harga", title: "Belum tampil di pasar", text: names(hidden), href: `${base}/stok/${slug(hidden[0])}` });
  if (oldOp.length) todo.push({ key: "opname", icon: "opname", title: "Timbang ulang stok", text: names(oldOp), href: `${base}/stok/${slug(oldOp[0])}` });

  return {
    today: { grams: agg._sum.totalG ?? 0, rp: agg._sum.totalRp ?? 0, count: agg._count },
    week, todo,
    stockG: stocks.reduce((a, s) => a + s.stockG, 0),
    stock: MATERIALS.map((m) => { const s = by.get(m.code); return { code: m.code, slug: m.slug, short: m.short, grams: s?.stockG ?? 0, reservedG: s?.reservedG ?? 0, listed: Boolean(s?.listed && s.sellPriceRp) }; }),
    reliability: rel.get(unitId)!,
  };
}
export type SellerHome = Awaited<ReturnType<typeof sellerHome>>;

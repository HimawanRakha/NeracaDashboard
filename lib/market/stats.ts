/**
 * Ringkasan pasar untuk dasbor Admin. Semua angka dari data pilot (unit uji tidak dihitung):
 * pesanan selesai, timbang ulang di kasir, stok di toko, harga, dan hasil kamera.
 */
import { prisma } from "../db";
import { SELLABLE } from "./orders";
import { cameraAgrees, GRADES, lineTotal, MATERIALS, type CvTop } from "./catalog";
import { tolerances } from "./queries";

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const OFFSET = 7 * 3_600_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Awal minggu (Senin 00:00 WIB) dalam milidetik UTC. */
function weekStart(t: number) {
  const local = new Date(t + OFFSET);
  const day = (local.getUTCDay() + 6) % 7;
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - day) - OFFSET;
}
function dayLabel(t: number, year = false) {
  const d = new Date(t + OFFSET);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ` ${d.getUTCFullYear()}` : ""}`;
}
function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const CODES = MATERIALS.map((m) => m.code);
const zeroByCat = () => Object.fromEntries(CODES.map((c) => [c, 0])) as Record<string, number>;

export type WeekPoint = { label: string; range: string; byCat: Record<string, number>; byCatRp: Record<string, number>; totalG: number; valueRp: number; orders: number };
export type PriceSeries = { code: string; points: { label: string; avg: number | null }[]; first: number | null; last: number | null; changePct: number | null };
export type DeltaBin = { label: string; from: number; ok: number; off: number };
export type StoreRow = { code: string; name: string; type: string; stockG: number; stockCount: number; soldG: number; soldRp: number; orders: number; okPct: number | null; confirmH: number | null };
export type BuyerRow = { name: string; type: string; totalG: number; totalRp: number; orders: number; byCat: Record<string, number> };

export async function marketStats(weeks: number) {
  const now = Date.now();
  const start = weekStart(now) - (weeks - 1) * WEEK;
  const prevStart = start - weeks * WEEK;
  const tol = await tolerances();

  const [items, orders, listed, stock, sellers, buyers] = await Promise.all([
    prisma.orderItem.findMany({
      where: { finalWeightG: { not: null }, order: { status: "SELESAI", completedAt: { gte: new Date(prevStart) }, sellerUnit: { isTest: false } } },
      select: {
        finalWeightG: true,
        listedWeightG: true,
        priceRpPerKg: true,
        batch: { select: { categoryCode: true } },
        order: { select: { id: true, completedAt: true, sellerUnitId: true, buyerUnitId: true } },
      },
    }),
    prisma.order.findMany({
      where: { createdAt: { gte: new Date(start) }, sellerUnit: { isTest: false } },
      select: { id: true, status: true, createdAt: true, acceptedAt: true, sellerUnitId: true },
    }),
    prisma.batch.findMany({
      where: { saleState: { not: null }, listedAt: { gte: new Date(start) }, testRunId: null, originUnit: { isTest: false } },
      select: { categoryCode: true, grade: true, initialWeightG: true, priceRpPerKg: true, listedAt: true, photo: { select: { cvTop: true, modelVersion: true } } },
    }),
    prisma.batch.findMany({ where: SELLABLE, select: { categoryCode: true, initialWeightG: true, priceRpPerKg: true, currentUnitId: true } }),
    prisma.unit.findMany({ where: { isTest: false, type: { in: ["BANK_SAMPAH", "TPS3R"] } }, select: { id: true, code: true, name: true, type: true } }),
    prisma.unit.findMany({ where: { isTest: false, type: { in: ["PENGEPUL", "RECYCLER"] } }, select: { id: true, name: true, type: true } }),
  ]);

  // ── Minggu ───────────────────────────────────────────────────────────
  const weekStarts = Array.from({ length: weeks }, (_, i) => start + i * WEEK);
  const weekly: WeekPoint[] = weekStarts.map((t) => ({ label: dayLabel(t), range: `${dayLabel(t, true)} – ${dayLabel(t + 6 * DAY, true)}`, byCat: zeroByCat(), byCatRp: zeroByCat(), totalG: 0, valueRp: 0, orders: 0 }));
  const weekIdx = (t: number) => Math.floor((t - start) / WEEK);
  const ordersByWeek = weekly.map(() => new Set<string>());

  const inRange = items.filter((i) => i.order.completedAt!.getTime() >= start);
  const prev = items.filter((i) => i.order.completedAt!.getTime() < start);
  for (const i of inRange) {
    const w = weekly[weekIdx(i.order.completedAt!.getTime())];
    if (!w) continue;
    const g = i.finalWeightG!;
    const rp = lineTotal(g, i.priceRpPerKg);
    w.byCat[i.batch.categoryCode] += g;
    w.byCatRp[i.batch.categoryCode] += rp;
    w.totalG += g;
    w.valueRp += rp;
    ordersByWeek[weekIdx(i.order.completedAt!.getTime())].add(i.order.id);
  }
  weekly.forEach((w, k) => (w.orders = ordersByWeek[k].size));

  const sum = (xs: typeof items) => ({
    g: xs.reduce((a, i) => a + i.finalWeightG!, 0),
    rp: xs.reduce((a, i) => a + lineTotal(i.finalWeightG!, i.priceRpPerKg), 0),
    orders: new Set(xs.map((i) => i.order.id)).size,
  });
  const cur = sum(inRange);
  const before = sum(prev);
  // Perbandingan hanya bermakna bila periode sebelumnya punya cukup transaksi.
  const change = (a: number, b: number) => (before.orders >= 5 && b > 0 ? Math.round(((a - b) / b) * 1000) / 10 : null);

  // ── Timbang ulang ────────────────────────────────────────────────────
  const BIN_FROM = -8;
  const BIN_TO = 3;
  const bins: DeltaBin[] = [];
  for (let b = BIN_FROM; b < BIN_TO; b++) bins.push({ label: `${b < 0 ? "−" : b > 0 ? "+" : ""}${Math.abs(b)}%`, from: b, ok: 0, off: 0 });
  let okCount = 0;
  const absDeltas: number[] = [];
  for (const i of inRange) {
    const pct = ((i.finalWeightG! - i.listedWeightG) / i.listedWeightG) * 100;
    const ok = Math.abs(pct) * 100 <= (tol[i.batch.categoryCode] ?? 300);
    if (ok) okCount++;
    absDeltas.push(Math.abs(pct));
    const k = Math.min(BIN_TO - 1, Math.max(BIN_FROM, Math.floor(pct))) - BIN_FROM;
    if (ok) bins[k].ok++;
    else bins[k].off++;
  }

  // ── Pesanan: corong dan waktu konfirmasi ────────────────────────────
  const cancelled = orders.filter((o) => o.status === "DIBATALKAN");
  const cancelLogs = cancelled.length
    ? await prisma.auditLog.findMany({ where: { action: "order.cancel", objectType: "ORDER", objectId: { in: cancelled.map((o) => o.id) } }, select: { objectId: true, after: true } })
    : [];
  const cancelBy = new Map(cancelLogs.map((l) => [l.objectId, (l.after as { by?: string } | null)?.by ?? "BUYER"]));
  const confirmH = orders.filter((o) => o.acceptedAt).map((o) => (o.acceptedAt!.getTime() - o.createdAt.getTime()) / 3_600_000);
  const funnel = {
    created: orders.length,
    accepted: orders.filter((o) => o.acceptedAt).length,
    completed: orders.filter((o) => o.status === "SELESAI").length,
    open: orders.filter((o) => o.status === "MENUNGGU" || o.status === "DISIAPKAN").length,
    rejected: cancelled.filter((o) => cancelBy.get(o.id) === "SELLER").length,
    cancelledByBuyer: cancelled.filter((o) => cancelBy.get(o.id) !== "SELLER").length,
  };

  // ── Harga per kg per jenis ───────────────────────────────────────────
  // Rata-rata tertimbang berat per minggu, disetarakan ke mutu B agar campuran mutu A/B/C
  // dalam satu minggu tidak terbaca sebagai naik-turun harga.
  const factor = Object.fromEntries(GRADES.map((g) => [g.code, g.factor]));
  const toB = (price: number, grade: string | null) => (price * factor.B) / (factor[grade ?? "B"] ?? 1);
  const prices: PriceSeries[] = CODES.map((code) => {
    const acc = weekly.map(() => ({ rp: 0, g: 0 }));
    for (const b of listed) {
      if (b.categoryCode !== code || !b.listedAt || b.priceRpPerKg === null) continue;
      const a = acc[weekIdx(b.listedAt.getTime())];
      if (!a) continue;
      a.rp += toB(b.priceRpPerKg, b.grade) * b.initialWeightG;
      a.g += b.initialWeightG;
    }
    const points = weekly.map((w, k) => ({ label: w.label, avg: acc[k].g ? Math.round(acc[k].rp / acc[k].g) : null }));
    const vals = points.map((p) => p.avg).filter((v): v is number => v !== null);
    const first = vals[0] ?? null;
    const last = vals[vals.length - 1] ?? null;
    return { code, points, first, last, changePct: first && last && vals.length > 1 ? Math.round(((last - first) / first) * 1000) / 10 : null };
  });

  // ── Kamera ───────────────────────────────────────────────────────────
  const camera = CODES.map((code) => {
    const rows = listed.filter((b) => b.categoryCode === code);
    const agree = rows.filter((b) => cameraAgrees((b.photo?.cvTop as CvTop) ?? null, code).agrees).length;
    return { code, agree, operator: rows.length - agree };
  });
  const camTotal = camera.reduce((a, c) => a + c.agree + c.operator, 0);
  const camAgree = camera.reduce((a, c) => a + c.agree, 0);
  // Foto data contoh membawa skor kamera ilustrasi, bukan hasil model.
  const cameraSample = listed.filter((b) => b.photo?.modelVersion === "contoh-seed").length;

  // ── Stok sekarang ────────────────────────────────────────────────────
  const stockByCat = CODES.map((code) => {
    const rows = stock.filter((b) => b.categoryCode === code);
    const prices = rows.map((r) => r.priceRpPerKg ?? 0);
    return {
      code,
      weightG: rows.reduce((a, r) => a + r.initialWeightG, 0),
      count: rows.length,
      valueRp: rows.reduce((a, r) => a + lineTotal(r.initialWeightG, r.priceRpPerKg ?? 0), 0),
      minPrice: prices.length ? Math.min(...prices) : 0,
      maxPrice: prices.length ? Math.max(...prices) : 0,
    };
  });

  // ── Toko ─────────────────────────────────────────────────────────────
  const stores: StoreRow[] = sellers
    .map((u) => {
      const sold = inRange.filter((i) => i.order.sellerUnitId === u.id);
      const st = stock.filter((b) => b.currentUnitId === u.id);
      const conf = orders.filter((o) => o.sellerUnitId === u.id && o.acceptedAt).map((o) => (o.acceptedAt!.getTime() - o.createdAt.getTime()) / 3_600_000);
      const ok = sold.filter((i) => Math.abs((i.finalWeightG! - i.listedWeightG) / i.listedWeightG) * 10_000 <= (tol[i.batch.categoryCode] ?? 300)).length;
      const s = sum(sold);
      return {
        code: u.code,
        name: u.name,
        type: u.type,
        stockG: st.reduce((a, b) => a + b.initialWeightG, 0),
        stockCount: st.length,
        soldG: s.g,
        soldRp: s.rp,
        orders: s.orders,
        okPct: sold.length ? Math.round((ok / sold.length) * 100) : null,
        confirmH: median(conf),
      };
    })
    .sort((a, b) => b.soldG - a.soldG || b.stockG - a.stockG);

  // ── Pembeli ──────────────────────────────────────────────────────────
  const buyerRows: BuyerRow[] = buyers
    .map((u) => {
      const got = inRange.filter((i) => i.order.buyerUnitId === u.id);
      const byCat = zeroByCat();
      for (const i of got) byCat[i.batch.categoryCode] += i.finalWeightG!;
      const s = sum(got);
      return { name: u.name, type: u.type, totalG: s.g, totalRp: s.rp, orders: s.orders, byCat };
    })
    .filter((b) => b.totalG > 0)
    .sort((a, b) => b.totalG - a.totalG);

  const stockG = stock.reduce((a, b) => a + b.initialWeightG, 0);
  return {
    weeks,
    since: new Date(start).toISOString(),
    rangeLabel: `${dayLabel(start, true)} – ${dayLabel(now, true)}`,
    kpi: {
      valueRp: cur.rp,
      valueChange: change(cur.rp, before.rp),
      soldG: cur.g,
      soldChange: change(cur.g, before.g),
      ordersDone: cur.orders,
      stockG,
      stockCount: stock.length,
      stockRp: stockByCat.reduce((a, c) => a + c.valueRp, 0),
      okPct: inRange.length ? Math.round((okCount / inRange.length) * 100) : null,
      weighed: inRange.length,
      medianDeltaPct: median(absDeltas),
      confirmMedianH: median(confirmH),
      cameraPct: camTotal ? Math.round((camAgree / camTotal) * 100) : null,
      listedCount: camTotal,
      cameraSample,
    },
    tolerance: { min: Math.min(...Object.values(tol)) / 100, max: Math.max(...Object.values(tol)) / 100 },
    weekly,
    prices,
    bins,
    funnel,
    camera,
    stockByCat,
    stores,
    buyers: buyerRows,
  };
}

export type MarketStats = Awaited<ReturnType<typeof marketStats>>;

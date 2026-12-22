import type { Grade } from "@prisma/client";
import { prisma } from "./db";
import { Errors } from "./errors";
import { activeRuleConfig } from "./rules/config";
import { normalizeQr } from "./qr";

const GRADE_RANK: Record<Grade, number> = { A: 3, B: 2, C: 1 };

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Grade lot = grade terendah di antara batch anggotanya. */
export function lotGrade(grades: Grade[]): Grade {
  return grades.reduce<Grade>((w, g) => (GRADE_RANK[g] < GRADE_RANK[w] ? g : w), "A");
}

type LotInfo = {
  id: string;
  qrCode: string;
  categoryCode: string;
  weightG: number;
  grade: Grade;
  unitId: string;
  unitName: string;
  lat: number;
  lng: number;
};

/** Lot yang tersedia: berada di pengepul, tidak sedang dikirim, dan tidak ditolak. */
export async function availableLots(opts: { includeTest?: boolean; unitId?: string } = {}): Promise<LotInfo[]> {
  const lots = await prisma.lot.findMany({
    where: {
      status: { not: "REJECTED" },
      currentUnit: { type: "PENGEPUL", ...(opts.includeTest ? {} : { isTest: false }) },
      ...(opts.unitId ? { currentUnitId: opts.unitId } : {}),
      handoffs: { none: { receiveReadingId: null } },
    },
    include: { currentUnit: true, members: { include: { batch: { select: { grade: true } } } } },
    orderBy: { createdAt: "desc" },
  });
  return lots
    .filter((l) => l.currentUnit.lat !== null && l.currentUnit.lng !== null)
    .map((l) => ({
      id: l.id,
      qrCode: l.qrCode,
      categoryCode: l.categoryCode,
      weightG: l.weightG,
      grade: lotGrade(l.members.map((m) => m.batch.grade)),
      unitId: l.currentUnitId,
      unitName: l.currentUnit.name,
      lat: Number(l.currentUnit.lat),
      lng: Number(l.currentUnit.lng),
    }));
}

export type Recommendation = {
  buyerNeedId: string;
  buyerUnit: string;
  buyerRegion: string;
  categoryCode: string;
  minGrade: Grade;
  minVolumeG: number;
  volumeG: number;
  combinedLots: { qrCode: string; unitName: string; weightG: number; distanceKm: number }[];
  distanceKm: number;
  radiusKm: number;
  priceRef: { minPerKg: number; maxPerKg: number; buyers: number };
  score: number;
  parts: { volume: number; distance: number; price: number };
  reasons: string[];
};

/**
 * Pencocokan berbasis aturan yang dapat dijelaskan:
 * 1. Saring kebutuhan pembeli (kategori sama, grade ≥ minimum, jarak ≤ radius).
 * 2. Gabungkan lot sejenis dari unit lain dalam radius bila volume belum cukup.
 * 3. Urutkan dengan skor berbobot (volume, jarak, harga) dari konfigurasi aturan.
 * 4. Tampilkan harga acuan agregat — harga individual mitra tidak dibuka.
 */
export async function recommendForLot(rawQr: string, opts: { includeTest?: boolean } = {}) {
  const qr = normalizeQr(rawQr);
  const lotRow = await prisma.lot.findUnique({ where: { qrCode: qr }, select: { id: true, currentUnit: { select: { isTest: true } } } });
  if (!lotRow) throw Errors.qrUnknown(qr);
  const includeTest = opts.includeTest ?? lotRow.currentUnit.isTest;
  const all = await availableLots({ includeTest });
  const lot = all.find((l) => l.id === lotRow.id);
  if (!lot) {
    return { lot: null, recommendations: [] as Recommendation[], note: "Lot ini tidak tersedia untuk dicocokkan (sedang dikirim, ditolak, atau sudah di recycler)." };
  }
  const cfg = await activeRuleConfig();
  const w = cfg.params.matchWeights;
  const needs = await prisma.buyerNeed.findMany({
    where: { active: true, categoryCode: lot.categoryCode, buyerUnit: includeTest ? {} : { isTest: false } },
    include: { buyerUnit: true },
  });
  // Harga acuan agregat per kategori: rentang dari seluruh pembeli aktif.
  const prices = needs.map((n) => n.pricePerKg);
  const priceRef = {
    minPerKg: prices.length ? Math.min(...prices) : 0,
    maxPerKg: prices.length ? Math.max(...prices) : 0,
    buyers: prices.length,
  };
  const maxPrice = Math.max(1, ...prices);

  const recs: Recommendation[] = [];
  for (const n of needs) {
    if (n.buyerUnit.lat === null || n.buyerUnit.lng === null) continue;
    const buyerPos = { lat: Number(n.buyerUnit.lat), lng: Number(n.buyerUnit.lng) };
    if (GRADE_RANK[lot.grade] < GRADE_RANK[n.minGrade]) continue;
    const dist = haversineKm(lot, buyerPos);
    if (dist > n.radiusKm) continue;

    const combined = [{ qrCode: lot.qrCode, unitName: lot.unitName, weightG: lot.weightG, distanceKm: dist }];
    let volume = lot.weightG;
    if (volume < n.minVolumeG) {
      const others = all
        .filter((o) => o.id !== lot.id && o.unitId !== lot.unitId && o.categoryCode === lot.categoryCode && GRADE_RANK[o.grade] >= GRADE_RANK[n.minGrade])
        .map((o) => ({ o, d: haversineKm(o, buyerPos) }))
        .filter((x) => x.d <= n.radiusKm)
        .sort((a, b) => a.d - b.d);
      for (const x of others) {
        if (volume >= n.minVolumeG) break;
        combined.push({ qrCode: x.o.qrCode, unitName: x.o.unitName, weightG: x.o.weightG, distanceKm: x.d });
        volume += x.o.weightG;
      }
    }
    const volumeFit = Math.min(1, volume / n.minVolumeG);
    const proximity = Math.max(0, 1 - dist / n.radiusKm);
    const priceScore = n.pricePerKg / maxPrice;
    const score = w.volume * volumeFit + w.distance * proximity + w.price * priceScore;
    const reasons = [
      `Kategori sama dan grade lot ${lot.grade} memenuhi minimum ${n.minGrade}`,
      `Jarak ${dist.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km dalam radius ${n.radiusKm} km pembeli`,
      volume >= n.minVolumeG
        ? combined.length > 1
          ? `Volume minimum ${(n.minVolumeG / 1000).toLocaleString("id-ID")} kg tercapai dengan menggabungkan ${combined.length} lot`
          : `Volume lot memenuhi minimum ${(n.minVolumeG / 1000).toLocaleString("id-ID")} kg`
        : `Volume baru ${Math.round(volumeFit * 100)}% dari minimum ${(n.minVolumeG / 1000).toLocaleString("id-ID")} kg`,
    ];
    recs.push({
      buyerNeedId: n.id,
      buyerUnit: n.buyerUnit.name,
      buyerRegion: n.buyerUnit.region,
      categoryCode: n.categoryCode,
      minGrade: n.minGrade,
      minVolumeG: n.minVolumeG,
      volumeG: volume,
      combinedLots: combined,
      distanceKm: Math.round(dist * 10) / 10,
      radiusKm: n.radiusKm,
      priceRef,
      score: Math.round(score * 1000) / 1000,
      parts: {
        volume: Math.round(volumeFit * 1000) / 1000,
        distance: Math.round(proximity * 1000) / 1000,
        price: Math.round(priceScore * 1000) / 1000,
      },
      reasons,
    });
  }
  recs.sort((a, b) => b.score - a.score);
  return { lot, recommendations: recs.slice(0, cfg.params.matchTopN), weights: w, ruleVersion: cfg.version, note: recs.length ? null : "Belum ada kebutuhan pembeli yang cocok dengan kategori, grade, dan jarak lot ini." };
}

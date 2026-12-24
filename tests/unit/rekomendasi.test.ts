import { describe, expect, it } from "vitest";
import { daysUntil, forecastWeekly } from "@/lib/forecast";
import { haversineKm } from "@/lib/geo";
import { bestRoute, buildPlan, nearestFirst, pickupRoute, recommend, type Candidate, type Need, type RouteRules } from "@/lib/recommend";
import { EMPTY_STATS, reliabilityScore } from "@/lib/reliability";
import { DEFAULT_RULES } from "@/lib/rules-shared";

const rules: RouteRules = DEFAULT_RULES;
const origin = { lat: -7.25, lng: 112.75 };
let n = 0;
const c = (x: Partial<Candidate> = {}): Candidate => ({ id: `s${++n}`, code: `S${n}`, name: `Pemasok ${n}`, type: "BANK_SAMPAH", district: "Gubeng", lat: -7.26, lng: 112.76, priceRp: 5000, freeG: 500_000, minOrderG: 5_000, tier: "BERSIH", cleanPct: 90, moisturePct: null, reliability: 80, scaleShare: 1, weeklyG: 0, ...x });
const need = (x: Partial<Need> = {}): Need => ({ needG: 300_000, origin, ...x });
/** Bilangan acak yang selalu sama supaya tes bisa diulang. */
const acak = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe("Rute jemput", () => {
  it("rute dari rumus sama pendeknya dengan mencoba semua urutan", () => {
    const r = acak(7);
    for (let t = 0; t < 20; t++) {
      const p = Array.from({ length: 5 }, () => ({ lat: -7.2 - r() * 0.15, lng: 112.6 + r() * 0.2 }));
      const perms = (a: number[]): number[][] => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((y) => [x, ...y])));
      const len = (o: number[]) => [origin, ...o.map((i) => p[i]), origin].reduce((s, q, i, all) => (i ? s + haversineKm(all[i - 1], q) * 1.3 : 0), 0);
      const best = Math.min(...perms([0, 1, 2, 3, 4]).map(len));
      const got = bestRoute(origin, p, 1.3);
      expect(got.km).toBeCloseTo(best, 6);
      expect(len(got.order)).toBeCloseTo(best, 6);
    }
  });

  it("keranjang kosong dan keranjang dengan banyak tempat tetap mendapat rute", () => {
    expect(pickupRoute(origin, [], 1.3)).toEqual({ order: [], km: 0 });
    const banyak = Array.from({ length: 12 }, (_, i) => ({ lat: -7.2 - i * 0.01, lng: 112.7 }));
    expect([...pickupRoute(origin, banyak, 1.3).order].sort((a, b) => a - b)).toEqual(banyak.map((_, i) => i));
  });
});

describe("Memilih pemasok", () => {
  it("tidak pernah lebih mahal dari cara mendatangi yang terdekat dulu", () => {
    const r = acak(42);
    for (let t = 0; t < 60; t++) {
      const all = Array.from({ length: 9 }, () => c({ lat: -7.2 - r() * 0.15, lng: 112.6 + r() * 0.2, priceRp: 3000 + Math.round(r() * 3000), freeG: Math.round(50_000 + r() * 250_000), minOrderG: 10_000 }));
      const q = need({ needG: 200_000 + Math.round(r() * 200_000) });
      const hasil = recommend(all, q, rules).plans[0], manual = nearestFirst(all, q, rules);
      if (hasil?.complete && manual?.complete) expect(hasil.totalRp).toBeLessThanOrEqual(manual.totalRp);
    }
  });

  it("jumlah yang diambil pas dengan kebutuhan dan tidak melebihi stok pemasok", () => {
    const all = [c({ freeG: 120_000 }), c({ freeG: 150_000, priceRp: 4000 }), c({ freeG: 90_000, priceRp: 4500 })];
    const [p] = recommend(all, need(), rules).plans;
    expect(p.complete).toBe(true);
    expect(p.stops.reduce((a, s) => a + s.weightG, 0)).toBe(300_000);
    for (const s of p.stops) expect(s.weightG).toBeLessThanOrEqual(all.find((x) => x.id === s.id)!.freeG);
    expect(p.totalRp).toBe(p.goodsRp + p.transportRp + p.feeRp);
  });

  it("syarat mutu dan kadar air menyaring pemasok, dan yang belum dinilai tidak lolos syarat mutu", () => {
    const bersih = c({ tier: "BERSIH" }), belum = c({ tier: null, priceRp: 1000 }), campur = c({ tier: "CAMPUR", priceRp: 1000 }), basah = c({ moisturePct: 20, priceRp: 1000 });
    const ids = recommend([bersih, belum, campur, basah], need({ minTier: "CUKUP", maxMoisture: 12 }), rules).plans[0].stops.map((s) => s.id);
    expect(ids).toEqual([bersih.id]);
  });

  it("pilihan terpercaya paling mahal 15 persen di atas yang termurah", () => {
    const murah = c({ priceRp: 5000, reliability: 40 }), baik = c({ priceRp: 5500, reliability: 95 }), mahal = c({ priceRp: 9000, reliability: 100 });
    const [cheap, , trusted] = recommend([murah, baik, mahal], need(), rules).plans;
    expect(cheap.stops[0].id).toBe(murah.id);
    expect(trusted.stops[0].id).toBe(baik.id);
    expect(trusted.totalRp).toBeLessThanOrEqual(cheap.totalRp * 1.15);
  });

  it("stok yang kurang tetap ditawarkan sebagai sebagian, dan pesan di muka menghitung hari tunggunya", () => {
    const s = c({ freeG: 100_000, weeklyG: 140_000 });
    expect(recommend([s], need({ needG: 200_000 }), rules).plans[0]).toMatchObject({ complete: false, coveredG: 100_000 });
    expect(recommend([s], need({ needG: 200_000, preorderDays: 14 }), rules).plans[0]).toMatchObject({ complete: true, waitDays: 5 });
    expect(recommend([], need(), rules)).toEqual({ plans: [], candidates: 0, availableG: 0 });
    expect(buildPlan([c({ minOrderG: 400_000 })], need(), rules, "TERMURAH")).toBeNull();
  });
});

describe("Perkiraan dan nilai keandalan", () => {
  it("perkiraan mengikuti minggu terbaru dan mengabaikan minggu sebelum mulai mencatat", () => {
    expect(forecastWeekly([0, 0, 100, 100, 100])).toEqual({ weeklyG: 100, errorG: 0, weeks: 3 });
    expect(forecastWeekly([100, 200]).weeklyG).toBe(140);
    expect(forecastWeekly([])).toEqual({ weeklyG: 0, errorG: 0, weeks: 0 });
    expect(daysUntil(100, 50, 0)).toBe(0);
    expect(daysUntil(0, 100, 0)).toBeNull();
    expect(daysUntil(0, 100, 100)).toBe(7);
    expect(daysUntil(0, 1000, 100)).toBeNull();
  });

  it("nilai antara 0 dan 100, dan naik bila catatannya makin baik", () => {
    const baru = reliabilityScore(EMPTY_STATS).score;
    const baik = reliabilityScore({ shipments: 20, matched: 20, complaints: 0, scaleG: 100, totalG: 100, decided: 20, approved: 20 }).score;
    const buruk = reliabilityScore({ shipments: 20, matched: 4, complaints: 12, scaleG: 0, totalG: 100, decided: 20, approved: 5 }).score;
    expect(buruk).toBeLessThan(baru);
    expect(baik).toBeGreaterThan(baru);
    expect(baik).toBeLessThanOrEqual(100);
    expect(buruk).toBeGreaterThanOrEqual(0);
  });
});

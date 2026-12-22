import { describe, expect, it } from "vitest";
import { splitProportional } from "@/lib/claims";
import { haversineKm, lotGrade } from "@/lib/matching";

describe("pembagian klaim lot ke batch anggota", () => {
  it("total pecahan selalu tepat sama dengan jumlah klaim", () => {
    const cases: [number, number[]][] = [
      [10_000, [3_333, 3_333, 3_334]],
      [7, [1, 1, 1]],
      [1_234_567, [450_120, 12_005, 998_001, 77]],
      [1, [5, 5]],
    ];
    for (const [total, weights] of cases) {
      const parts = splitProportional(total, weights);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      expect(parts.every((p) => Number.isInteger(p) && p >= 0)).toBe(true);
    }
  });

  it("proporsional terhadap berat terverifikasi", () => {
    expect(splitProportional(9_000, [2_000, 1_000])).toEqual([6_000, 3_000]);
  });

  it("sisa pembulatan jatuh ke pecahan terbesar", () => {
    // 10 dibagi 3 bobot sama → 4, 3, 3 (sisa 1 ke bagian pertama pada seri).
    expect(splitProportional(10, [1, 1, 1]).sort()).toEqual([3, 3, 4]);
  });

  it("bobot nol semua menghasilkan nol, bukan pembagian dengan nol", () => {
    expect(splitProportional(500, [0, 0])).toEqual([0, 0]);
  });
});

describe("pencocokan lot", () => {
  it("grade lot mengikuti batch terburuk", () => {
    expect(lotGrade(["A", "A", "B"])).toBe("B");
    expect(lotGrade(["A", "C", "B"])).toBe("C");
    expect(lotGrade(["A"])).toBe("A");
  });

  it("jarak haversine Buduran–Gedangan sekitar 4 km", () => {
    const km = haversineKm({ lat: -7.428, lng: 112.723 }, { lat: -7.3925, lng: 112.7286 });
    expect(km).toBeGreaterThan(3.5);
    expect(km).toBeLessThan(4.5);
  });
});

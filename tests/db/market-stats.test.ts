import { describe, expect, it } from "vitest";
import { marketStats } from "@/lib/market/stats";

// Membaca data pilot apa adanya (tanpa menulis): angka di tiap grafik harus saling cocok.
describe("ringkasan pasar", () => {
  it("jumlah per minggu, histogram, dan corong pesanan konsisten dengan ubin angka", async () => {
    const s = await marketStats(8);
    expect(s.weekly).toHaveLength(8);

    const weeklyG = s.weekly.reduce((a, w) => a + w.totalG, 0);
    const weeklyRp = s.weekly.reduce((a, w) => a + w.valueRp, 0);
    expect(weeklyG).toBe(s.kpi.soldG);
    expect(weeklyRp).toBe(s.kpi.valueRp);
    for (const w of s.weekly) {
      expect(Object.values(w.byCat).reduce((a, g) => a + g, 0)).toBe(w.totalG);
      expect(Object.values(w.byCatRp).reduce((a, g) => a + g, 0)).toBe(w.valueRp);
    }

    expect(s.bins.reduce((a, b) => a + b.ok + b.off, 0)).toBe(s.kpi.weighed);
    expect(s.buyers.reduce((a, b) => a + b.totalG, 0)).toBe(s.kpi.soldG);
    expect(s.stockByCat.reduce((a, c) => a + c.weightG, 0)).toBe(s.kpi.stockG);

    const f = s.funnel;
    expect(f.accepted).toBeLessThanOrEqual(f.created);
    expect(f.completed).toBeLessThanOrEqual(f.accepted);
    expect(f.completed + f.open + f.rejected + f.cancelledByBuyer).toBe(f.created);

    // Harga disetarakan ke mutu B: tidak ada titik nol atau negatif.
    for (const p of s.prices) for (const pt of p.points) if (pt.avg !== null) expect(pt.avg).toBeGreaterThan(0);
  });
});

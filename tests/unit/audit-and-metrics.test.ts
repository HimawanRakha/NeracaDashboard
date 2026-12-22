import { describe, expect, it } from "vitest";
import { AUDIT_GENESIS, hashRow } from "@/lib/audit";
import { canonicalJson } from "@/lib/json";
import { classificationMetrics, median, percentile } from "@/lib/testing/summaries";

describe("rantai hash log audit", () => {
  it("JSON kanonik tidak bergantung urutan kunci", () => {
    expect(canonicalJson({ b: 1, a: { d: [2, 1], c: null } })).toBe(canonicalJson({ a: { c: null, d: [2, 1] }, b: 1 }));
  });

  it("mengubah satu baris lama memutus semua hash sesudahnya", () => {
    const rows = ["setoran", "kirim", "terima", "klaim"].map((action) => canonicalJson({ action, objectId: action }));
    const chain: string[] = [];
    rows.forEach((r, i) => chain.push(hashRow(i ? chain[i - 1] : AUDIT_GENESIS, r)));

    const tampered = [...rows];
    tampered[1] = canonicalJson({ action: "kirim", objectId: "dipalsukan" });
    const replay: string[] = [];
    tampered.forEach((r, i) => replay.push(hashRow(i ? replay[i - 1] : AUDIT_GENESIS, r)));

    expect(replay[0]).toBe(chain[0]);
    for (let i = 1; i < rows.length; i++) expect(replay[i]).not.toBe(chain[i]);
  });
});

describe("metrik uji", () => {
  it("median dan persentil", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
    expect(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 95)).toBe(100);
  });

  it("precision, recall, F1, dan matriks kebingungan CV", () => {
    const pairs = [
      { truth: "HDPE", pred: "HDPE" },
      { truth: "HDPE", pred: "PET_BENING" },
      { truth: "PET_BENING", pred: "PET_BENING" },
      { truth: "PET_BENING", pred: "PET_BENING" },
      { truth: "LOGAM", pred: null }, // tidak ada usulan: salah untuk recall
    ];
    const m = classificationMetrics(pairs);
    const pet = m.classes.find((c) => c.label === "PET_BENING")!;
    expect(pet.precision).toBeCloseTo(2 / 3, 3);
    expect(pet.recall).toBe(1);
    const hdpe = m.classes.find((c) => c.label === "HDPE")!;
    expect(hdpe.recall).toBe(0.5);
    expect(m.classes.find((c) => c.label === "LOGAM")!.recall).toBe(0);
    expect(m.accuracy).toBe(0.6);
    expect(m.matrix[m.labels.indexOf("HDPE")][m.labels.indexOf("PET_BENING")]).toBe(1);
  });
});

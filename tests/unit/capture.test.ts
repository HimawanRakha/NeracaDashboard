import { describe, expect, it } from "vitest";
import { aggregateShots, bestShot, CAPTURE_MAX, CAPTURE_TARGET, parseLabel, type ShotInput } from "@/lib/capture-votes";
import { frameQuality } from "@/lib/frame-quality";

const shot = (i: number, label: string | null, p = 0.9, weightG = 7_350): ShotInput => ({
  shotIndex: i,
  cvTop: label ? [{ label, p }] : null,
  weightG,
});

describe("gabungan suara kamera (foto & aduk)", () => {
  it("label boleh berisi grade", () => {
    expect(parseLabel("PET_BENING")).toEqual({ category: "PET_BENING", grade: null });
    expect(parseLabel("PET_BENING:B")).toEqual({ category: "PET_BENING", grade: "B" });
    expect(parseLabel("PET_BENING:Z")).toEqual({ category: "PET_BENING", grade: null });
  });

  it("tanpa model: semua dipilih petugas, target tetap 5 foto", () => {
    const a = aggregateShots([shot(1, null), shot(2, null), shot(3, null)]);
    expect(a.verdict).toBe("TANPA_MODEL");
    expect(a.category).toBeNull();
    expect(a.target).toBe(CAPTURE_TARGET);
    expect(a.done).toBe(false);
    expect(aggregateShots([1, 2, 3, 4, 5].map((i) => shot(i, null))).done).toBe(true);
  });

  it("tiga foto pertama sepakat dan yakin: boleh berhenti lebih awal", () => {
    const a = aggregateShots([shot(1, "PET_BENING", 0.91), shot(2, "PET_BENING", 0.84), shot(3, "PET_BENING", 0.88)]);
    expect(a.verdict).toBe("YAKIN");
    expect(a.canStopEarly).toBe(true);
    expect(a.done).toBe(true);
    expect(a.category).toMatchObject({ code: "PET_BENING", votes: 3, share: 1 });
  });

  it("satu foto kurang yakin: tidak berhenti lebih awal", () => {
    const a = aggregateShots([shot(1, "PET_BENING", 0.91), shot(2, "PET_BENING", 0.55), shot(3, "PET_BENING", 0.88)]);
    expect(a.canStopEarly).toBe(false);
    expect(a.done).toBe(false);
  });

  it("4 dari 5 sepakat: yakin", () => {
    const a = aggregateShots([
      shot(1, "PET_BENING:A", 0.91),
      shot(2, "PET_BENING:B", 0.84),
      shot(3, "PET_BENING:B", 0.88),
      shot(4, "PET_BENING:B", 0.79),
      shot(5, "PET_BERWARNA:B", 0.62),
    ]);
    expect(a.verdict).toBe("YAKIN");
    expect(a.category).toMatchObject({ code: "PET_BENING", votes: 4 });
    expect(a.category!.share).toBeCloseTo(0.8);
    expect(a.grade).toMatchObject({ code: "B", votes: 4 });
    expect(a.done).toBe(true);
  });

  it("foto tidak sepakat setelah 5 foto: minta sampai 7 foto", () => {
    const shots = [shot(1, "PET_BENING"), shot(2, "PET_BERWARNA"), shot(3, "PET_BENING"), shot(4, "PET_BERWARNA"), shot(5, "LAINNYA")];
    const a = aggregateShots(shots);
    expect(a.verdict).toBe("RAGU");
    expect(a.target).toBe(CAPTURE_MAX);
    expect(a.done).toBe(false);
    expect(aggregateShots([...shots, shot(6, "PET_BENING"), shot(7, "PET_BENING")]).done).toBe(true);
  });

  it("berat berubah lebih dari 2% antar foto: diberi peringatan", () => {
    expect(aggregateShots([shot(1, null, 0, 7_350), shot(2, null, 0, 7_340)]).drift?.warn).toBe(false);
    expect(aggregateShots([shot(1, null, 0, 7_350), shot(2, null, 0, 6_900)]).drift?.warn).toBe(true);
  });

  it("foto toko = foto paling yakin untuk jenis akhir", () => {
    const shots = [shot(1, "PET_BENING", 0.7), shot(2, "PET_BENING", 0.95), shot(3, "PET_BERWARNA", 0.99)];
    expect(bestShot(shots, "PET_BENING")?.shotIndex).toBe(2);
    expect(bestShot(shots, "LOGAM")?.shotIndex).toBe(1);
  });
});

describe("cek mutu bingkai kamera", () => {
  const W = 40;
  const H = 30;
  const image = (f: (x: number, y: number) => number) => Array.from({ length: W * H }, (_, i) => f(i % W, Math.floor(i / W)));

  it("gambar hitam = gelap", () => {
    expect(frameQuality(image(() => 10), W, H).problem).toBe("gelap");
  });
  it("gambar putih = silau", () => {
    expect(frameQuality(image(() => 250), W, H).problem).toBe("silau");
  });
  it("abu-abu rata = buram, papan catur = tajam", () => {
    expect(frameQuality(image(() => 128), W, H).problem).toBe("buram");
    expect(frameQuality(image((x, y) => ((x + y) % 2 ? 200 : 60)), W, H).problem).toBeNull();
  });
});

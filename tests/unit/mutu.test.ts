import { describe, expect, it } from "vitest";
import { frameQuality, toGray } from "@/lib/frame-quality";
import { cleanPctOf, colorsFor, mergeResults, toShares, type ReadyResult } from "@/lib/quality/counts";
import { readAnswer } from "@/lib/quality/gemini";
import { DEFAULT_RULES, tierFor, transportFor } from "@/lib/rules-shared";

const siap = (x: Partial<ReadyResult>): ReadyResult => ({ state: "SIAP", engine: "GEMINI", model: "a", ms: 10, counts: { bersih: 0, sedang: 0, kotor: 0, salah: 0 }, colors: [], brands: [], others: [], at: "", ...x });

describe("Persen bersih dan tingkat mutu", () => {
  it("barang agak kotor dihitung 70 persen, kotor dan salah jenis tidak dihitung", () => {
    expect(cleanPctOf({ bersih: 10, sedang: 0, kotor: 0, salah: 0 })).toBe(100);
    expect(cleanPctOf({ bersih: 0, sedang: 10, kotor: 0, salah: 0 })).toBe(70);
    expect(cleanPctOf({ bersih: 7, sedang: 1, kotor: 1, salah: 1 })).toBe(77);
    expect(cleanPctOf({ bersih: 0, sedang: 0, kotor: 0, salah: 0 })).toBe(0);
  });

  it("batas tingkat mengikuti aturan yang berlaku", () => {
    expect([85, 84, 65, 64].map((p) => tierFor(p, DEFAULT_RULES))).toEqual(["BERSIH", "CUKUP", "CUKUP", "CAMPUR"]);
  });
});

describe("Menggabungkan foto", () => {
  it("menjumlahkan hitungan dan menyatukan nama yang sama", () => {
    const m = mergeResults([
      siap({ counts: { bersih: 5, sedang: 1, kotor: 0, salah: 0 }, brands: [{ name: "Aqua", count: 2 }], colors: [{ name: "bening", count: 6 }] }),
      siap({ counts: { bersih: 3, sedang: 0, kotor: 1, salah: 1 }, brands: [{ name: "aqua ", count: 1 }, { name: "Lain", count: 3 }], engine: "LOKAL", ms: 90 }),
    ])!;
    expect(m).toMatchObject({ engine: "LOKAL", ms: 90, counts: { bersih: 8, sedang: 1, kotor: 1, salah: 1 } });
    // Jumlahnya sama-sama 3, jadi diurutkan menurut nama.
    expect(m.brands).toEqual([{ name: "Aqua", count: 3 }, { name: "Lain", count: 3 }]);
    expect(mergeResults([])).toBeNull();
  });

  it("persentase ditulis sebagai angka bulat 1 sampai 100", () => {
    expect(toShares([{ name: "putih", count: 17 }, { name: "biru", count: 3 }], 20)).toEqual([{ name: "putih", share: 85 }, { name: "biru", share: 15 }]);
    expect(toShares([{ name: "x", count: 1 }], 0)).toEqual([]);
    expect(toShares([{ name: "x", count: 1 }], 1000)).toEqual([]);
  });

  it("warna yang mustahil untuk jenisnya dibuang", () => {
    const c = [{ name: "Bening", count: 4 }, { name: "putih", count: 6 }];
    expect(colorsFor("HDPE", c)).toEqual([{ name: "putih", count: 6 }]);
    expect(colorsFor("PET_BENING", c)).toEqual([{ name: "Bening", count: 4 }]);
    expect(colorsFor("LOGAM", c)).toEqual([]);
  });
});

describe("Membaca jawaban Gemini", () => {
  const jawab = (x: object) => JSON.stringify({ status: "ok", bersih: 8, agak_kotor: 1, kotor: 0, salah_jenis: 1, salah_jenis_apa: ["kaleng"], warna: [], merek: [], ...x });

  it("jumlah warna dan merek tidak pernah melebihi jumlah barangnya", () => {
    const a = readAnswer(jawab({ warna: [{ nama: "bening", jumlah: 50 }], merek: [{ nama: "Aqua", jumlah: 6 }, { nama: "Club", jumlah: 9 }] }), "m", "PET_BENING");
    expect(a).toMatchObject({ ok: true, counts: { bersih: 8, sedang: 1, kotor: 0, salah: 1 }, colors: [{ name: "bening", count: 9 }] });
    if (a.ok) expect(a.brands.reduce((n, b) => n + b.count, 0)).toBeLessThanOrEqual(9);
  });

  it("tutup botol yang lepas tidak menurunkan mutu, barang asing lain tetap", () => {
    expect(readAnswer(jawab({ salah_jenis: 4, salah_jenis_apa: ["tutup botol"] }), "m", "HDPE")).toMatchObject({ counts: { bersih: 8, sedang: 1, kotor: 0, salah: 0 }, others: [] });
    expect(readAnswer(jawab({ salah_jenis: 4, salah_jenis_apa: ["tutup botol", "kaleng"] }), "m", "HDPE")).toMatchObject({ counts: { salah: 4 }, others: ["tutup botol", "kaleng"] });
  });

  it("foto tanpa barang ditolak walau jawabannya mengaku baik", () => {
    expect(readAnswer(jawab({ bersih: 0, agak_kotor: 0, salah_jenis: 0 }), "m", "HDPE")).toMatchObject({ ok: false, reason: "bukan_sampel" });
    expect(readAnswer(jawab({ status: "buram" }), "m", "HDPE")).toMatchObject({ ok: false, reason: "buram" });
  });

  it("jawaban yang bukan bentuk yang diminta tidak diterima diam-diam", () => {
    expect(() => readAnswer("Maaf, saya tidak bisa", "m", "HDPE")).toThrow();
    expect(() => readAnswer('{"status":"ok"}', "m", "HDPE")).toThrow();
  });
});

describe("Cek cepat foto di HP", () => {
  const rata = (v: number) => new Uint8ClampedArray(40 * 30).fill(v);
  it("mengenali foto gelap, silau, dan buram", () => {
    expect(frameQuality(rata(10), 40, 30).problem).toBe("gelap");
    expect(frameQuality(rata(250), 40, 30).problem).toBe("silau");
    expect(frameQuality(rata(128), 40, 30).problem).toBe("buram");
    const kotak = Uint8ClampedArray.from({ length: 1200 }, (_, i) => ((i % 40) + Math.floor(i / 40)) % 2 ? 220 : 40);
    expect(frameQuality(kotak, 40, 30).problem).toBeNull();
    expect([...toGray([255, 255, 255, 255, 0, 0, 0, 255])]).toEqual([255, 0]);
  });
});

it("Kendaraan mengikuti muatan, dan muatan di atas truk terbesar tetap memakai truk terbesar", () => {
  expect([500_000, 1_000_001, 9_000_000, 99_000_000].map((g) => transportFor(DEFAULT_RULES, g).label)).toEqual(["Pikap", "Truk engkel", "Truk besar", "Truk besar"]);
});

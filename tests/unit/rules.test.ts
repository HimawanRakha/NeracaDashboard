import { describe, expect, it } from "vitest";
import { evaluateV1 } from "@/lib/rules/v1";
import { checkV5 } from "@/lib/rules/v5";
import { evaluateV7 } from "@/lib/rules/v7";

describe("V1 — selisih kirim dan terima", () => {
  it("lolos bila susut tepat di batas toleransi", () => {
    // 3% dari 10 kg = 300 g; batas inklusif.
    const r = evaluateV1(10_000, 9_700, 300);
    expect(r.status).toBe("PASS");
    expect(r.detail.deltaG).toBe(-300);
    expect(r.detail.deltaBp).toBe(300);
  });

  it("perlu dicek bila susut melewati toleransi satu gram", () => {
    const r = evaluateV1(10_000, 9_699, 300);
    expect(r.status).toBe("NEEDS_REVIEW");
    expect(r.detail.deltaBp).toBe(301);
  });

  it("memeriksa selisih ke dua arah, termasuk berat bertambah", () => {
    const r = evaluateV1(2_370, 9_520, 300);
    expect(r.status).toBe("NEEDS_REVIEW");
    expect(r.detail.deltaG).toBe(7_150);
  });

  it("berat kirim nol dianggap selisih penuh", () => {
    expect(evaluateV1(0, 500, 300).detail.deltaBp).toBe(10_000);
  });
});

describe("V5 — rentang berat stasiun", () => {
  it("menolak nol, negatif, dan pecahan gram", () => {
    expect(checkV5(0, 150_000)?.code).toBe("WEIGHT_OUT_OF_RANGE");
    expect(checkV5(-5, 150_000)?.code).toBe("WEIGHT_OUT_OF_RANGE");
    expect(checkV5(12.5, 150_000)?.code).toBe("WEIGHT_NOT_INTEGER");
  });

  it("menerima kapasitas penuh dan menolak satu gram di atasnya", () => {
    expect(checkV5(150_000, 150_000)).toBeNull();
    expect(checkV5(150_001, 150_000)?.code).toBe("WEIGHT_OUT_OF_RANGE");
  });
});

describe("V7 — urutan waktu serah terima", () => {
  const at = (iso: string) => ({ at: new Date(iso), clockSynced: true });

  it("lolos bila terima sesudah kirim", () => {
    const r = evaluateV7(at("2026-12-22T01:00:00Z"), at("2026-12-22T03:30:00Z"));
    expect(r.status).toBe("PASS");
    expect(r.detail.gapSec).toBe(9_000);
  });

  it("perlu dicek bila jam terima lebih awal dari jam kirim", () => {
    const r = evaluateV7(at("2026-12-22T03:00:00Z"), at("2026-12-22T02:59:30Z"));
    expect(r.status).toBe("NEEDS_REVIEW");
    expect(r.detail.gapSec).toBe(-30);
  });
});

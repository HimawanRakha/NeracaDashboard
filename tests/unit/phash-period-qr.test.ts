import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { hammingDistance, phashFromBuffer, phashFromGrey } from "@/lib/phash";
import { monthKey, monthRange, quarterKey, quarterRange } from "@/lib/period";
import { normalizeQr, qrKind } from "@/lib/qr";
import { deltaWeight } from "@/lib/format";

/** Gambar uji deterministik: gradien diagonal dengan beberapa kotak. */
async function sample(seed: number, size = 400) {
  const rects = Array.from({ length: 6 }, (_, i) => {
    const x = (seed * 37 + i * 61) % (size - 60);
    const y = (seed * 53 + i * 89) % (size - 60);
    const c = ["#2c64cf", "#d9402f", "#f2be22", "#181818"][(seed + i) % 4];
    return `<rect x="${x}" y="${y}" width="60" height="60" fill="${c}"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eee"/><stop offset="1" stop-color="#888"/></linearGradient></defs>
    <rect width="${size}" height="${size}" fill="url(#g)"/>${rects}</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

describe("pHash (V3)", () => {
  it("menghasilkan 16 digit heksadesimal", async () => {
    const h = await phashFromBuffer(await sample(1));
    expect(h).toMatch(/^[0-9a-f]{16}$/);
  });

  it("foto yang sama setelah diperkecil dan dikompres ulang tetap dekat (≤ 6)", async () => {
    const original = await sample(2);
    const resized = await sharp(original).resize(180).jpeg({ quality: 55 }).toBuffer();
    const d = hammingDistance(await phashFromBuffer(original), await phashFromBuffer(resized));
    expect(d).toBeLessThanOrEqual(6);
  });

  it("foto berbeda berjarak jauh", async () => {
    const d = hammingDistance(await phashFromBuffer(await sample(3)), await phashFromBuffer(await sample(11)));
    expect(d).toBeGreaterThan(6);
  });

  it("gambar rata menghasilkan hash yang stabil", () => {
    const flat = new Uint8Array(32 * 32).fill(128);
    expect(phashFromGrey(flat)).toBe(phashFromGrey(flat));
  });

  it("jarak Hamming menghitung bit yang berbeda", () => {
    expect(hammingDistance("0000000000000000", "0000000000000000")).toBe(0);
    expect(hammingDistance("0000000000000000", "ffffffffffffffff")).toBe(64);
    expect(hammingDistance("000000000000000f", "0000000000000001")).toBe(3);
  });
});

describe("periode WIB, disimpan UTC", () => {
  it("transaksi 31 Des 20.00 UTC sudah masuk Januari WIB", () => {
    const d = new Date("2026-12-31T20:00:00Z"); // 1 Jan 2027 03.00 WIB
    expect(monthKey(d)).toBe("2027-01");
    expect(quarterKey(d)).toBe("2027-Q1");
  });

  it("batas bulan WIB dimulai pukul 17.00 UTC hari sebelumnya", () => {
    const { start, end } = monthRange("2026-12");
    expect(start.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });

  it("kuartal mencakup tiga bulan", () => {
    const { start, end } = quarterRange("2026-Q4");
    expect(start.toISOString()).toBe("2026-09-30T17:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });
});

describe("kode QR dan format", () => {
  it("mengenali kode dari URL paspor dan huruf kecil", () => {
    expect(normalizeQr(" https://neraca.lab/p/nrc-b-hj86mp ")).toBe("NRC-B-HJ86MP");
    expect(qrKind("NRC-L-CTW8T3")).toBe("LOT");
    expect(qrKind("NRC-B-HJ86MP")).toBe("BATCH");
    expect(qrKind("ABC")).toBeNull();
  });

  it("selisih bertanda memakai kg di atas 1 kg", () => {
    expect(deltaWeight(7_150)).toBe("+7,15 kg");
    expect(deltaWeight(-250)).toBe("−250 g");
    expect(deltaWeight(0)).toBe("0 g");
  });
});

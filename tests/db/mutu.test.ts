import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { PhotoResult } from "@/lib/quality/counts";

const answers: PhotoResult[] = [];
const at = new Date(0).toISOString();
vi.mock("@/lib/quality", () => ({ engines: () => ({ gemini: true, lokal: false }), assess: async () => answers.shift() ?? { state: "GAGAL", reason: "ai_mati", engine: null, model: null, ms: 0, at } }));

import { addPhoto, checkView, evaluatePhoto, photoFor, saveCheck, startCheck } from "@/lib/checks";
import { prisma } from "@/lib/db";
import { ingestReadings } from "@/lib/readings";
import { makeStation, makeUnit, rejects, resetDb, stockOf, stockUp, type Who } from "../bantu";

const siap = (bersih: number, sedang: number, kotor: number, salah: number, extra: Partial<Extract<PhotoResult, { state: "SIAP" }>> = {}): PhotoResult => ({ state: "SIAP", engine: "GEMINI", model: "tes", ms: 1200, counts: { bersih, sedang, kotor, salah }, colors: [], brands: [], others: [], at, ...extra });
let k = 0;
/** Setiap panggilan menghasilkan gambar yang berbeda. */
const foto = () => sharp({ create: { width: 640, height: 480, channels: 3, background: { r: (k += 7) % 255, g: 120, b: 90 } } }).jpeg().toBuffer();

let bank: Who, lain: Who;
beforeEach(async () => {
  await resetDb();
  answers.length = 0;
  bank = await makeUnit("BANK_SAMPAH", "Bank Sampah Mutu");
  lain = await makeUnit("RECYCLER", "Pabrik Mutu");
  await stockUp(bank, "KARDUS", 50);
});

describe("Foto sampel", () => {
  it("dua foto digabung, dikoreksi petugas, lalu menjadi profil stok", async () => {
    const c = await startCheck(bank.user, bank.unitId, "KARDUS");
    answers.push(siap(8, 1, 0, 1, { colors: [{ name: "cokelat", count: 9 }] }), siap(6, 2, 2, 0, { colors: [{ name: "cokelat", count: 8 }, { name: "putih", count: 2 }] }));
    for (let i = 0; i < 2; i++) await evaluatePhoto(await addPhoto(c.id, await foto(), bank.unitId));
    const v = await checkView(c.id, bank.unitId);
    expect(v.result).toMatchObject({ counts: { bersih: 14, sedang: 3, kotor: 2, salah: 1 }, cleanPct: 81 });
    expect(v.left).toBe(1);

    await makeStation(bank, "TB-93", true);
    const [r] = await ingestReadings(await prisma.station.findUniqueOrThrow({ where: { id: "TB-93" } }), [{ station_id: "TB-93", seq: 1, stable: true, moisture_pct: 11.2 }]);
    const s = await saveCheck(bank.user, bank.unitId, c.id, { counts: { bersih: 16, sedang: 2, kotor: 1, salah: 1 }, moisture: { readingId: r.readingId! } });
    expect(s).toMatchObject({ cleanPct: 87, tier: "BERSIH", moisturePct: 11.2, corrected: true });
    expect(await stockOf(bank, "KARDUS")).toMatchObject({ cleanPct: 87, tier: "BERSIH", moisturePct: 11.2, colors: [{ name: "cokelat", share: 89 }, { name: "putih", share: 11 }] });
    // Jawaban asli AI tetap ada untuk mengukur akurasinya.
    const row = await prisma.qualityCheck.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.aiResult).toMatchObject({ cleanPct: 81, counts: { bersih: 14 } });
    await rejects(saveCheck(bank.user, bank.unitId, c.id, { counts: { bersih: 1, sedang: 0, kotor: 0, salah: 0 } }), "PEMERIKSAAN_SELESAI");
  });

  it("foto yang sama, foto keempat, dan foto untuk lembaga lain ditolak", async () => {
    const c = await startCheck(bank.user, bank.unitId, "KARDUS");
    const a = await foto();
    await addPhoto(c.id, a, bank.unitId);
    await rejects(addPhoto(c.id, a, bank.unitId), "FOTO_SAMA");
    await rejects(addPhoto(c.id, await foto(), lain.unitId), "NOT_FOUND");
    await addPhoto(c.id, await foto(), bank.unitId);
    await addPhoto(c.id, await foto(), bank.unitId);
    await rejects(addPhoto(c.id, await foto(), bank.unitId), "FOTO_PENUH");
  });

  it("tanpa AI, petugas tetap bisa menghitung sendiri", async () => {
    const c = await startCheck(bank.user, bank.unitId, "KARDUS");
    const id = await addPhoto(c.id, await foto(), bank.unitId);
    await evaluatePhoto(id);
    expect((await checkView(c.id)).photos[0].result).toMatchObject({ state: "GAGAL", reason: "ai_mati" });
    await rejects(saveCheck(bank.user, bank.unitId, c.id, { counts: { bersih: 0, sedang: 0, kotor: 0, salah: 0 } }), "HITUNGAN_KOSONG");
    expect(await saveCheck(bank.user, bank.unitId, c.id, { counts: { bersih: 5, sedang: 0, kotor: 5, salah: 0 } })).toMatchObject({ cleanPct: 50, tier: "CAMPUR", corrected: false });
    expect((await prisma.qualityCheck.findUniqueOrThrow({ where: { id: c.id } })).engine).toBe("MANUAL");
  });

  it("foto baru bisa dilihat lembaga lain setelah pemeriksaannya selesai", async () => {
    const c = await startCheck(bank.user, bank.unitId, "KARDUS");
    answers.push(siap(9, 0, 0, 1));
    const id = await addPhoto(c.id, await foto(), bank.unitId);
    await evaluatePhoto(id);
    expect((await photoFor(bank.user, id)).body.length).toBeGreaterThan(100);
    await rejects(photoFor(lain.user, id), "NOT_FOUND");
    await saveCheck(bank.user, bank.unitId, c.id, { counts: { bersih: 9, sedang: 0, kotor: 0, salah: 1 } });
    expect((await photoFor(lain.user, id)).mime).toBe("image/jpeg");
  });
});

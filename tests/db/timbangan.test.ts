import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createDeposit } from "@/lib/deposits";
import { authenticateStation, ingestReadings, latestReading, readingsBodySchema } from "@/lib/readings";
import { makeStation, makeUnit, rejects, resetDb, stockOf, type Who } from "../bantu";

let bank: Who, lain: Who, key: string;
beforeAll(async () => {
  await resetDb();
  bank = await makeUnit("BANK_SAMPAH", "Bank Sampah Timbang");
  lain = await makeUnit("BANK_SAMPAH", "Bank Sampah Lain");
  key = await makeStation(bank, "TB-91", true);
  await makeStation(lain, "TB-92");
});
const station = () => prisma.station.findUniqueOrThrow({ where: { id: "TB-91" } });
const send = async (seq: number, v: { weight_g?: number; moisture_pct?: number }, receivedAt?: Date) => (await ingestReadings(await station(), [{ station_id: "TB-91", seq, stable: true, ...v }], { receivedAt }))[0];

describe("Kontrak timbangan", () => {
  it("kunci yang salah, kosong, atau milik timbangan lain ditolak", async () => {
    expect((await authenticateStation(`Bearer ${key}`, "TB-91")).id).toBe("TB-91");
    await rejects(authenticateStation("Bearer salah", "TB-91"), "API_KEY_INVALID");
    await rejects(authenticateStation(null, "TB-91"), "API_KEY_MISSING");
    await rejects(authenticateStation(`Bearer ${key}`, "TB-92"), "API_KEY_INVALID");
  });

  it("kiriman ulang dengan nomor urut yang sama tidak digandakan", async () => {
    expect((await send(1, { weight_g: 12_400 })).status).toBe(201);
    expect((await send(1, { weight_g: 12_400 })).status).toBe(200);
    expect(await prisma.reading.count({ where: { stationId: "TB-91" } })).toBe(1);
  });

  it("berat nol, minus, dan di atas kapasitas ditolak", async () => {
    for (const weight_g of [0, -5, 999_999]) expect((await send(2, { weight_g })).status).toBe(400);
    expect((await ingestReadings(await prisma.station.findUniqueOrThrow({ where: { id: "TB-92" } }), [{ station_id: "TB-92", seq: 1, stable: true, moisture_pct: 9 }]))[0].error?.code).toBe("NO_MOISTURE_SENSOR");
  });

  it("isi kiriman harus tepat satu: berat atau kadar air", () => {
    const base = { station_id: "TB-91", seq: 3, stable: true };
    expect(readingsBodySchema.safeParse({ ...base, weight_g: 10, moisture_pct: 5 }).success).toBe(false);
    expect(readingsBodySchema.safeParse(base).success).toBe(false);
    expect(readingsBodySchema.safeParse([{ ...base, weight_g: 10 }]).success).toBe(true);
  });
});

describe("Satu angka hanya untuk satu catatan", () => {
  const setor = (who: Who, readingId: string) => createDeposit(who.user, who.unitId, { source: "NASABAH", payMode: "TANPA", lines: [{ materialCode: "PET_BENING", weight: { readingId } }] });

  it("angka dari timbangan tercatat sebagai timbangan terhubung dan tidak bisa dipakai dua kali", async () => {
    const id = (await latestReading("TB-91", 120))!.id.toString();
    const d = await setor(bank, id);
    expect(d.lines[0]).toMatchObject({ weightG: 12_400, weightSource: "TIMBANGAN" });
    await rejects(setor(bank, id), "READING_ALREADY_USED");
    expect(await stockOf(bank, "PET_BENING")).toMatchObject({ stockG: 12_400 });
    expect(await latestReading("TB-91", 120)).toBeNull();
  });

  it("angka milik lembaga lain dan angka yang sudah lama ditolak", async () => {
    const segar = (await send(10, { weight_g: 5_000 })).readingId!;
    await expect(setor(lain, segar)).rejects.toMatchObject({ status: expect.any(Number) });
    const lama = (await send(11, { weight_g: 5_000 }, new Date(Date.now() - 2 * 3_600_000))).readingId!;
    await rejects(setor(bank, lama), "READING_STALE");
  });

  it("angka yang sudah tersimpan tidak bisa diubah lewat basis data", async () => {
    await expect(prisma.reading.updateMany({ where: { stationId: "TB-91" }, data: { value: 1 } })).rejects.toThrow(/tidak dapat diubah/);
  });
});

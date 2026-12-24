import { describe, expect, it } from "vitest";
import { z } from "zod";
import { homeFor, rolesForPath, type RoleName } from "@/lib/access";
import { cameraToken, readCameraToken } from "@/lib/camera-token";
import { randomCode } from "@/lib/codes";
import { AppError } from "@/lib/errors";
import { toCsv } from "@/lib/exports";
import { deltaWeight, gapText, kg, kmText, relative, rpShort, tonOrKg } from "@/lib/format";
import { DISTRICTS, haversineKm } from "@/lib/geo";
import { errorResponse, parseBody } from "@/lib/http";
import { canonicalJson } from "@/lib/json";
import { LOGIN_TRIES, loginBlocked, loginFailed, loginPassed } from "@/lib/login-limit";
import { memo } from "@/lib/memo";
import { dayKey, dayStart, monthKey, monthRange, recentMonths } from "@/lib/period";
import { readRegionQuery, regionSearch } from "@/lib/region-query";
import { CODE_ALPHABET, normalizeResi } from "@/lib/resi";

describe("Kode resi", () => {
  it("dikenali dari teks, tautan, dan isi QR", () => {
    for (const s of ["CS-TWNGEEBB", "cs twngeebb", " twngeebb ", "https://contoh.id/lacak/CS-TWNGEEBB", "https://contoh.id/lacak/CS-TWNGEEBB?dari=qr", "CSTWNGEEBB"]) expect(normalizeResi(s), s).toBe("CS-TWNGEEBB");
  });
  it("teks lain, termasuk yang rusak, dijawab kosong dan tidak membuat galat", () => {
    for (const s of ["", "halo", "CS-123", "%", "%E0%A4%A", "https://contoh.id/", "CS-TWNGEEBBXX"]) expect(normalizeResi(s), s).toBeNull();
  });
  it("kode acak hanya memakai huruf yang tidak mudah tertukar", () => {
    expect(CODE_ALPHABET).not.toMatch(/[01ILOUV]/);
    for (let i = 0; i < 200; i++) expect(randomCode("CS")).toMatch(new RegExp(`^CS-[${CODE_ALPHABET}]{8}$`));
  });
});

describe("Tautan kamera HP", () => {
  it("berlaku 15 menit dan tidak bisa diubah isinya", () => {
    const now = Date.parse("2026-12-24T03:00:00Z");
    const { token } = cameraToken("cek1", now);
    expect(readCameraToken(token, now + 14 * 60_000)?.checkId).toBe("cek1");
    expect(readCameraToken(token, now + 16 * 60_000)).toBeNull();
    const [id, until, sign] = token.split(".");
    expect(readCameraToken(`cek2.${until}.${sign}`, now)).toBeNull();
    expect(readCameraToken(`${id}.${(parseInt(until, 36) + 9999).toString(36)}.${sign}`, now)).toBeNull();
    for (const t of ["", "a.b", "a.b.c", "...."]) expect(readCameraToken(t, now)).toBeNull();
  });
});

describe("Siapa boleh membuka apa", () => {
  const boleh = (r: RoleName, p: string) => { const a = rolesForPath(p); return !a || a.includes(r); };
  it("halaman publik terbuka, halaman aplikasi hanya untuk perannya", () => {
    for (const p of ["/", "/pasar", "/lacak/CS-TWNGEEBB", "/kamera/abc", "/struk/STR-ABC", "/kelolaan"]) expect(rolesForPath(p), p).toBeNull();
    expect(boleh("PEMASOK", "/kelola/stok")).toBe(true);
    expect(boleh("PENGEPUL", "/kelola/stok")).toBe(false);
    expect(boleh("PENGEPUL", "/beli/jual-lagi")).toBe(true);
    expect(boleh("RECYCLER", "/beli/jual-lagi/stok")).toBe(false);
    expect(boleh("RECYCLER", "/beli/pesanan")).toBe(true);
    expect(boleh("PEMASOK", "/daerah")).toBe(false);
    expect(boleh("ADMIN", "/cetak/daerah")).toBe(true);
    expect(boleh("PEMERINTAH", "/admin/audit")).toBe(false);
  });
  it("setiap peran punya halaman awal yang boleh ia buka", () => {
    for (const r of ["PEMASOK", "PENGEPUL", "RECYCLER", "PEMERINTAH", "ADMIN"] as RoleName[]) expect(boleh(r, homeFor(r)), r).toBe(true);
  });
});

describe("Waktu memakai WIB", () => {
  it("jam 23.30 WIB masih hari dan bulan yang sama", () => {
    const d = new Date("2026-11-30T16:30:00Z"); // 30 Nov 23.30 WIB
    expect([dayKey(d), monthKey(d)]).toEqual(["2026-11-30", "2026-11"]);
    expect(monthKey(new Date("2026-11-30T17:00:00Z"))).toBe("2026-12");
    expect(dayStart(d).toISOString()).toBe("2026-11-29T17:00:00.000Z");
    expect(monthRange("2026-12")).toEqual({ start: new Date("2026-11-30T17:00:00Z"), end: new Date("2026-12-31T17:00:00Z") });
    expect(recentMonths(3, new Date("2027-01-05T00:00:00Z"))).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});

describe("Tulisan angka", () => {
  it("memakai koma desimal dan satuan yang ringkas", () => {
    expect(kg(12_450)).toBe("12,45");
    expect(kg(null)).toBe("–");
    expect([tonOrKg(1_250_000), tonOrKg(12_340), tonOrKg(250_400)]).toEqual(["1,25 ton", "12,3 kg", "250 kg"]);
    expect([deltaWeight(-1500), deltaWeight(250), deltaWeight(0)]).toEqual(["−1,50 kg", "+250 g", "0 g"]);
    expect([gapText(-120), gapText(3), gapText(250)]).toEqual(["−1,2%", "0%", "+2,5%"]);
    expect([rpShort(950), rpShort(283_000), rpShort(3_100_000)]).toEqual(["Rp950", "Rp283 rb", "Rp3,1 jt"]);
    expect([kmText(0.42), kmText(3.44), kmText(21.4)]).toEqual(["400 m", "3,4 km", "21 km"]);
    expect(relative(null)).toBe("belum pernah");
  });
});

describe("Data yang keluar dan masuk", () => {
  it("CSV aman dibuka di Excel", () => {
    const t = toCsv({ name: "x", head: ["nama", "kg"], rows: [['=HYPERLINK("http://jahat")', 1.5], ["Budi, Ani", null], ["-1", -1]] });
    expect(t.startsWith("\uFEFFnama,kg\r\n")).toBe(true);
    expect(t).toContain(`"'=HYPERLINK(""http://jahat"")",1.5`);
    expect(t).toContain(`"Budi, Ani",\r\n`);
    expect(t).toContain("'-1,-1");
  });

  const body = (v: unknown) => new Request("http://x", { method: "POST", body: typeof v === "string" ? v : JSON.stringify(v) }) as never;
  const pesan = async (p: Promise<unknown>) => { const e = await p.then(() => null, (x) => x); const r = errorResponse(e); return { status: r.status, ...((await r.json()) as { error: { code: string; message: string; details?: unknown } }).error }; };
  it("galat isian menyebut isian mana yang salah dengan bahasa biasa", async () => {
    const s = z.object({ weightG: z.number().int().positive(), name: z.string().min(3, "Nama minimal 3 huruf") });
    expect(await pesan(parseBody(body({ weightG: -1, name: "Budi" }), s))).toMatchObject({ status: 400, code: "INVALID_INPUT", message: "Periksa lagi isian berat" });
    expect(await pesan(parseBody(body({ weightG: 5, name: "B" }), s))).toMatchObject({ message: "Nama minimal 3 huruf" });
    expect((await pesan(parseBody(body("{rusak"), s))).status).toBe(400);
    const pilih = z.object({ weight: z.union([z.object({ readingId: z.string() }), z.object({ weightG: z.number().positive() })]) });
    expect((await pesan(parseBody(body({ weight: { weightG: -2 } }), pilih))).message).toBe("Periksa lagi isian berat");
    expect(await pesan(Promise.reject(new AppError(409, "STOK_KURANG", "Stok habis")))).toMatchObject({ status: 409, code: "STOK_KURANG" });
  });

  it("urutan kunci tidak mengubah sidik jejak", () => {
    expect(canonicalJson({ b: 1, a: [{ d: null, c: 2 }] })).toBe(canonicalJson({ a: [{ c: 2, d: null }], b: 1 }));
    expect(canonicalJson({ a: 1 })).not.toBe(canonicalJson({ a: "1" }));
  });

  it("kata sandi yang salah berkali-kali ditahan 10 menit, hanya untuk email itu", () => {
    const now = 1_000_000;
    for (let i = 1; i < LOGIN_TRIES; i++) loginFailed("a@uji.test", now);
    expect(loginBlocked("a@uji.test", now)).toBe(false);
    loginFailed("a@uji.test", now);
    expect([loginBlocked("a@uji.test", now + 599_000), loginBlocked("b@uji.test", now), loginBlocked("a@uji.test", now + 600_001)]).toEqual([true, false, false]);
    loginPassed("a@uji.test");
    expect(loginBlocked("a@uji.test", now)).toBe(false);
  });

  it("menebak banyak email tidak menghapus tahanan yang masih berlaku kecuali yang tertua", () => {
    const now = 2_000_000;
    for (let i = 0; i < LOGIN_TRIES; i++) loginFailed("lama@uji.test", now);
    for (let i = 0; i < 4_000; i++) loginFailed(`acak${i}@uji.test`, now);
    expect(loginBlocked("lama@uji.test", now)).toBe(true);
  });

  it("hasil yang gagal tidak disimpan sebagai jawaban", async () => {
    let n = 0;
    const f = memo(10_000, async () => { n++; if (n === 1) throw new Error("putus"); return n; });
    await expect(f()).rejects.toThrow("putus");
    expect([await f(), await f()]).toEqual([2, 2]);
  });
});

describe("Saringan daerah", () => {
  it("nilai yang tidak dikenal kembali ke pilihan awal, dan pilihan terakhir diingat", () => {
    expect(readRegionQuery({ bulan: "99", kecamatan: "<script>", jenis: "x" })).toEqual({ bulan: "3", kecamatan: "", jenis: "" });
    expect(readRegionQuery({}, "bulan=6&kecamatan=Rungkut")).toEqual({ bulan: "6", kecamatan: "Rungkut", jenis: "" });
    expect(regionSearch({ bulan: "3", kecamatan: "", jenis: "hdpe" })).toBe("bulan=3&jenis=hdpe");
  });
  it("semua kecamatan berada di sekitar Surabaya", () => {
    expect(DISTRICTS).toHaveLength(31);
    for (const d of DISTRICTS) expect(haversineKm(d, { lat: -7.2756, lng: 112.7378 }), d.name).toBeLessThan(16);
  });
});

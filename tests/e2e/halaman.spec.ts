import { expect, test, type Page } from "@playwright/test";
import QRCode from "qrcode";

/** Mencatat galat di konsol dan galat halaman selama tes berjalan. */
function jaga(page: Page) {
  const galat: string[] = [];
  page.on("pageerror", (e) => galat.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) galat.push(m.text()); });
  return galat;
}
const takMelebar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), "halaman lebih lebar dari layarnya").toBeLessThanOrEqual(0);

async function masuk(page: Page, email: string, ke: string) {
  await page.goto(`/masuk?ke=${ke}`);
  await page.locator(`button[value="${email}"]`).click();
  await page.waitForURL((u) => u.pathname === ke);
}

test("Semua halaman publik bisa dibuka tanpa akun", async ({ page }) => {
  const galat = jaga(page);
  for (const jalur of ["/", "/pasar", "/rekomendasi", "/lacak", "/data-daerah", "/untuk-pemasok", "/untuk-pembeli", "/untuk-pemerintah", "/cara-kerja", "/masuk", "/daftar", "/daftar/pemasok"]) {
    const r = await page.goto(jalur);
    expect(r?.status(), jalur).toBe(200);
    await expect(page.locator("h1"), jalur).toHaveCount(1);
    await takMelebar(page);
  }
  expect(galat).toEqual([]);
});

test("Resi contoh bisa dilacak sampai asalnya", async ({ page }) => {
  await page.goto("/lacak");
  await page.getByRole("button", { name: /^CS-/ }).click();
  await page.waitForURL(/\/lacak\/CS-/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/CS-/);
  await takMelebar(page);
  const r = await page.goto("/lacak/CS-22222222");
  expect(r!.status()).toBeLessThan(500);
});

test("Halaman tetap tersambung walau skripnya datang terlambat", async ({ page }) => {
  // Menjaga tools/perbaiki-hidrasi.cjs. Perbaikannya hanya ada di hasil rakitan, jadi di npm run dev tes ini dilewati.
  test.skip(!/chunks\/webpack-\w+\.js/.test(await (await page.request.get("/lacak")).text()), "Butuh versi produksi: npm run build, lalu npm start");
  const galat = jaga(page);
  await page.route("**/_next/static/chunks/**", async (r) => {
    if (Math.random() < 0.5) await new Promise((lanjut) => setTimeout(lanjut, Math.random() * 900));
    await r.continue().catch(() => {});
  });
  for (let n = 0; n < 8; n++) {
    await page.goto("/pemasok/BS-RUNGKUT-01");
    await page.waitForTimeout(300);
  }
  expect(galat).toEqual([]);
});

test("Halaman aplikasi meminta masuk, dan setiap peran hanya sampai ke halamannya sendiri", async ({ page }) => {
  await page.goto("/kelola/stok");
  await expect(page).toHaveURL(/\/masuk\?ke=%2Fkelola%2Fstok/);
  await masuk(page, "recycler@cyclesale.lab", "/beli");
  await page.goto("/admin");
  await expect(page).toHaveURL((u) => u.pathname === "/beli");
  await page.goto("/beli/jual-lagi");
  await expect(page).toHaveURL((u) => u.pathname === "/beli");
});

test("Berkas aplikasi lain dikenali di halaman impor", async ({ page }) => {
  await masuk(page, "pemasok@cyclesale.lab", "/kelola");
  await page.goto("/kelola/setoran/impor");
  const buffer = await (await page.request.get("/api/v1/setoran/impor/contoh")).body();
  await page.locator('input[type="file"]').setInputFiles({ name: "contoh.csv", mimeType: "text/csv", buffer });
  await expect(page.getByLabel("Jenis untuk Botol PET bening")).toHaveValue("PET_BENING");
  await expect(page.getByLabel("Jenis untuk Botol kaca")).toHaveValue("LEWATI");
  await expect(page.getByText(/baris baru/).first()).toBeVisible();
  await takMelebar(page);
});

test("QR resi terbaca dari foto saat kamera langsung tidak tersedia", async ({ page }) => {
  // Peramban menutup kamera langsung di alamat http, misalnya saat HP membuka situs lewat Wi-Fi yang sama.
  await page.addInitScript(() => Object.defineProperty(navigator, "mediaDevices", { value: undefined }));
  await masuk(page, "pengepul@cyclesale.lab", "/beli");
  await page.goto("/beli/terima");
  const kode = (await page.getByRole("listitem").getByText(/CS-[2-9A-Z]{8}/).first().innerText()).match(/CS-[2-9A-Z]{8}/)![0];
  await page.getByRole("button", { name: "Pindai QR resi" }).click();
  await expect(page.getByRole("button", { name: "Foto QR-nya" })).toBeVisible();
  await page.getByLabel("Foto QR resi").setInputFiles({ name: "resi.png", mimeType: "image/png", buffer: await QRCode.toBuffer(`https://contoh.test/lacak/${kode}`, { width: 700, margin: 4 }) });
  await expect(page.getByRole("button", { name: "Foto QR-nya" })).toBeHidden();
  await expect(page.getByText(kode, { exact: true }).first()).toBeVisible();
});

for (const [email, jalur] of [
  ["pemasok@cyclesale.lab", ["/kelola", "/kelola/setoran", "/kelola/setoran/impor", "/kelola/stok", "/kelola/stok/pet-bening", "/kelola/pesanan", "/kelola/kirim", "/kelola/nasabah", "/kelola/laporan"]],
  ["pengepul@cyclesale.lab", ["/beli", "/beli/rekomendasi", "/beli/pesanan", "/beli/terima", "/beli/asal", "/beli/jual-lagi", "/beli/jual-lagi/stok"]],
  ["dlh@cyclesale.lab", ["/daerah", "/daerah/aliran", "/daerah/pemasok", "/daerah/selisih", "/daerah/laporan"]],
  ["admin@cyclesale.lab", ["/admin", "/admin/perangkat", "/admin/uji", "/admin/aturan", "/admin/audit"]],
] as const) {
  test(`Halaman ${email.split("@")[0]} terbuka rapi`, async ({ page }) => {
    const galat = jaga(page);
    await masuk(page, email, jalur[0]);
    for (const j of jalur) {
      const r = await page.goto(j);
      expect(r?.status(), j).toBe(200);
      await expect(page.locator("h1"), j).toHaveCount(1);
      await takMelebar(page);
    }
    expect(galat).toEqual([]);
  });
}

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Layar kasir di unit uji BS-UJI-01 dengan timbangan simulator SIM-BS1, sehingga barang yang terbentuk
 * bertanda uji dan tidak tampil di pasar maupun rekap pilot.
 * Prasyarat: basis data sudah di-seed (akun uji-operator@neraca.lab dan kunci stasiun tersedia).
 */
const STATION = "SIM-BS1";
const EMAIL = "uji-operator@neraca.lab";
const PASSWORD = process.env.SEED_PASSWORD ?? "";
if (!PASSWORD) throw new Error("SEED_PASSWORD belum diisi di .env (sama dengan yang dipakai saat seed).");
const PHOTO = path.resolve("public/foto/barang/kardus-1.webp");

function stationKey(): string {
  const file = path.resolve(process.env.STATION_KEYS_FILE || "tools/.station-keys.json");
  if (!existsSync(file)) throw new Error(`Kunci stasiun tidak ditemukan di ${file}; jalankan "npm run db:seed" dulu.`);
  const key = JSON.parse(readFileSync(file, "utf8"))[STATION];
  if (!key) throw new Error(`Kunci untuk ${STATION} tidak ada di ${file}`);
  return key;
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Kata sandi").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/kasir$/);
}

const kgText = (g: number) => (g / 1000).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function pushReading(request: import("@playwright/test").APIRequestContext, seq: number, weightG: number) {
  return request.post("/api/v1/devices/readings", {
    headers: { Authorization: `Bearer ${stationKey()}` },
    data: { station_id: STATION, seq, weight_g: weightG, stable: true, measured_at: new Date().toISOString(), fw: "e2e" },
  });
}

test("kasir: berat dari timbangan, foto, pilih jenis, lalu barang masuk toko", async ({ page, request }) => {
  await login(page);
  await expect(page.getByRole("heading", { name: "Timbang barang" })).toBeVisible();
  const submit = page.getByRole("button", { name: "Tunggu berat stabil" });
  await expect(submit).toBeDisabled();

  // Timbangan simulator mengirim satu bacaan stabil lewat API perangkat; layar kasir menampilkannya sendiri.
  const weightG = 6_000 + Math.floor(Math.random() * 4_000);
  const seq = Math.floor(Date.now() / 1000);
  const res = await pushReading(request, seq, weightG);
  expect(res.status(), await res.text()).toBe(201);
  await expect(page.getByText(`Bacaan #${seq},`)).toBeVisible();
  await expect(page.locator("main")).toContainText(kgText(weightG));
  // Satu-satunya kolom isian adalah harga; berat tidak dapat diketik.
  await expect(page.locator("main input:not([type=hidden]):not([type=file])")).toHaveCount(1);
  await expect(page.locator("main input#harga")).toHaveCount(1);

  await expect(page.getByRole("button", { name: "Ambil foto dulu" })).toBeDisabled();
  await page.setInputFiles("#foto-barang", PHOTO);
  await expect(page.getByText(/Kamera/).first()).toBeVisible();
  await expect(page.getByText("Ulang")).toBeVisible();

  await page.getByRole("button", { name: /Kardus & kertas/ }).click();
  await expect(page.locator("input#harga")).not.toHaveValue("");
  await page.getByRole("button", { name: "Masukkan ke toko" }).click();

  const added = page.getByText(/NRC-B-[0-9A-Z]{6} sudah tampil di toko/);
  await expect(added).toBeVisible();
  const code = (await added.textContent())!.match(/NRC-B-[0-9A-Z]{6}/)![0];
  // Bacaan yang sudah dipakai hilang dari layar; kasir menunggu karung berikutnya.
  await expect(page.getByRole("button", { name: "Tunggu berat stabil" })).toBeVisible();

  await page.goto("/kasir/stok");
  await expect(page.getByText(code)).toBeVisible();
});

test("kiriman ulang bacaan dengan seq yang sama dicatat sekali (idempoten)", async ({ request }) => {
  const seq = Math.floor(Date.now() / 1000) + 1;
  expect((await pushReading(request, seq, 4_321)).status()).toBe(201);
  // Kiriman ulang dengan seq yang sama (mis. ESP32 mengulang setelah koneksi putus) dicatat sebagai duplikat.
  const again = await pushReading(request, seq, 4_321);
  expect(again.status()).toBe(200);
  expect((await again.json()).duplicate).toBe(true);
});

test("tamu bisa melihat beranda, pasar, peta, dan barang, tetapi keranjang perlu masuk", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /beratnya sudah terbukti/ })).toBeVisible();
  await page.getByRole("link", { name: "Buka pasar" }).first().click();
  await expect(page).toHaveURL(/\/pasar$/);
  await expect(page.getByRole("heading", { name: "Mau beli material apa hari ini?" })).toBeVisible();
  await page.goto("/peta");
  await expect(page.getByRole("heading", { name: /Sampah terpilah siap dijual/ })).toBeVisible();
  await page.goto("/cari");
  await expect(page.getByText(/karung/).first()).toBeVisible();
  await page.locator('a[href^="/barang/"]').first().click();
  await expect(page.getByRole("link", { name: /^Masuk untuk (membeli|beli)$/ }).filter({ visible: true }).first()).toBeVisible();
  await page.goto("/keranjang");
  await expect(page).toHaveURL(/\/login/);
});

test("operator tidak dapat membuka halaman pengaturan", async ({ page }) => {
  await login(page);
  await page.goto("/dasbor/pengaturan");
  await expect(page).not.toHaveURL(/\/dasbor\/pengaturan/);
});

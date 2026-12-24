import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env")) loadEnvFile(".env");

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3000";

/**
 * Tes halaman di peramban sungguhan, tampilan HP dan laptop. Hanya melihat, tidak mengubah data.
 * Memakai server yang sedang berjalan bila ada; bila tidak, menyalakan `npm run dev`. Butuh data contoh dari `npm run db:seed`.
 * Peramban: Chromium bawaan Playwright (`npx playwright install chromium`), atau yang sudah terpasang
 * lewat PW_CHANNEL, misalnya PW_CHANNEL=msedge di Windows.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: BASE_URL, locale: "id-ID", timezoneId: "Asia/Jakarta", trace: "retain-on-failure", screenshot: "only-on-failure", channel: process.env.PW_CHANNEL || undefined },
  projects: [
    { name: "hp", use: { ...devices["Pixel 7"], channel: process.env.PW_CHANNEL || undefined } },
    { name: "laptop", use: { viewport: { width: 1366, height: 768 } } },
  ],
  webServer: { command: "npm run dev", url: `${BASE_URL}/masuk`, reuseExistingServer: true, timeout: 180_000 },
});

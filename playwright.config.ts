import { defineConfig, devices } from "@playwright/test";
import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";

if (existsSync(".env")) loadEnvFile(".env");

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3000";

/**
 * Tes ujung ke ujung kasir dan pasar di tampilan ponsel.
 * Memakai server yang sedang berjalan bila ada; bila tidak, menyalakan `npm run dev`.
 * Browser: Chromium bawaan Playwright (`npx playwright install chromium`), atau browser yang
 * sudah terpasang lewat PW_CHANNEL, mis. `PW_CHANNEL=msedge` di Windows atau `PW_CHANNEL=chrome`.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "ponsel",
      use: { ...devices["Pixel 7"], channel: process.env.PW_CHANNEL || undefined },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: `${BASE_URL}/login`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});

import { defineConfig } from "vitest/config";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";

// Tes integrasi membaca DATABASE_URL dari .env yang sama dengan aplikasi.
if (existsSync(".env")) loadEnvFile(".env");

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/db/**/*.test.ts"],
    // Tes basis data berbagi satu koneksi dan kunci advisory; jalankan berurutan.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});

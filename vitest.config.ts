import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) loadEnvFile(".env");

/** Tes basis data mengosongkan tabelnya, jadi selalu memakai basis data terpisah berakhiran _test. */
function testDatabase() {
  const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || "postgresql://neraca:neraca@localhost:5433/cyclesale");
  if (!url.pathname.endsWith("_test")) url.pathname += "_test";
  return url.toString();
}
const DATABASE_URL = testDatabase();
process.env.DATABASE_URL = DATABASE_URL;

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/db/**/*.test.ts"],
    globalSetup: ["tests/siapkan-db.ts"],
    setupFiles: ["tests/siapkan.ts"],
    // Tidak ada tes yang memanggil layanan luar: kunci Gemini sengaja dikosongkan.
    env: { DATABASE_URL, GEMINI_API_KEY: "", AUTH_SECRET: "rahasia-khusus-tes", PHOTO_DIR: path.join(tmpdir(), "cyclesale-tes-foto") },
    // Tes basis data berbagi satu basis data, jadi dijalankan berurutan.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});

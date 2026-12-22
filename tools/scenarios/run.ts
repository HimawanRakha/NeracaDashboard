/**
 * Menjalankan skenario Pusat uji dari baris perintah, tanpa antarmuka. Hasilnya tersimpan sebagai
 * TestRun yang sama dengan yang dibuka dari dasbor, lalu tabel Lampirannya ditulis ke folder out/.
 *
 *   npm run scenario -- CHAIN_TRACE
 *   npm run scenario -- ANOMALY_DETECTION --controlBatches 5
 *   npm run scenario -- DOUBLE_CLAIM --pairs 5
 *   npm run scenario -- MATCHING
 *   npm run scenario -- all
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TestKind } from "@prisma/client";
import { prisma } from "../../lib/db";
import { openRun, finishRun } from "../../lib/testing/runs";
import { executeRun } from "../../lib/testing/scenarios";
import { exportTable } from "../../lib/testing/export";

const AUTO: TestKind[] = ["CHAIN_TRACE", "ANOMALY_DETECTION", "DOUBLE_CLAIM", "MATCHING"];

async function runOne(kind: TestKind, config: Record<string, unknown>) {
  const tester = await prisma.user.findFirst({ where: { role: "TESTER" } });
  if (!tester) throw new Error("Akun TESTER belum ada; jalankan npm run db:seed");
  const actor = { type: "USER" as const, id: tester.id };
  const run = await openRun({ kind, config, userId: tester.id, actor, title: undefined });
  console.log(`▶ ${run.code} (${kind}) …`);
  const r = await executeRun(run, tester.id, actor);
  const done = await finishRun(run.id, actor);
  const records = await prisma.testRecord.findMany({ where: { runId: run.id }, orderBy: { seq: "asc" } });
  const dir = path.resolve("out");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${done.code}.csv`);
  writeFileSync(file, exportTable(done, records));
  console.log(`  ${r.records} baris dalam ${(r.durationMs / 1000).toFixed(1)} detik`);
  console.log(`  ringkasan: ${JSON.stringify(done.summary)}`);
  console.log(`  tabel: ${path.relative(process.cwd(), file)}`);
}

async function main() {
  const [kindArg, ...rest] = process.argv.slice(2);
  if (!kindArg) {
    console.log(`Pakai: npm run scenario -- <${AUTO.join("|")}|all> [--kunci nilai]`);
    process.exit(1);
  }
  const config: Record<string, unknown> = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (rest[i]?.startsWith("--")) config[rest[i].slice(2)] = Number.isNaN(Number(rest[i + 1])) ? rest[i + 1] : Number(rest[i + 1]);
  }
  const kinds = kindArg === "all" ? AUTO : [kindArg.toUpperCase() as TestKind];
  for (const k of kinds) await runOne(k, config);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

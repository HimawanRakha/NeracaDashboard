import type { TestKind } from "@prisma/client";
import { prisma, Prisma, txTimeout, type Tx } from "./db";
import { AuditBuffer, verifyAuditChain, withTx } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { randomCode } from "./codes";
import { createDepositTx } from "./deposits";
import { Errors } from "./errors";
import { gapText, rupiah } from "./format";
import { DISTRICTS, REGION } from "./geo";
import { offers, toCandidate } from "./market";
import { MATERIALS, material } from "./materials";
import { approveOrderTx, createOrdersTx } from "./orders";
import { nearestFirst, recommend } from "./recommend";
import { cleanPctOf, totalOf, type Counts } from "./quality/counts";
import { activeRules, tierFor } from "./rules";
import { receiveShipmentTx, sendShipmentTx } from "./shipments";
import { balanceIssues, stockOut } from "./stock";

/**
 * Pusat uji. Semua uji memakai fungsi aplikasi yang sebenarnya; yang menulis data dijalankan di
 * dalam transaksi yang selalu dibatalkan, jadi tidak meninggalkan bekas.
 */
export type Case = { label: string; expected: unknown; actual: unknown; pass: boolean };
export type TestOutcome = { cases: Case[]; summary: Record<string, unknown>; passed: boolean };

class Rollback extends Error {
  constructor(readonly value: unknown) {
    super("dibatalkan setelah uji");
  }
}
/** Menjalankan fungsi di transaksi yang selalu dibatalkan. */
async function dryRun<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    await prisma.$transaction(async (tx) => { throw new Rollback(await fn(tx)); }, { timeout: txTimeout(60_000), maxWait: txTimeout(15_000) });
  } catch (e) {
    if (e instanceof Rollback) return e.value as T;
    throw e;
  }
  throw new Error("transaksi uji tidak dibatalkan");
}
/** Percobaan yang harus ditolak. */
async function mustFail(label: string, fn: (tx: Tx) => Promise<unknown>): Promise<Case> {
  try {
    await dryRun(fn);
    return { label, expected: "ditolak", actual: "diterima", pass: false };
  } catch (e) {
    const m = (e as Error).message;
    const reason = m.match(/(hanya boleh ditambah|tidak dapat diubah|tidak boleh dihapus|check constraint|tinggal|tidak cukup|sudah dipakai|melebihi)/i)?.[0];
    return { label, expected: "ditolak", actual: reason ? `ditolak (${reason})` : `galat lain: ${m.slice(0, 120)}`, pass: Boolean(reason) };
  }
}

const TESTER = { id: "uji", name: "Penguji", email: "", role: "ADMIN" as const, unitId: null } satisfies SessionUser;

async function testUnits(tx: Tx) {
  const base = { region: REGION, district: "Genteng", address: "Unit uji", lat: -7.26, lng: 112.74, status: "AKTIF" as const, isSample: true };
  const mark = randomCode("UJI");
  const seller = await tx.unit.create({ data: { ...base, code: `${mark}-A`, type: "BANK_SAMPAH", name: "Pemasok uji", stocks: { create: MATERIALS.map((m) => ({ materialCode: m.code, listed: true, sellPriceRp: m.refPriceRp, minOrderG: 1000 })) } } });
  const buyer = await tx.unit.create({ data: { ...base, code: `${mark}-B`, type: "RECYCLER", name: "Pembeli uji" } });
  return { seller, buyer };
}

async function neracaStok(): Promise<TestOutcome> {
  const cases: Case[] = [];
  const issues = await prisma.$transaction((tx) => balanceIssues(tx));
  const rows = await prisma.stock.count();
  cases.push({ label: `Saldo ${rows} baris stok sama dengan buku besarnya`, expected: "0 selisih", actual: `${issues.length} selisih`, pass: issues.length === 0 });
  const [neg] = await prisma.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "StockMove" WHERE "balanceG" < 0`;
  cases.push({ label: "Tidak pernah ada saldo negatif sepanjang riwayat", expected: 0, actual: neg.n, pass: neg.n === 0 });
  const chain = await verifyAuditChain();
  cases.push({ label: `Rantai ${chain.count} jejak perubahan utuh`, expected: "utuh", actual: chain.ok ? "utuh" : `putus di ${chain.brokenAtId}`, pass: chain.ok });

  // Urutan acak setoran, jual, dan opname; neraca diperiksa di setiap langkah.
  const steps = await dryRun(async (tx) => {
    const { seller } = await testUnits(tx);
    let expected = 0, broken = 0, refused = 0;
    const N = 60;
    for (let i = 0; i < N; i++) {
      const g = 500 + Math.floor(Math.random() * 40_000);
      if (i % 3 !== 2) {
        await createDepositTx(tx, new AuditBuffer(), TESTER, seller.id, { source: "NASABAH", payMode: "TANPA", lines: [{ materialCode: "PET_BENING", weight: { weightG: g } }] }, { maxAgeSec: 60 });
        expected += g;
      } else if (g * 3 <= expected) {
        await stockOut(tx, { unitId: seller.id, materialCode: "PET_BENING", grams: g * 3, weightSource: "DIKETIK", kind: "OPNAME", meta: { refType: "OPNAME", refId: "uji", actorId: "uji" } });
        expected -= g * 3;
      } else refused++;
      const s = await tx.stock.findUniqueOrThrow({ where: { unitId_materialCode: { unitId: seller.id, materialCode: "PET_BENING" } } });
      if (s.stockG !== expected || s.stockG < 0) broken++;
    }
    const left = (await balanceIssues(tx)).filter((x) => x.unitId === seller.id).length;
    return { N, broken: broken + left, refused };
  });
  cases.push({ label: `${steps.N} transaksi acak: stok selalu = masuk dikurangi keluar`, expected: "0 meleset", actual: `${steps.broken} meleset`, pass: steps.broken === 0 });

  const any = await prisma.stock.findFirst({ where: { stockG: { gt: 0 } } });
  if (any) {
    cases.push(await mustFail("Menjual lebih dari stok yang tercatat", (tx) => stockOut(tx, { unitId: any.unitId, materialCode: any.materialCode, grams: any.stockG + 1, weightSource: "DIKETIK", kind: "KIRIM", meta: { refType: "SHIPMENT", refId: "uji", actorId: "uji" } })));
    cases.push(await mustFail("Mengubah stok menjadi negatif langsung di basis data", (tx) => tx.$executeRaw`UPDATE "Stock" SET "stockG" = -1, "reservedG" = 0 WHERE id = ${any.id}`));
  }
  const mv = await prisma.stockMove.findFirst();
  if (mv) cases.push(await mustFail("Mengubah catatan stok yang sudah tersimpan", (tx) => tx.$executeRaw`UPDATE "StockMove" SET "deltaG" = 1 WHERE id = ${mv.id}`));
  const dep = await prisma.deposit.findFirst();
  if (dep) cases.push(await mustFail("Menghapus setoran", (tx) => tx.$executeRaw`DELETE FROM "Deposit" WHERE id = ${dep.id}`));
  const it = await prisma.shipmentItem.findFirst({ where: { receivedG: { not: null } } });
  if (it) cases.push(await mustFail("Mengubah berat pada resi yang sudah diterima", (tx) => tx.$executeRaw`UPDATE "ShipmentItem" SET "receivedG" = 1 WHERE id = ${it.id}`));
  const rd = await prisma.reading.findFirst({ where: { usedBy: { not: null } } });
  if (rd) cases.push(await mustFail("Memakai satu angka timbangan dua kali", (tx) => tx.$executeRaw`UPDATE "Reading" SET "usedBy" = ${rd.usedBy === "UJI" ? "OPNAME" : "UJI"}::"UsedBy" WHERE id = ${rd.id}`));
  return { cases, summary: { barisStok: rows, transaksiAcak: steps.N, jejak: chain.count }, passed: cases.every((c) => c.pass) };
}

async function selisihResi(): Promise<TestOutcome> {
  const tol = new Map((await prisma.material.findMany()).map((m) => [m.code, m.toleranceBp]));
  const cases = await dryRun(async (tx) => {
    const { seller, buyer } = await testUnits(tx);
    const out: Case[] = [];
    const audit = new AuditBuffer();
    await createDepositTx(tx, audit, TESTER, seller.id, { source: "NASABAH", payMode: "TANPA", lines: MATERIALS.map((m) => ({ materialCode: m.code, weight: { weightG: 3_000_000 } })) }, { maxAgeSec: 60 });
    for (const m of MATERIALS) {
      const limit = tol.get(m.code) ?? m.toleranceBp;
      for (const [bp, expected] of [[0, false], [-limit, false], [-(limit + 10), true], [limit + 10, true], [-(limit * 3), true]] as const) {
        const g = 100_000;
        const [o] = await createOrdersTx(tx, audit, { ...TESTER, unitId: buyer.id }, buyer.id, [{ sellerId: seller.id, materialCode: m.code, weightG: g }], { serviceFeeBp: 100 });
        const { code } = await approveOrderTx(tx, audit, TESTER, seller.id, o.id);
        await sendShipmentTx(tx, audit, TESTER, seller.id, code, { items: [{ materialCode: m.code, weight: { weightG: g } }] }, 60);
        const r = await receiveShipmentTx(tx, audit, TESTER, buyer.id, code, { items: [{ materialCode: m.code, weight: { weightG: g + (g * bp) / 10_000 } }] }, 60);
        const flags = await tx.flag.count({ where: { shipmentItem: { shipment: { code } } } });
        const flagged = r.items[0].flagged && flags === 1;
        const quiet = !r.items[0].flagged && flags === 0;
        out.push({ label: `${m.short}, selisih ${gapText(bp)} (batas ${gapText(limit).replace("+", "")})`, expected: expected ? "ditandai" : "aman", actual: flagged ? "ditandai" : quiet ? "aman" : "tidak konsisten", pass: expected ? flagged : quiet });
      }
    }
    return out;
  });
  return { cases, summary: { kiriman: cases.length, ditandai: cases.filter((c) => c.actual === "ditandai").length }, passed: cases.every((c) => c.pass) };
}

async function rekomendasi(): Promise<TestOutcome> {
  const rules = await activeRules();
  const all = await offers();
  const cases: Case[] = [];
  let state = 7;
  const rnd = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const save: number[] = [];
  for (let i = 0; cases.length < 30 && i < 90; i++) {
    const m = MATERIALS[i % MATERIALS.length];
    const cand = all.filter((o) => o.materialCode === m.code).map(toCandidate);
    const total = cand.reduce((a, c) => a + c.freeG, 0);
    const needG = Math.round((total * (0.12 + rnd() * 0.4)) / 10_000) * 10_000;
    if (needG < 30_000) continue;
    const d = DISTRICTS[Math.floor(rnd() * DISTRICTS.length)];
    const need = { needG, origin: { lat: d.lat, lng: d.lng } };
    const best = recommend(cand, need, rules).plans[0];
    const manual = nearestFirst(cand, need, rules);
    if (!best?.complete || !manual?.complete || manual.stops.length > rules.maxStops) continue;
    const s = 1 - best.totalRp / manual.totalRp;
    save.push(s);
    cases.push({ label: `${m.short} ${needG / 1000} kg ke gudang di ${d.name}`, expected: `≤ ${rupiah(manual.totalRp)} (pilih terdekat dulu)`, actual: `${rupiah(best.totalRp)} dari ${best.stops.length} pemasok`, pass: best.totalRp <= manual.totalRp + 1 });
  }
  const avg = save.length ? save.reduce((a, b) => a + b, 0) / save.length : 0;
  return { cases, summary: { kebutuhan: cases.length, hematRata: Math.round(avg * 1000) / 10, hematTerbesar: save.length ? Math.round(Math.max(...save) * 1000) / 10 : 0 }, passed: cases.length > 0 && cases.every((c) => c.pass) };
}

const json = (x: unknown) => JSON.parse(JSON.stringify(x)) as Prisma.InputJsonValue;

/** Uji otomatis: dijalankan langsung sampai selesai. */
export async function runTest(user: SessionUser, kind: "NERACA_STOK" | "SELISIH_RESI" | "REKOMENDASI") {
  const startedAt = new Date();
  const r = await (kind === "NERACA_STOK" ? neracaStok() : kind === "SELISIH_RESI" ? selisihResi() : rekomendasi());
  return withTx(async (tx, audit) => {
    const run = await tx.testRun.create({ data: { code: randomCode("UJI"), kind, startedAt, actorId: user.id } });
    await tx.testRecord.createMany({ data: r.cases.map((c, i) => ({ runId: run.id, seq: i + 1, label: c.label, expected: json(c.expected), actual: json(c.actual), pass: c.pass })) });
    const done = await tx.testRun.update({ where: { id: run.id }, data: { state: "SELESAI", endedAt: new Date(), passed: r.passed, summary: json({ ...r.summary, lolos: r.cases.filter((c) => c.pass).length, total: r.cases.length }) } });
    audit.push({ actor: userActor(user), action: "uji.selesai", objectType: "TEST_RUN", objectId: run.id, after: { kind, passed: r.passed } });
    return done;
  });
}

// ---------- uji dengan alat dan orang ----------

/** Batas galat timbangan: 0,5% dari beban atau 20 gram, mana yang lebih besar. */
export const CALIBRATION_LIMIT = { bp: 50, minG: 20 };
export const AI_ACCURACY_MIN = 0.8;

export async function startManualTest(user: SessionUser, kind: Extract<TestKind, "KALIBRASI_TIMBANGAN" | "AKURASI_AI">, stationId?: string | null) {
  if (kind === "KALIBRASI_TIMBANGAN" && !(stationId && (await prisma.station.findUnique({ where: { id: stationId } })))) throw Errors.invalid("Pilih timbangan yang akan diuji");
  const open = await prisma.testRun.findFirst({ where: { kind, state: "BERJALAN", ...(stationId ? { stationId } : {}) } });
  return open ?? prisma.testRun.create({ data: { code: randomCode("UJI"), kind, stationId: stationId ?? null, actorId: user.id } });
}

async function openRun(tx: Tx, id: string, kind: TestKind) {
  await tx.$queryRaw`SELECT id FROM "TestRun" WHERE id = ${id} FOR UPDATE`;
  const run = await tx.testRun.findUnique({ where: { id }, include: { _count: { select: { records: true } } } });
  if (!run || run.kind !== kind) throw Errors.notFound("Uji");
  if (run.state !== "BERJALAN") throw Errors.conflict("UJI_SELESAI", "Uji ini sudah selesai");
  return run;
}

/** Satu beban acuan: angka timbangan terbaru dibandingkan dengan berat yang sebenarnya. */
export async function addCalibration(id: string, loadG: number) {
  const rules = await activeRules();
  return prisma.$transaction(async (tx) => {
    const run = await openRun(tx, id, "KALIBRASI_TIMBANGAN");
    const r = await tx.reading.findFirst({ where: { stationId: run.stationId!, kind: "BERAT", stable: true, usedBy: null, receivedAt: { gte: new Date(Date.now() - rules.readingFreshSec * 1000) } }, orderBy: { id: "desc" } });
    if (!r) throw Errors.conflict("BELUM_ADA_ANGKA", "Belum ada angka baru dari timbangan. Letakkan beban lalu tunggu angkanya diam.");
    await tx.reading.update({ where: { id: r.id }, data: { usedBy: "UJI", usedAt: new Date() } });
    const err = r.value - loadG;
    const limit = Math.max(CALIBRATION_LIMIT.minG, Math.round((loadG * CALIBRATION_LIMIT.bp) / 10_000));
    return tx.testRecord.create({ data: { runId: id, seq: run._count.records + 1, label: `Beban ${loadG} g`, expected: { loadG, limitG: limit }, actual: { valueG: r.value, errorG: err }, pass: Math.abs(err) <= limit } });
  });
}

/** Hasil pilah manual satu sampel, dibandingkan dengan jawaban AI untuk sampel yang sama. */
export async function addAccuracy(id: string, checkId: string, counts: Counts) {
  const rules = await activeRules();
  if (!totalOf(counts)) throw Errors.unprocessable("HITUNGAN_KOSONG", "Isi jumlah barang di tiap tumpukan dulu");
  const manualCleanPct = cleanPctOf(counts);
  return prisma.$transaction(async (tx) => {
    const run = await openRun(tx, id, "AKURASI_AI");
    const c = await tx.qualityCheck.findUnique({ where: { id: checkId }, include: { unit: { select: { name: true } } } });
    const ai = c?.aiResult as { cleanPct?: number; counts?: Counts } | null;
    if (!c || !ai || ai.cleanPct === undefined) throw Errors.unprocessable("TANPA_AI", "Sampel ini tidak punya jawaban AI untuk dibandingkan");
    if (await tx.testRecord.findFirst({ where: { runId: id, expected: { path: ["checkId"], equals: checkId } } })) throw Errors.conflict("SUDAH_DIUJI", "Sampel ini sudah masuk uji ini");
    const tier = tierFor(manualCleanPct, rules), aiTier = tierFor(ai.cleanPct, rules);
    return tx.testRecord.create({ data: { runId: id, seq: run._count.records + 1, label: `${material(c.materialCode).short}, ${c.unit.name}`, expected: { checkId, cleanPct: manualCleanPct, tier, counts }, actual: { cleanPct: ai.cleanPct, tier: aiTier, engine: c.engine, counts: ai.counts ?? null }, pass: tier === aiTier } });
  });
}

/** Sampel yang punya jawaban AI dan belum dibandingkan pada uji ini. */
export async function accuracyCandidates(id: string) {
  const used = await prisma.testRecord.findMany({ where: { runId: id }, select: { expected: true } });
  const skip = used.map((r) => (r.expected as { checkId?: string } | null)?.checkId).filter((x): x is string => Boolean(x));
  const rows = await prisma.qualityCheck.findMany({ where: { status: "SELESAI", aiResult: { not: Prisma.DbNull }, photos: { some: {} }, id: { notIn: skip } }, orderBy: { finishedAt: "desc" }, take: 24, include: { unit: { select: { name: true } }, photos: { select: { id: true }, orderBy: { at: "asc" } } } });
  return rows.map((c) => ({ id: c.id, code: c.materialCode, unit: c.unit.name, at: c.finishedAt ?? c.startedAt, photos: c.photos.map((p) => p.id) }));
}

export async function finishManualTest(user: SessionUser, id: string) {
  return withTx(async (tx, audit) => {
    const run = await tx.testRun.findUnique({ where: { id }, include: { records: true } });
    if (!run || run.state !== "BERJALAN") throw Errors.conflict("UJI_SELESAI", "Uji ini sudah selesai");
    const min = run.kind === "KALIBRASI_TIMBANGAN" ? 3 : 10;
    if (run.records.length < min) throw Errors.unprocessable("DATA_KURANG", `Butuh minimal ${min} data sebelum uji ini bisa diselesaikan`);
    const ok = run.records.filter((r) => r.pass).length;
    let passed: boolean, summary: Record<string, unknown>;
    if (run.kind === "KALIBRASI_TIMBANGAN") {
      const errs = run.records.map((r) => { const e = r.expected as { loadG: number }, a = r.actual as { errorG: number }; return (Math.abs(a.errorG) / e.loadG) * 100; });
      passed = ok === run.records.length;
      summary = { lolos: ok, total: run.records.length, galatRataPersen: Math.round((errs.reduce((a, b) => a + b, 0) / errs.length) * 100) / 100, galatTerbesarPersen: Math.round(Math.max(...errs) * 100) / 100 };
      if (passed && run.stationId) await tx.station.update({ where: { id: run.stationId }, data: { calibratedAt: new Date() } });
    } else {
      const diff = run.records.map((r) => Math.abs((r.expected as { cleanPct: number }).cleanPct - (r.actual as { cleanPct: number }).cleanPct));
      passed = ok / run.records.length >= AI_ACCURACY_MIN;
      summary = { lolos: ok, total: run.records.length, tingkatTepatPersen: Math.round((ok / run.records.length) * 100), selisihRataPoin: Math.round((diff.reduce((a, b) => a + b, 0) / diff.length) * 10) / 10 };
    }
    const done = await tx.testRun.update({ where: { id }, data: { state: "SELESAI", endedAt: new Date(), passed, summary: json(summary) } });
    audit.push({ actor: userActor(user), action: "uji.selesai", objectType: "TEST_RUN", objectId: id, after: { kind: run.kind, passed } });
    return done;
  });
}

export async function testOverview() {
  const runs = await prisma.testRun.findMany({ orderBy: { startedAt: "desc" }, take: 40, include: { station: { select: { name: true } }, _count: { select: { records: true } } } });
  return runs.map((r) => ({ id: r.id, code: r.code, kind: r.kind, state: r.state, passed: r.passed, startedAt: r.startedAt, endedAt: r.endedAt, station: r.station?.name ?? null, summary: r.summary as Record<string, number | string> | null, records: r._count.records }));
}
export type TestOverview = Awaited<ReturnType<typeof testOverview>>[number];

export async function testDetail(id: string) {
  const r = await prisma.testRun.findUnique({ where: { id }, include: { station: { select: { id: true, name: true } }, records: { orderBy: { seq: "asc" } } } });
  if (!r) return null;
  return { id: r.id, code: r.code, kind: r.kind, state: r.state, passed: r.passed, startedAt: r.startedAt, endedAt: r.endedAt, station: r.station, summary: r.summary as Record<string, number | string> | null, records: r.records.map((x) => ({ seq: x.seq, label: x.label, expected: x.expected, actual: x.actual, pass: x.pass })) };
}
export type TestDetail = NonNullable<Awaited<ReturnType<typeof testDetail>>>;

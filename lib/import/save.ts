/** Menyimpan setoran dari berkas aplikasi lain ke stok, tanpa menghitung baris yang sama dua kali. */
import { createHash } from "node:crypto";
import { z } from "zod";
import { withTx } from "../audit";
import { userActor, type SessionUser } from "../auth";
import { prisma, type Tx } from "../db";
import { AppError, Errors } from "../errors";
import { MATERIAL_CODES, type MaterialCode } from "../materials";
import { fillPreorders } from "../orders";
import { dayKey } from "../period";
import { stockInMany, stockVoidMany } from "../stock";
import { uniqueCode } from "../unique-code";
import { MAX_AGE_DAYS, MAX_ROWS } from "./match";

const DAY = 86_400_000;
/** Lama impor masih bisa dibatalkan, sama dengan setoran biasa. */
const VOID_DAYS = 7;

export const importSchema = z.object({
  label: z.string().trim().min(1).max(80),
  rows: z
    .array(z.object({
      d: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => d <= dayKey(new Date()) && d >= dayKey(new Date(Date.now() - (MAX_AGE_DAYS + 1) * DAY)), "Tanggal setoran harus dalam satu tahun terakhir"),
      c: z.enum(MATERIAL_CODES),
      g: z.number().int().min(1).max(5_000_000),
      r: z.string().max(12),
    }))
    .min(1, "Tidak ada baris yang bisa dimasukkan")
    .max(MAX_ROWS, `Paling banyak ${MAX_ROWS.toLocaleString("id-ID")} baris sekali impor. Pisahkan berkasnya per bulan.`),
});
export type ImportInput = z.infer<typeof importSchema>;
type Row = ImportInput["rows"][number];

/** Baris kembar dalam satu berkas (dua nasabah setor sama persis) dibedakan lewat urutannya. */
function keyed(rows: Row[]): (Row & { key: string })[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const base = `${r.d}|${r.g}|${r.r}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { ...r, key: createHash("sha256").update(`${base}|${n}`).digest("hex").slice(0, 32) };
  });
}

/** Memilah baris: yang baru, yang sudah pernah masuk, dan yang sudah ikut tertimbang pada opname terakhir. */
async function sortRows(tx: Tx, unitId: string, rows: Row[]) {
  const all = keyed(rows);
  const known = new Set((await tx.importKey.findMany({ where: { unitId, key: { in: all.map((r) => r.key) } }, select: { key: true } })).map((k) => k.key));
  const weighed = new Map((await tx.opname.groupBy({ by: ["materialCode"], where: { unitId }, _max: { at: true } })).map((o) => [o.materialCode, dayKey(o._max.at!)]));
  const fresh: typeof all = [];
  let repeated = 0, counted = 0;
  for (const r of all) {
    if (known.has(r.key)) repeated++;
    else if (r.d <= (weighed.get(r.c) ?? "")) counted++;
    else fresh.push(r);
  }
  const byMaterial = new Map<MaterialCode, number>();
  for (const r of fresh) byMaterial.set(r.c, (byMaterial.get(r.c) ?? 0) + r.g);
  return { fresh, repeated, counted, totalG: fresh.reduce((a, r) => a + r.g, 0), byMaterial };
}
export type ImportPreview = { rows: number; repeated: number; counted: number; totalG: number; materials: { code: MaterialCode; grams: number }[] };
const preview = (s: Awaited<ReturnType<typeof sortRows>>): ImportPreview => ({ rows: s.fresh.length, repeated: s.repeated, counted: s.counted, totalG: s.totalG, materials: [...s.byMaterial].map(([code, grams]) => ({ code, grams })).sort((a, b) => b.grams - a.grams) });

/** Menghitung hasilnya tanpa menyimpan apa pun. */
export const previewImport = async (unitId: string, input: ImportInput) => preview(await prisma.$transaction((tx) => sortRows(tx, unitId, input.rows)));

export async function importDeposits(user: SessionUser, unitId: string, input: ImportInput) {
  return withTx(async (tx, audit) => {
    // Dua tab yang menekan simpan bersamaan harus bergantian.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`impor:${unitId}`}))`;
    const { type } = await tx.unit.findUniqueOrThrow({ where: { id: unitId }, select: { type: true } });
    if (type !== "BANK_SAMPAH" && type !== "TPS3R") throw new AppError(422, "SUMBER_TIDAK_COCOK", "Impor hanya untuk bank sampah dan TPS3R");
    const s = await sortRows(tx, unitId, input.rows);
    if (!s.fresh.length) throw Errors.conflict("TIDAK_ADA_BARU", "Tidak ada baris baru. Semuanya sudah pernah masuk atau sudah terhitung saat opname.");
    const code = await uniqueCode(tx, "IMP");
    const batch = await tx.importBatch.create({ data: { code, unitId, label: input.label, rows: s.fresh.length, skipped: s.repeated + s.counted, totalG: s.totalG, actorId: user.id } });
    await tx.importKey.createMany({ data: s.fresh.map((r) => ({ unitId, key: r.key, batchId: batch.id })) });

    // Satu setoran per hari, satu baris per jenis. Rincian per nasabah tetap ada di aplikasi asalnya.
    const days = new Map<string, Map<MaterialCode, number>>();
    for (const r of s.fresh) {
      const day = days.get(r.d) ?? days.set(r.d, new Map()).get(r.d)!;
      day.set(r.c, (day.get(r.c) ?? 0) + r.g);
    }
    const receipts = new Set<string>();
    while (receipts.size < days.size) receipts.add(await uniqueCode(tx, "STR"));
    const codes = [...receipts];
    const now = new Date();
    const list = [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, lines], i) => {
      const noon = new Date(`${d}T05:00:00Z`); // 12.00 WIB
      return { code: codes[i], at: noon < now ? noon : now, lines };
    });
    const deposits = await tx.deposit.createManyAndReturn({ data: list.map((x) => ({ code: x.code, unitId, source: type === "TPS3R" ? ("HASIL_PILAH" as const) : ("NASABAH" as const), payMode: "TANPA" as const, totalG: [...x.lines.values()].reduce((a, g) => a + g, 0), totalRp: 0, actorId: user.id, at: x.at, importId: batch.id })), select: { id: true, code: true } });
    const idOf = new Map(deposits.map((d) => [d.code, d.id]));
    const lines = await tx.depositLine.createManyAndReturn({ data: list.flatMap((x) => [...x.lines].map(([materialCode, weightG]) => ({ depositId: idOf.get(x.code)!, materialCode, weightG, weightSource: "DIKETIK" as const, priceRp: 0, valueRp: 0 }))), select: { id: true, depositId: true, materialCode: true, weightG: true } });
    const whole = new Map(list.map((x) => [idOf.get(x.code)!, x]));
    await stockInMany(tx, { unitId, weightSource: "DIKETIK", note: `Impor ${code}`, actorId: user.id, lines: lines.map((l) => ({ id: l.id, materialCode: l.materialCode, grams: l.weightG, depositId: l.depositId, depositCode: whole.get(l.depositId)!.code, at: whole.get(l.depositId)!.at })) });
    for (const c of s.byMaterial.keys()) await fillPreorders(tx, unitId, c);
    audit.push({ actor: userActor(user), action: "setoran.diimpor", objectType: "IMPORT", objectId: batch.id, after: { code, baris: s.fresh.length, dilewati: s.repeated + s.counted, hari: days.size, totalG: s.totalG } });
    return { id: batch.id, code, days: days.size, ...preview(s) };
  });
}
export type ImportResult = Awaited<ReturnType<typeof importDeposits>>;

export async function voidImport(user: SessionUser, unitId: string, id: string, reason: string) {
  await withTx(async (tx, audit) => {
    const b = await tx.importBatch.findUnique({ where: { id }, include: { deposits: { select: { lines: { select: { id: true } } } } } });
    if (!b || b.unitId !== unitId) throw Errors.notFound("Impor");
    if (b.voidedAt) throw Errors.conflict("SUDAH_BATAL", "Impor ini sudah dibatalkan");
    if (Date.now() - b.at.getTime() > VOID_DAYS * DAY) throw Errors.conflict("LEWAT_BATAS", `Impor lebih dari ${VOID_DAYS} hari tidak bisa dibatalkan. Pakai opname untuk mengoreksi stok.`);
    await stockVoidMany(tx, { unitId, weightSource: "DIKETIK", depositLineIds: b.deposits.flatMap((d) => d.lines.map((l) => l.id)), meta: { refType: "IMPORT", refId: b.id, refCode: b.code, note: reason, actorId: user.id } });
    const now = new Date();
    await tx.deposit.updateMany({ where: { importId: id }, data: { voidedAt: now, voidedById: user.id, voidReason: reason } });
    // Sidiknya dilepas supaya berkas yang sudah diperbaiki bisa dimasukkan lagi.
    await tx.importKey.deleteMany({ where: { batchId: id } });
    await tx.importBatch.update({ where: { id }, data: { voidedAt: now, voidReason: reason } });
    audit.push({ actor: userActor(user), action: "setoran.impor_batal", objectType: "IMPORT", objectId: id, before: { totalG: b.totalG }, after: { code: b.code, alasan: reason } });
  });
  return { ok: true };
}

export async function recentImports(unitId: string) {
  const rows = await prisma.importBatch.findMany({ where: { unitId }, orderBy: { at: "desc" }, take: 8 });
  return rows.map((b) => ({ id: b.id, code: b.code, label: b.label, rows: b.rows, totalG: b.totalG, at: b.at, voided: Boolean(b.voidedAt), canVoid: !b.voidedAt && Date.now() - b.at.getTime() < VOID_DAYS * DAY }));
}
export type RecentImport = Awaited<ReturnType<typeof recentImports>>[number];

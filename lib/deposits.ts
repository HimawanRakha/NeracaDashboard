import { z } from "zod";
import { prisma, type Tx } from "./db";
import { withTx, type AuditBuffer } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { AppError, Errors } from "./errors";
import { MATERIAL_CODES, material } from "./materials";
import { fillPreorders } from "./orders";
import { resolveWeight, weightInput } from "./readings";
import { activeRules } from "./rules";
import { applySavings } from "./savings";
import { uniqueCode } from "./unique-code";
import { stockIn, stockVoidLot } from "./stock";

export const depositSchema = z
  .object({
    source: z.enum(["NASABAH", "HASIL_PILAH", "BELI_LUAR"]),
    customerId: z.string().min(1).nullish(),
    /** Asal barang yang dibeli di luar CycleSale. Nama usaha atau wilayah, bukan nama orang. */
    sourceLabel: z.string().trim().min(3).max(60).nullish(),
    payMode: z.enum(["TABUNGAN", "TUNAI", "TANPA"]),
    lines: z.array(z.object({ materialCode: z.enum(MATERIAL_CODES), weight: weightInput, priceRp: z.number().int().min(0).max(500_000).nullish() })).min(1, "Timbang minimal satu jenis").max(20),
  })
  .superRefine((v, ctx) => {
    if (v.source === "BELI_LUAR" && !v.sourceLabel) ctx.addIssue({ code: "custom", path: ["sourceLabel"], message: "Tulis asal barangnya" });
    if (v.payMode === "TABUNGAN" && !v.customerId) ctx.addIssue({ code: "custom", path: ["customerId"], message: "Pilih nasabah untuk pembayaran ke tabungan" });
    const ids = v.lines.flatMap((l) => ("readingId" in l.weight ? [l.weight.readingId] : []));
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["lines"], message: "Satu angka timbangan hanya boleh dipakai sekali" });
  });
export type DepositInput = z.infer<typeof depositSchema>;

const ALLOWED: Record<string, DepositInput["source"][]> = { BANK_SAMPAH: ["NASABAH"], TPS3R: ["NASABAH", "HASIL_PILAH"], PENGEPUL: ["BELI_LUAR"] };

export async function createDepositTx(tx: Tx, audit: AuditBuffer, user: Pick<SessionUser, "id">, unitId: string, input: DepositInput, opts: { maxAgeSec: number; at?: Date }) {
  const unit = await tx.unit.findUniqueOrThrow({ where: { id: unitId } });
  if (!ALLOWED[unit.type]?.includes(input.source)) throw new AppError(422, "SUMBER_TIDAK_COCOK", "Jenis setoran ini tidak dipakai oleh lembaga Anda");
  if (input.customerId) {
    const c = await tx.customer.findUnique({ where: { id: input.customerId } });
    if (!c || c.unitId !== unitId) throw Errors.notFound("Nasabah");
  }
  const prices = new Map((await tx.stock.findMany({ where: { unitId }, select: { materialCode: true, buyPriceRp: true } })).map((s) => [s.materialCode, s.buyPriceRp]));
  const free = input.payMode === "TANPA" && input.source !== "BELI_LUAR";
  const lines = [];
  for (const l of input.lines) {
    const w = await resolveWeight(tx, audit, l.weight, "SETORAN", { unitId, maxAgeSec: opts.maxAgeSec, actorId: user.id });
    const priceRp = free ? 0 : (l.priceRp ?? prices.get(l.materialCode) ?? 0);
    lines.push({ materialCode: l.materialCode, ...w, priceRp, valueRp: Math.round((w.weightG * priceRp) / 1000) });
  }
  const totalG = lines.reduce((a, l) => a + l.weightG, 0);
  const totalRp = lines.reduce((a, l) => a + l.valueRp, 0);
  const code = await uniqueCode(tx, "STR");
  const at = opts.at ?? new Date();
  const dep = await tx.deposit.create({
    data: { code, unitId, source: input.source, sourceLabel: input.source === "BELI_LUAR" ? input.sourceLabel : null, customerId: input.source === "NASABAH" ? (input.customerId ?? null) : null, payMode: input.payMode, totalG, totalRp, actorId: user.id, at, lines: { create: lines } },
    include: { lines: true },
  });
  for (const line of dep.lines) {
    await stockIn(tx, { unitId, materialCode: line.materialCode, grams: line.weightG, weightSource: line.weightSource, kind: "SETORAN", depositLine: line, meta: { refType: "DEPOSIT", refId: dep.id, refCode: code, actorId: user.id, at } });
  }
  for (const code of new Set(dep.lines.map((l) => l.materialCode))) await fillPreorders(tx, unitId, code);
  let savingsRp: number | null = null;
  if (input.payMode === "TABUNGAN" && dep.customerId && totalRp > 0) savingsRp = await applySavings(tx, { customerId: dep.customerId, kind: "SETOR", deltaRp: totalRp, depositId: dep.id, actorId: user.id, at });
  return { dep, savingsRp };
}

export async function createDeposit(user: SessionUser, unitId: string, input: DepositInput) {
  const rules = await activeRules();
  const { dep, savingsRp } = await withTx(async (tx, audit) => {
    const r = await createDepositTx(tx, audit, user, unitId, input, { maxAgeSec: rules.readingHoldSec });
    audit.push({ actor: userActor(user), action: "setoran.dicatat", objectType: "DEPOSIT", objectId: r.dep.id, after: { code: r.dep.code, totalG: r.dep.totalG, totalRp: r.dep.totalRp, jenis: r.dep.lines.map((l) => ({ m: l.materialCode, g: l.weightG, sumber: l.weightSource })) } });
    return r;
  });
  return { ...(await depositView(dep.id, unitId)), savingsRp };
}

export async function voidDeposit(user: SessionUser, unitId: string, id: string, reason: string) {
  await withTx(async (tx, audit) => {
    const dep = await tx.deposit.findUnique({ where: { id }, include: { lines: true } });
    if (!dep || dep.unitId !== unitId) throw Errors.notFound("Setoran");
    if (dep.voidedAt) throw Errors.conflict("SUDAH_BATAL", "Setoran ini sudah dibatalkan");
    if (dep.importId) throw Errors.conflict("DARI_IMPOR", "Setoran ini berasal dari berkas impor. Batalkan lewat halaman Impor setoran.");
    if (Date.now() - dep.at.getTime() > 7 * 86_400_000) throw Errors.conflict("LEWAT_BATAS", "Setoran lebih dari 7 hari tidak bisa dibatalkan. Pakai opname untuk mengoreksi stok.");
    for (const l of dep.lines) await stockVoidLot(tx, { depositLineId: l.id, meta: { refType: "DEPOSIT", refId: dep.id, refCode: dep.code, note: reason, actorId: user.id } });
    if (dep.payMode === "TABUNGAN" && dep.customerId && dep.totalRp > 0) await applySavings(tx, { customerId: dep.customerId, kind: "KOREKSI", deltaRp: -dep.totalRp, depositId: dep.id, note: `Setoran ${dep.code} dibatalkan`, actorId: user.id });
    await tx.deposit.update({ where: { id }, data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason } });
    audit.push({ actor: userActor(user), action: "setoran.dibatalkan", objectType: "DEPOSIT", objectId: id, before: { totalG: dep.totalG }, after: { alasan: reason } });
  });
  return depositView(id, unitId);
}

export type DepositView = {
  id: string; code: string; at: Date; source: string; sourceLabel: string | null; customer: { id: string; number: number; name: string; savingsRp: number } | null;
  payMode: string; totalG: number; totalRp: number; voidedAt: Date | null; voidReason: string | null; importCode: string | null; unit: { name: string; address: string; phone: string | null };
  lines: { id: string; materialCode: string; name: string; weightG: number; weightSource: string; priceRp: number; valueRp: number }[];
};

export async function depositView(id: string, unitId: string): Promise<DepositView> {
  const d = await prisma.deposit.findFirst({ where: { OR: [{ id }, { code: id }], unitId }, include: { customer: true, unit: true, lines: true, batch: { select: { code: true } } } });
  if (!d) throw Errors.notFound("Setoran");
  return {
    id: d.id, code: d.code, at: d.at, source: d.source, sourceLabel: d.sourceLabel, payMode: d.payMode, totalG: d.totalG, totalRp: d.totalRp, voidedAt: d.voidedAt, voidReason: d.voidReason, importCode: d.batch?.code ?? null,
    customer: d.customer ? { id: d.customer.id, number: d.customer.number, name: d.customer.name, savingsRp: d.customer.savingsRp } : null,
    unit: { name: d.unit.name, address: d.unit.address, phone: d.unit.phone },
    lines: d.lines.map((l) => ({ id: l.id, materialCode: l.materialCode, name: material(l.materialCode).name, weightG: l.weightG, weightSource: l.weightSource, priceRp: l.priceRp, valueRp: l.valueRp })),
  };
}

export async function recentDeposits(unitId: string, take = 12) {
  const rows = await prisma.deposit.findMany({ where: { unitId }, orderBy: { at: "desc" }, take, include: { customer: { select: { name: true, number: true } }, batch: { select: { code: true } }, lines: { select: { materialCode: true, weightG: true, weightSource: true } } } });
  return rows.map((d) => ({ id: d.id, code: d.code, at: d.at, source: d.source, sourceLabel: d.sourceLabel, importCode: d.batch?.code ?? null, customer: d.customer, totalG: d.totalG, totalRp: d.totalRp, voided: Boolean(d.voidedAt), lines: d.lines }));
}
export type RecentDeposit = Awaited<ReturnType<typeof recentDeposits>>[number];

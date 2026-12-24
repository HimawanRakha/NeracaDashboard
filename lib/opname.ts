import { z } from "zod";
import { prisma } from "./db";
import { withTx } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { Errors } from "./errors";
import { kg } from "./format";
import { MATERIAL_CODES, material } from "./materials";
import { fillPreorders } from "./orders";
import { resolveWeight } from "./readings";
import { activeRules } from "./rules";
import { lockStock, stockIn, stockOut } from "./stock";

export const opnameSchema = z.object({
  materialCode: z.enum(MATERIAL_CODES),
  weight: z.union([z.object({ readingId: z.string().regex(/^\d+$/) }), z.object({ weightG: z.number().int().min(0).max(500_000_000) })]),
  reason: z.enum(["SUSUT", "MENGERING", "SALAH_CATAT", "LAINNYA"]),
  note: z.string().trim().max(200).nullish(),
});
export type OpnameInput = z.infer<typeof opnameSchema>;

/** Menimbang ulang stok. Selisihnya ditulis sebagai koreksi dengan alasan; catatan lama tidak pernah diubah. */
export async function createOpname(user: SessionUser, unitId: string, input: OpnameInput) {
  const rules = await activeRules();
  return withTx(async (tx, audit) => {
    const s = await lockStock(tx, unitId, input.materialCode);
    const w = "weightG" in input.weight && input.weight.weightG === 0
      ? { weightG: 0, weightSource: "DIKETIK" as const, readingId: null }
      : await resolveWeight(tx, audit, input.weight, "OPNAME", { unitId, maxAgeSec: rules.readingHoldSec, actorId: user.id });
    const deltaG = w.weightG - s.stockG;
    const op = await tx.opname.create({ data: { unitId, materialCode: input.materialCode, beforeG: s.stockG, countedG: w.weightG, deltaG, weightSource: w.weightSource, readingId: w.readingId, reason: input.reason, note: input.note || null, actorId: user.id } });
    const meta = { refType: "OPNAME" as const, refId: op.id, note: input.note || null, actorId: user.id };
    if (deltaG > 0) {
      await stockIn(tx, { unitId, materialCode: input.materialCode, grams: deltaG, weightSource: w.weightSource, kind: "OPNAME", meta });
      await fillPreorders(tx, unitId, input.materialCode);
    } else if (deltaG < 0) await stockOut(tx, { unitId, materialCode: input.materialCode, grams: -deltaG, weightSource: w.weightSource, kind: "OPNAME", opname: op, meta });
    const bp = s.stockG > 0 ? Math.round((deltaG / s.stockG) * 10_000) : 0;
    const flagged = Math.abs(deltaG) >= rules.opnameFlagMinG && Math.abs(bp) > rules.opnameFlagBp;
    if (flagged) {
      await tx.flag.create({ data: { kind: "OPNAME_BESAR", unitId, materialCode: input.materialCode, opnameId: op.id, valueBp: bp, limitBp: rules.opnameFlagBp, message: `Opname ${material(input.materialCode).short}: tercatat ${kg(s.stockG)} kg, ditimbang ${kg(w.weightG)} kg` } });
    }
    audit.push({ actor: userActor(user), action: "stok.opname", objectType: "OPNAME", objectId: op.id, before: { stockG: s.stockG }, after: { countedG: w.weightG, deltaG, alasan: input.reason } });
    return { id: op.id, beforeG: s.stockG, countedG: w.weightG, deltaG, flagged };
  });
}

export const priceSchema = z.object({
  materialCode: z.enum(MATERIAL_CODES),
  buyPriceRp: z.number().int().min(0).max(500_000).nullish(),
  sellPriceRp: z.number().int().min(0).max(500_000).nullish(),
  listed: z.boolean().optional(),
  minOrderG: z.number().int().min(1_000).max(10_000_000).optional(),
});

export async function savePrice(user: SessionUser, unitId: string, input: z.infer<typeof priceSchema>) {
  const unit = await prisma.unit.findUniqueOrThrow({ where: { id: unitId } });
  return withTx(async (tx, audit) => {
    await lockStock(tx, unitId, input.materialCode);
    const where = { unitId_materialCode: { unitId, materialCode: input.materialCode } };
    const before = await tx.stock.findUniqueOrThrow({ where });
    const sellPriceRp = input.sellPriceRp === undefined ? before.sellPriceRp : input.sellPriceRp;
    const listed = input.listed ?? before.listed;
    if (listed && !sellPriceRp) throw Errors.unprocessable("HARGA_KOSONG", "Isi harga jual dulu sebelum menampilkan stok di pasar");
    if (listed && unit.type === "RECYCLER") throw Errors.unprocessable("BUKAN_PENJUAL", "Recycler tidak menjual stok di pasar");
    const row = await tx.stock.update({ where, data: { sellPriceRp, listed, buyPriceRp: input.buyPriceRp === undefined ? before.buyPriceRp : input.buyPriceRp, minOrderG: input.minOrderG ?? before.minOrderG } });
    const pick = (x: typeof row) => ({ buyPriceRp: x.buyPriceRp, sellPriceRp: x.sellPriceRp, listed: x.listed, minOrderG: x.minOrderG });
    audit.push({ actor: userActor(user), action: "stok.harga", objectType: "STOCK", objectId: row.id, before: pick(before), after: pick(row) });
    return pick(row);
  });
}

/** Papan stok satu lembaga: semua jenis, termasuk yang belum pernah diisi. */
export async function stockBoard(unitId: string) {
  const [rows, moves, opnames] = await Promise.all([
    prisma.stock.findMany({ where: { unitId } }),
    prisma.stockMove.findMany({ where: { unitId }, orderBy: { id: "desc" }, take: 40 }),
    prisma.opname.findMany({ where: { unitId }, orderBy: { at: "desc" }, distinct: ["materialCode"], select: { materialCode: true, at: true } }),
  ]);
  const by = new Map(rows.map((r) => [r.materialCode, r]));
  const lastOp = new Map(opnames.map((o) => [o.materialCode, o.at]));
  return {
    items: MATERIAL_CODES.map((code) => {
      const s = by.get(code);
      return {
        code, stockG: s?.stockG ?? 0, reservedG: s?.reservedG ?? 0, buyPriceRp: s?.buyPriceRp ?? null, sellPriceRp: s?.sellPriceRp ?? null, listed: s?.listed ?? false, minOrderG: s?.minOrderG ?? 10_000,
        tier: s?.tier ?? null, cleanPct: s?.cleanPct ?? null, moisturePct: s?.moisturePct ?? null, brands: (s?.brands as Share[] | null) ?? [], colors: (s?.colors as Share[] | null) ?? [], qualityAt: s?.qualityAt ?? null, opnameAt: lastOp.get(code) ?? null,
      };
    }),
    moves: moves.map((m) => ({ id: m.id.toString(), code: m.materialCode, kind: m.kind, deltaG: m.deltaG, balanceG: m.balanceG, weightSource: m.weightSource, refCode: m.refCode, note: m.note, at: m.at })),
  };
}
export type Share = { name: string; share: number };
export type StockBoard = Awaited<ReturnType<typeof stockBoard>>;
export type StockItem = StockBoard["items"][number];

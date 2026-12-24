import { z } from "zod";
import { prisma } from "./db";
import { withTx } from "./audit";
import type { SessionUser } from "./auth";
import { Errors } from "./errors";
import { offers, toCandidate } from "./market";
import { MATERIAL_CODES } from "./materials";
import { createOrdersTx } from "./orders";
import { nearestFirst, recommend, STRATEGIES, type Candidate, type Need, type Plan } from "./recommend";
import { activeRules } from "./rules";
import { uniqueCode } from "./unique-code";

export const needSchema = z.object({
  materialCode: z.enum(MATERIAL_CODES),
  needG: z.coerce.number().int().min(10_000, "Kebutuhan minimal 10 kg").max(20_000_000, "Kebutuhan maksimal 20 ton"),
  lat: z.coerce.number().min(-11).max(6),
  lng: z.coerce.number().min(95).max(141),
  minTier: z.enum(["BERSIH", "CUKUP", "CAMPUR"]).nullish(),
  preorder: z.preprocess((v) => v === true || v === "1" || v === "true", z.boolean()).default(false),
});
export type NeedInput = z.infer<typeof needSchema>;

const PREORDER_DAYS = 14;

export async function recommendFor(input: NeedInput, excludeUnitId?: string | null) {
  const rules = await activeRules();
  const list = (await offers({ materialCode: input.materialCode, includeEmpty: true })).filter((o) => o.sellerId !== excludeUnitId);
  const candidates = list.map(toCandidate);
  const need: Need = { needG: input.needG, origin: { lat: input.lat, lng: input.lng }, minTier: input.minTier ?? null, preorderDays: input.preorder ? PREORDER_DAYS : 0 };
  const result = recommend(candidates, need, rules);
  const used = new Set(result.plans.flatMap((p) => p.stops.map((s) => s.id)));
  // Tanpa stok cukup, tunjukkan apakah pesan di muka bisa menutup kekurangannya.
  const canPreorder = !input.preorder && !(result.plans[0]?.complete ?? false) && Boolean(recommend(candidates, { ...need, preorderDays: PREORDER_DAYS }, rules).plans[0]?.complete);
  const manual = result.plans[0]?.complete ? nearestFirst(candidates, need, rules) : null;
  return {
    ...result,
    canPreorder,
    manualRp: manual?.complete ? manual.totalRp : null,
    suppliers: Object.fromEntries(candidates.filter((c) => used.has(c.id)).map((c) => [c.id, c])) as Record<string, Candidate>,
    others: candidates.filter((c) => !used.has(c.id) && c.freeG >= 1000).map((c) => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng, freeG: c.freeG, priceRp: c.priceRp })),
    roadFactor: rules.roadFactor,
  };
}
export type RecommendResult = Awaited<ReturnType<typeof recommendFor>>;

export const orderPlanSchema = needSchema.extend({ strategy: z.enum(STRATEGIES as ["TERMURAH", "TERDEKAT", "TERPERCAYA"]), /** Total yang dilihat pembeli saat menekan pesan. */ totalRp: z.number().int().positive(), note: z.string().trim().max(200).nullish() });

/** Memesan seluruh rute. Rekomendasi dihitung ulang di server; bila hasilnya berubah, pembeli diminta melihatnya lagi. */
export async function orderPlan(user: SessionUser, buyerId: string, input: z.infer<typeof orderPlanSchema>) {
  const rules = await activeRules();
  const r = await recommendFor(input, buyerId);
  const plan = r.plans.find((p) => p.strategy === input.strategy) as Plan | undefined;
  if (!plan) throw Errors.conflict("STOK_BERUBAH", "Stok baru saja berubah dan tidak ada pemasok yang cocok lagi. Hitung ulang rekomendasinya.");
  if (Math.abs(plan.totalRp - input.totalRp) > 1) throw Errors.conflict("STOK_BERUBAH", "Stok atau harga baru saja berubah. Lihat rekomendasi terbaru, lalu pesan lagi.");
  return withTx(async (tx, audit) => {
    const code = await uniqueCode(tx, "RCN");
    const row = await tx.orderPlan.create({
      data: { code, buyerId, materialCode: input.materialCode, needG: input.needG, strategy: plan.strategy, goodsRp: plan.goodsRp, transportRp: plan.transportRp, distanceM: Math.round(plan.distanceKm * 1000), snapshot: JSON.parse(JSON.stringify({ need: { lat: input.lat, lng: input.lng, minTier: input.minTier ?? null }, plan, suppliers: r.suppliers })) },
    });
    const seq = new Map(plan.stops.map((s) => [s.id, s.seq]));
    const preorder = new Map(plan.stops.filter((s) => s.waitDays > 0).map((s) => [s.id, new Date(Date.now() + s.waitDays * 86_400_000)]));
    const orders = await createOrdersTx(tx, audit, user, buyerId, plan.stops.map((s) => ({ sellerId: s.id, materialCode: input.materialCode, weightG: s.weightG })), { serviceFeeBp: rules.serviceFeeBp, note: input.note, plan: { planId: row.id, seq, preorder } });
    return { code, orders: orders.map((o) => ({ id: o.id, code: o.code })) };
  });
}

export async function plansFor(buyerId: string, take = 10) {
  return prisma.orderPlan.findMany({ where: { buyerId }, orderBy: { createdAt: "desc" }, take, include: { orders: { select: { code: true, status: true, seller: { select: { name: true } } } } } });
}

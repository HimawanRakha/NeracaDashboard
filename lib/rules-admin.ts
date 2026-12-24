import { z } from "zod";
import { withTx } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { prisma } from "./db";
import { Errors } from "./errors";
import { canonicalJson } from "./json";
import { MATERIAL_CODES } from "./materials";
import { activeRules, clearRulesCache, rulesSchema } from "./rules";

export const saveRulesSchema = z.object({
  rules: rulesSchema.refine((r) => r.tierBersihPct > r.tierCukupPct, { path: ["tierBersihPct"], message: "Batas bersih harus lebih tinggi dari cukup bersih" }),
  /** Batas selisih berat per jenis, basis poin. */
  tolerance: z.partialRecord(z.enum(MATERIAL_CODES), z.number().int().min(10).max(3000)),
  note: z.string().trim().min(5, "Tulis alasan perubahannya").max(200),
});

export async function rulesView() {
  const [rules, materials, history] = await Promise.all([
    activeRules(),
    prisma.material.findMany({ orderBy: { sort: "asc" }, select: { code: true, toleranceBp: true } }),
    prisma.ruleConfig.findMany({ orderBy: { id: "desc" }, take: 8 }),
  ]);
  const users = new Map((await prisma.user.findMany({ where: { id: { in: history.map((h) => h.actorId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return { rules, tolerance: Object.fromEntries(materials.map((m) => [m.code, m.toleranceBp])) as Record<string, number>, history: history.map((h) => ({ id: h.id, active: h.active, note: h.note, at: h.createdAt, by: users.get(h.actorId) ?? "Sistem" })) };
}

/** Aturan lama tidak ditimpa: setiap simpanan menjadi versi baru, jadi riwayatnya tetap bisa dibaca. */
export async function saveRules(user: SessionUser, input: z.infer<typeof saveRulesSchema>) {
  const out = await withTx(async (tx, audit) => {
    const old = await tx.ruleConfig.findFirst({ where: { active: true } });
    const mats = await tx.material.findMany({ select: { code: true, toleranceBp: true } });
    const changed = mats.filter((m) => { const v = input.tolerance[m.code as keyof typeof input.tolerance]; return v !== undefined && v !== m.toleranceBp; });
    const before = { ...((old?.params as object) ?? {}) } as Record<string, unknown>;
    const diff = Object.entries(input.rules).filter(([k, v]) => canonicalJson(before[k] ?? null) !== canonicalJson(v));
    if (!diff.length && !changed.length) throw Errors.unprocessable("TIDAK_BERUBAH", "Belum ada aturan yang diubah");
    if (old) await tx.ruleConfig.update({ where: { id: old.id }, data: { active: false } });
    const row = await tx.ruleConfig.create({ data: { params: input.rules, note: input.note, active: true, actorId: user.id } });
    for (const m of changed) await tx.material.update({ where: { code: m.code }, data: { toleranceBp: input.tolerance[m.code as keyof typeof input.tolerance]! } });
    audit.push({
      actor: userActor(user), action: "aturan.diubah", objectType: "RULE", objectId: String(row.id),
      before: { ...Object.fromEntries(diff.map(([k]) => [k, before[k] ?? null])), ...(changed.length ? { batasSelisihBp: Object.fromEntries(changed.map((m) => [m.code, m.toleranceBp])) } : {}) },
      after: { ...Object.fromEntries(diff), ...(changed.length ? { batasSelisihBp: Object.fromEntries(changed.map((m) => [m.code, input.tolerance[m.code as keyof typeof input.tolerance]])) } : {}), catatan: input.note },
    });
    return { id: row.id };
  });
  clearRulesCache();
  return out;
}

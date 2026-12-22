import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/http";
import { withTx } from "@/lib/audit";
import { userActor } from "@/lib/auth";
import { Errors } from "@/lib/errors";
import { activeRuleConfig } from "@/lib/rules/config";

export const runtime = "nodejs";

export const GET = route("any", async () => {
  const categories = await prisma.materialCategory.findMany({ orderBy: { code: "asc" } });
  return { categories };
});

const base = z.object({
  code: z.string().regex(/^[A-Z0-9_]{2,40}$/, "Gunakan huruf kapital, angka, dan garis bawah — sama dengan label model CV"),
  name: z.string().trim().min(2),
  sipsnCode: z.string().trim().nullable().optional(),
  localTerm: z.string().trim().nullable().optional(),
  toleranceBp: z.number().int().min(0).max(5000),
  active: z.boolean().default(true),
});

/**
 * Perubahan toleransi susut otomatis disimpan sebagai versi aturan baru,
 * sehingga setiap hasil aturan tetap merujuk parameter yang dipakai saat itu.
 */
async function bumpRuleVersion(tx: Parameters<Parameters<typeof withTx>[0]>[0], userId: string) {
  const cfg = await activeRuleConfig(tx);
  const cats = await tx.materialCategory.findMany();
  const params = { ...cfg.params, toleranceBp: Object.fromEntries(cats.map((c) => [c.code, c.toleranceBp])) };
  return tx.ruleConfig.create({ data: { version: cfg.version + 1, params, createdById: userId } });
}

export const POST = route(["ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, base);
  const category = await withTx(async (tx, audit) => {
    const c = await tx.materialCategory.create({ data: body });
    const v = await bumpRuleVersion(tx, user.id);
    audit.push({ actor: userActor(user), action: "category.create", objectType: "CATEGORY", objectId: c.code, after: { ...body, ruleVersion: v.version } });
    return c;
  });
  return Response.json({ category }, { status: 201 });
});

export const PATCH = route(["ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, base.partial().extend({ code: z.string().min(1) }));
  const { code, ...data } = body;
  const category = await withTx(async (tx, audit) => {
    const before = await tx.materialCategory.findUnique({ where: { code } });
    if (!before) throw Errors.notFound("Kategori");
    const c = await tx.materialCategory.update({ where: { code }, data });
    let ruleVersion: number | null = null;
    if (data.toleranceBp !== undefined && data.toleranceBp !== before.toleranceBp) ruleVersion = (await bumpRuleVersion(tx, user.id)).version;
    audit.push({ actor: userActor(user), action: "category.update", objectType: "CATEGORY", objectId: code, before, after: { ...c, ruleVersion } });
    return c;
  });
  return { category };
});

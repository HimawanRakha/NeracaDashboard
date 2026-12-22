import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/http";
import { withTx } from "@/lib/audit";
import { userActor } from "@/lib/auth";
import { activeRuleConfig } from "@/lib/rules/config";
import { AppError } from "@/lib/errors";

export const runtime = "nodejs";

export const GET = route(["ADMIN", "REVIEWER", "TESTER"], async () => {
  const [active, history] = await Promise.all([activeRuleConfig(), prisma.ruleConfig.findMany({ orderBy: { version: "desc" }, take: 50 })]);
  return { active, history };
});

const schema = z.object({
  phashMaxDistance: z.number().int().min(0).max(32),
  readingFreshSec: z.number().int().min(10).max(600),
  readingMaxUseSec: z.number().int().min(60).max(7200),
  matchWeights: z.object({ volume: z.number().min(0).max(1), distance: z.number().min(0).max(1), price: z.number().min(0).max(1) }),
  matchTopN: z.number().int().min(1).max(10),
  toleranceBp: z.record(z.string(), z.number().int().min(0).max(5000)).optional(),
});

/** Simpan parameter aturan sebagai versi baru (tanpa deploy ulang). */
export const POST = route(["ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, schema);
  const sum = body.matchWeights.volume + body.matchWeights.distance + body.matchWeights.price;
  if (Math.abs(sum - 1) > 0.001) throw new AppError(400, "WEIGHTS_SUM", `Jumlah bobot pencocokan harus 1 (sekarang ${sum.toFixed(2)})`);
  const cfg = await withTx(async (tx, audit) => {
    const cur = await activeRuleConfig(tx);
    const params = { ...cur.params, ...body, toleranceBp: { ...cur.params.toleranceBp, ...(body.toleranceBp ?? {}) } };
    const row = await tx.ruleConfig.create({ data: { version: cur.version + 1, params, createdById: user.id } });
    if (body.toleranceBp) {
      for (const [code, bp] of Object.entries(body.toleranceBp)) {
        await tx.materialCategory.updateMany({ where: { code }, data: { toleranceBp: bp } });
      }
    }
    audit.push({ actor: userActor(user), action: "rule_config.create", objectType: "RULE_CONFIG", objectId: String(row.version), before: cur.params, after: params });
    return row;
  });
  return Response.json({ ruleConfig: cfg }, { status: 201 });
});

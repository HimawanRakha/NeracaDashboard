import { prisma, type Tx } from "./db";
import { DEFAULT_RULES, rulesSchema, type Rules } from "./rules-shared";

export * from "./rules-shared";

let cache: { at: number; id: number | null; rules: Rules } | null = null;

export async function activeRules(tx: Tx | typeof prisma = prisma): Promise<Rules> {
  if (cache && Date.now() - cache.at < 15_000) return cache.rules;
  const row = await tx.ruleConfig.findFirst({ where: { active: true } });
  const parsed = rulesSchema.safeParse({ ...DEFAULT_RULES, ...((row?.params as object) ?? {}) });
  cache = { at: Date.now(), id: row?.id ?? null, rules: parsed.success ? parsed.data : DEFAULT_RULES };
  return cache.rules;
}
export function clearRulesCache() {
  cache = null;
}

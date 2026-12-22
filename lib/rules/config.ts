import { prisma, type Tx } from "../db";

export type RuleParams = {
  /** V3: jarak Hamming pHash maksimum agar dua foto dianggap sama (dari 64 bit). */
  phashMaxDistance: number;
  /** Usia maksimum pembacaan yang ditampilkan sebagai "berat stabil terbaru". */
  readingFreshSec: number;
  /** Usia maksimum pembacaan saat transaksi disimpan (operator masih mengisi foto/kategori). */
  readingMaxUseSec: number;
  /** Bobot skor pencocokan lot. */
  matchWeights: { volume: number; distance: number; price: number };
  /** Jumlah rekomendasi pembeli. */
  matchTopN: number;
  /** Salinan toleransi susut per kategori (basis poin) pada versi ini. */
  toleranceBp: Record<string, number>;
};

export const DEFAULT_RULE_PARAMS: RuleParams = {
  phashMaxDistance: 6,
  readingFreshSec: 60,
  readingMaxUseSec: 900,
  matchWeights: { volume: 0.4, distance: 0.3, price: 0.3 },
  matchTopN: 3,
  toleranceBp: {},
};

export type ActiveRuleConfig = { version: number; params: RuleParams };

export async function activeRuleConfig(tx: Tx | typeof prisma = prisma): Promise<ActiveRuleConfig> {
  const row = await tx.ruleConfig.findFirst({ orderBy: { version: "desc" } });
  if (!row) return { version: 0, params: DEFAULT_RULE_PARAMS };
  const params = { ...DEFAULT_RULE_PARAMS, ...(row.params as Partial<RuleParams>) };
  params.matchWeights = { ...DEFAULT_RULE_PARAMS.matchWeights, ...(params.matchWeights ?? {}) };
  return { version: row.version, params };
}

/** Toleransi susut kategori pada versi aturan aktif; jatuh ke nilai di tabel kategori. */
export async function toleranceFor(
  tx: Tx,
  categoryCode: string,
  cfg: ActiveRuleConfig,
): Promise<number> {
  const fromCfg = cfg.params.toleranceBp?.[categoryCode];
  if (typeof fromCfg === "number") return fromCfg;
  const cat = await tx.materialCategory.findUnique({ where: { code: categoryCode } });
  return cat?.toleranceBp ?? 300;
}

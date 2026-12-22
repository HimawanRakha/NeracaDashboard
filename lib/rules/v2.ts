import type { CheckStatus } from "@prisma/client";
import type { Tx } from "../db";
import { unitCategoryFlows } from "../balance";
import { monthKey, monthRange } from "../period";

/**
 * V2 — Σ keluar > Σ masuk + stok awal + toleransi, per unit, kategori, dan periode (bulan WIB).
 * Dihitung setiap ada pengiriman keluar; hasilnya ditempelkan ke serah terima pemicunya.
 */
export async function evaluateV2(
  tx: Tx,
  unitId: string,
  categoryCode: string,
  at: Date,
  toleranceBp: number,
) {
  const period = monthKey(at);
  const { start, end } = monthRange(period);
  const f = await unitCategoryFlows(tx, unitId, categoryCode, start, end);
  const openingG = Math.max(0, f.inBefore - f.outBefore);
  const basisG = f.inPeriod + openingG;
  const toleranceG = Math.round((basisG * toleranceBp) / 10_000);
  const limitG = basisG + toleranceG;
  const status: CheckStatus = f.outPeriod > limitG ? "NEEDS_REVIEW" : "PASS";
  return {
    status,
    detail: {
      unitId,
      categoryCode,
      period,
      inG: f.inPeriod,
      outG: f.outPeriod,
      openingG,
      toleranceBp,
      toleranceG,
      excessG: Math.max(0, f.outPeriod - limitG),
    },
  };
}

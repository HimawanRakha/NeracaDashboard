import { AppError } from "../errors";
import { auditNow, type Actor } from "../audit";

const RULE_BY_CODE: Record<string, string> = {
  READING_ALREADY_USED: "V6",
  LOT_REJECTED_V4: "V4",
  QR_UNKNOWN: "V4",
  WEIGHT_OUT_OF_RANGE: "V5",
};

/**
 * Penolakan oleh aturan (V4, V5, V6) membatalkan transaksinya, sehingga dicatat terpisah
 * di log audit agar tetap dapat ditelusuri.
 */
export async function withRejectionAudit<T>(actor: Actor, context: Record<string, unknown>, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AppError && RULE_BY_CODE[e.code]) {
      await auditNow({
        actor,
        action: "rule.rejected",
        objectType: "RULE",
        objectId: RULE_BY_CODE[e.code],
        after: { code: e.code, message: e.message, ...context },
      }).catch(() => undefined);
    }
    throw e;
  }
}

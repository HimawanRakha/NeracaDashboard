import type { Tx } from "./db";
import { randomCode, type CodeKind } from "./codes";

export async function uniqueCode(tx: Tx, kind: CodeKind): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const code = randomCode(kind);
    const hit =
      kind === "STR" ? await tx.deposit.findUnique({ where: { code }, select: { id: true } })
      : kind === "PSN" ? await tx.order.findUnique({ where: { code }, select: { id: true } })
      : kind === "CS" ? await tx.shipment.findUnique({ where: { code }, select: { id: true } })
      : kind === "RCN" ? await tx.orderPlan.findUnique({ where: { code }, select: { id: true } })
      : kind === "IMP" ? await tx.importBatch.findUnique({ where: { code }, select: { id: true } })
      : await tx.testRun.findUnique({ where: { code }, select: { id: true } });
    if (!hit) return code;
  }
  throw new Error(`Gagal membuat kode ${kind}`);
}

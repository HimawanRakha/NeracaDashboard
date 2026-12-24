import type { SavingsKind } from "@prisma/client";
import type { Tx } from "./db";
import { Errors } from "./errors";
import { rupiah } from "./format";

/** Mengubah tabungan nasabah lewat buku besar. Saldo tidak pernah negatif. */
export async function applySavings(tx: Tx, p: { customerId: string; kind: SavingsKind; deltaRp: number; depositId?: string; note?: string | null; actorId: string; at?: Date }) {
  const [c] = await tx.$queryRaw<{ id: string; name: string; savingsRp: number }[]>`SELECT id, name, "savingsRp" FROM "Customer" WHERE id = ${p.customerId} FOR UPDATE`;
  if (!c) throw Errors.notFound("Nasabah");
  const balance = c.savingsRp + p.deltaRp;
  if (balance < 0) throw Errors.conflict("SALDO_KURANG", `Saldo ${c.name} tinggal ${rupiah(c.savingsRp)}.`, { savingsRp: c.savingsRp });
  await tx.customer.update({ where: { id: c.id }, data: { savingsRp: balance } });
  await tx.savingsMove.create({ data: { customerId: c.id, kind: p.kind, deltaRp: p.deltaRp, balanceRp: balance, depositId: p.depositId ?? null, note: p.note ?? null, actorId: p.actorId, at: p.at ?? new Date() } });
  return balance;
}

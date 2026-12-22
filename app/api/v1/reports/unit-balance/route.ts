import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseQuery } from "@/lib/http";
import { balanceRows } from "@/lib/balance";
import { monthRange, recentMonths } from "@/lib/period";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

const schema = z.object({
  unitId: z.string().optional(),
  from: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  includeTest: z.enum(["0", "1"]).default("0"),
});

/** Masuk, keluar, dan stok per kategori dan periode. Operator hanya unitnya. */
export const GET = route(["ADMIN", "OPERATOR"], async (req, { user }) => {
  const q = parseQuery(req, schema);
  let unitId = q.unitId ?? null;
  if (user.role === "OPERATOR") {
    if (unitId && unitId !== user.unitId) throw Errors.forbidden();
    unitId = user.unitId;
  }
  const months = recentMonths(6);
  const fromKey = q.from ?? months[0];
  const toKey = q.to ?? months[months.length - 1];
  const [rows, all] = await Promise.all([
    balanceRows({ unitId, from: monthRange(fromKey).start, to: monthRange(toKey).end, includeTest: q.includeTest === "1" }),
    balanceRows({ unitId, to: monthRange(toKey).end, includeTest: q.includeTest === "1" }),
  ]);
  // Stok per kategori = seluruh masuk − keluar hingga akhir periode.
  const stock = new Map<string, number>();
  for (const r of all) stock.set(`${r.unitId}|${r.categoryCode}`, (stock.get(`${r.unitId}|${r.categoryCode}`) ?? 0) + r.inG - r.outG);
  const units = await prisma.unit.findMany({ select: { id: true, name: true, code: true, type: true } });
  return {
    from: fromKey,
    to: toKey,
    unitId,
    units: units.filter((u) => !unitId || u.id === unitId),
    rows,
    stock: [...stock.entries()].map(([k, g]) => ({ unitId: k.split("|")[0], categoryCode: k.split("|")[1], stockG: g })),
  };
});

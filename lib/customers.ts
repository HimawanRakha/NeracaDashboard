import { z } from "zod";
import { prisma } from "./db";
import { withTx } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { Errors } from "./errors";
import { applySavings } from "./savings";

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 huruf").max(80),
  phone: z.string().trim().regex(/^[0-9+\-\s]{8,20}$/, "Nomor HP tidak valid").nullish().or(z.literal("").transform(() => null)),
});

export async function createCustomer(user: SessionUser, unitId: string, input: z.infer<typeof customerSchema>) {
  return withTx(async (tx, audit) => {
    await tx.$queryRaw`SELECT id FROM "Unit" WHERE id = ${unitId} FOR UPDATE`;
    const last = await tx.customer.findFirst({ where: { unitId }, orderBy: { number: "desc" }, select: { number: true } });
    const c = await tx.customer.create({ data: { unitId, number: (last?.number ?? 0) + 1, name: input.name, phone: input.phone || null } });
    audit.push({ actor: userActor(user), action: "nasabah.ditambah", objectType: "CUSTOMER", objectId: c.id, after: { number: c.number } });
    return { id: c.id, number: c.number, name: c.name, phone: c.phone, savingsRp: 0 };
  });
}

export async function updateCustomer(user: SessionUser, unitId: string, id: string, input: Partial<z.infer<typeof customerSchema>> & { active?: boolean }) {
  return withTx(async (tx, audit) => {
    const c = await tx.customer.findFirst({ where: { id, unitId } });
    if (!c) throw Errors.notFound("Nasabah");
    const row = await tx.customer.update({ where: { id }, data: { name: input.name ?? c.name, phone: input.phone === undefined ? c.phone : input.phone || null, active: input.active ?? c.active } });
    // Nama dan nomor tidak disalin ke jejak audit; cukup penanda bahwa datanya diubah.
    audit.push({ actor: userActor(user), action: "nasabah.diubah", objectType: "CUSTOMER", objectId: id, after: { kolom: Object.keys(input) } });
    return { id: row.id, number: row.number, name: row.name, phone: row.phone, savingsRp: row.savingsRp };
  });
}

export async function withdraw(user: SessionUser, unitId: string, id: string, amountRp: number, note?: string | null) {
  return withTx(async (tx, audit) => {
    const c = await tx.customer.findFirst({ where: { id, unitId } });
    if (!c) throw Errors.notFound("Nasabah");
    const savingsRp = await applySavings(tx, { customerId: id, kind: "TARIK", deltaRp: -amountRp, note, actorId: user.id });
    audit.push({ actor: userActor(user), action: "tabungan.ditarik", objectType: "CUSTOMER", objectId: id, before: { savingsRp: c.savingsRp }, after: { savingsRp } });
    return { savingsRp };
  });
}

/** Tanpa kata kunci, `recent` menaruh yang baru saja setor di depan supaya petugas jarang perlu mengetik. */
export async function listCustomers(unitId: string, q?: string | null, recent = false) {
  const num = q && /^\d+$/.test(q.trim()) ? Number(q.trim()) : null;
  const rows = await prisma.customer.findMany({
    where: { unitId, active: true, ...(q?.trim() ? { OR: [{ name: { contains: q.trim(), mode: "insensitive" } }, ...(num !== null && num < 2_000_000_000 ? [{ number: num }] : [])] } : {}) },
    orderBy: [{ number: "asc" }],
    take: 400,
    include: { deposits: { where: { voidedAt: null }, orderBy: { at: "desc" }, take: 1, select: { at: true } }, _count: { select: { deposits: { where: { voidedAt: null } } } } },
  });
  const list = rows.map((c) => ({ id: c.id, number: c.number, name: c.name, phone: c.phone, savingsRp: c.savingsRp, joinedAt: c.joinedAt, lastAt: c.deposits[0]?.at ?? null, deposits: c._count.deposits }));
  return recent && !q?.trim() ? list.sort((a, b) => (b.lastAt?.getTime() ?? 0) - (a.lastAt?.getTime() ?? 0)).slice(0, 12) : list;
}
export type CustomerRow = Awaited<ReturnType<typeof listCustomers>>[number];

export async function customerDetail(unitId: string, id: string) {
  const c = await prisma.customer.findFirst({ where: { id, unitId }, include: { savings: { orderBy: { id: "desc" }, take: 40 }, deposits: { orderBy: { at: "desc" }, take: 40, include: { lines: { select: { materialCode: true, weightG: true } } } } } });
  if (!c) throw Errors.notFound("Nasabah");
  const total = await prisma.deposit.aggregate({ where: { customerId: id, voidedAt: null }, _sum: { totalG: true, totalRp: true }, _count: true });
  return {
    id: c.id, number: c.number, name: c.name, phone: c.phone, savingsRp: c.savingsRp, joinedAt: c.joinedAt, totalG: total._sum.totalG ?? 0, totalRp: total._sum.totalRp ?? 0, deposits: total._count,
    savings: c.savings.map((s) => ({ id: s.id.toString(), kind: s.kind, deltaRp: s.deltaRp, balanceRp: s.balanceRp, note: s.note, at: s.at })),
    recent: c.deposits.map((d) => ({ id: d.id, code: d.code, at: d.at, totalG: d.totalG, totalRp: d.totalRp, voided: Boolean(d.voidedAt), lines: d.lines })),
  };
}
export type CustomerDetail = Awaited<ReturnType<typeof customerDetail>>;

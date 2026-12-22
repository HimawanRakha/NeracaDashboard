import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/http";
import { withTx } from "@/lib/audit";
import { userActor } from "@/lib/auth";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

export const GET = route(["ADMIN"], async () => {
  const needs = await prisma.buyerNeed.findMany({ include: { buyerUnit: { select: { name: true, code: true, isTest: true } }, category: { select: { name: true } } }, orderBy: [{ active: "desc" }, { categoryCode: "asc" }] });
  return { needs };
});

const base = z.object({
  buyerUnitId: z.string().min(1),
  categoryCode: z.string().min(1),
  minGrade: z.enum(["A", "B", "C"]),
  minVolumeG: z.number().int().positive(),
  radiusKm: z.number().int().positive().max(1000),
  pricePerKg: z.number().int().nonnegative(),
  active: z.boolean().default(true),
});

/** Kebutuhan pembeli dimasukkan manual oleh admin dari hasil wawancara. */
export const POST = route(["ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, base);
  const need = await withTx(async (tx, audit) => {
    const n = await tx.buyerNeed.create({ data: body });
    audit.push({ actor: userActor(user), action: "buyer_need.create", objectType: "BUYER_NEED", objectId: n.id, after: body });
    return n;
  });
  return Response.json({ need }, { status: 201 });
});

export const PATCH = route(["ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, base.partial().extend({ id: z.string().min(1) }));
  const { id, ...data } = body;
  const need = await withTx(async (tx, audit) => {
    const before = await tx.buyerNeed.findUnique({ where: { id } });
    if (!before) throw Errors.notFound("Kebutuhan pembeli");
    const n = await tx.buyerNeed.update({ where: { id }, data });
    audit.push({ actor: userActor(user), action: "buyer_need.update", objectType: "BUYER_NEED", objectId: id, before, after: n });
    return n;
  });
  return { need };
});

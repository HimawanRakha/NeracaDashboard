import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, parseQuery } from "@/lib/http";
import { withTx } from "@/lib/audit";
import { userActor } from "@/lib/auth";
import { Errors } from "@/lib/errors";

export const runtime = "nodejs";

/** Semua peran yang masuk dapat membaca daftar unit (mis. memilih unit tujuan pengiriman). */
export const GET = route("any", async (req, { user }) => {
  const q = parseQuery(req, z.object({ includeTest: z.enum(["0", "1"]).optional() }));
  const ownUnit = user.unitId ? await prisma.unit.findUnique({ where: { id: user.unitId }, select: { isTest: true } }) : null;
  const includeTest = q.includeTest === "1" || ownUnit?.isTest === true;
  const units = await prisma.unit.findMany({
    where: includeTest ? {} : { isTest: false },
    orderBy: [{ type: "asc" }, { code: "asc" }],
    include: { _count: { select: { stations: true, users: true } } },
  });
  return { units };
});

const base = z.object({
  code: z.string().regex(/^[A-Z0-9-]{3,32}$/, "Gunakan huruf kapital, angka, dan tanda hubung"),
  type: z.enum(["BANK_SAMPAH", "TPS3R", "PENGEPUL", "RECYCLER"]),
  name: z.string().trim().min(3),
  region: z.string().trim().min(2),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  isTest: z.boolean().default(false),
});

export const POST = route(["ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, base);
  const unit = await withTx(async (tx, audit) => {
    const u = await tx.unit.create({ data: body });
    audit.push({ actor: userActor(user), action: "unit.create", objectType: "UNIT", objectId: u.id, after: body });
    return u;
  });
  return Response.json({ unit }, { status: 201 });
});

export const PATCH = route(["ADMIN"], async (req, { user }) => {
  const body = await parseBody(req, base.partial().extend({ id: z.string().min(1) }));
  const { id, ...data } = body;
  const unit = await withTx(async (tx, audit) => {
    const before = await tx.unit.findUnique({ where: { id } });
    if (!before) throw Errors.notFound("Unit");
    const u = await tx.unit.update({ where: { id }, data });
    audit.push({ actor: userActor(user), action: "unit.update", objectType: "UNIT", objectId: id, before, after: u });
    return u;
  });
  return { unit };
});

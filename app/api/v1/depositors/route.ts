import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/http";
import { requireUnit, userActor } from "@/lib/auth";
import { withTx } from "@/lib/audit";
import { AppError } from "@/lib/errors";

export const runtime = "nodejs";

export const GET = route(["OPERATOR", "ADMIN", "TESTER"], async (_req, { user }) => {
  const unitId = requireUnit(user);
  const depositors = await prisma.depositor.findMany({ where: { unitId }, orderBy: { code: "asc" } });
  return { depositors };
});

const schema = z.object({
  code: z.string().regex(/^N-\d{4}$/, "Format kode nasabah N-0000").optional(),
  consent: z.literal(true, { message: "Persetujuan nasabah wajib dicatat sebelum datanya disimpan" }),
});

/** Menambah nasabah pseudonim. Kode berurutan bila tidak diisi; persetujuan wajib (UU 27/2022). */
export const POST = route(["OPERATOR", "ADMIN", "TESTER"], async (req, { user }) => {
  const unitId = requireUnit(user);
  const body = await parseBody(req, schema);
  return withTx(async (tx, audit) => {
    let code = body.code;
    if (!code) {
      const all = await tx.depositor.findMany({ where: { unitId }, select: { code: true } });
      const max = all.reduce((m, d) => Math.max(m, Number(d.code.replace(/\D/g, "")) || 0), 0);
      code = `N-${String(max + 1).padStart(4, "0")}`;
    }
    const exists = await tx.depositor.findUnique({ where: { unitId_code: { unitId, code } } });
    if (exists) throw new AppError(409, "DEPOSITOR_EXISTS", `Kode ${code} sudah dipakai di unit ini`);
    const d = await tx.depositor.create({ data: { unitId, code, consent: true, consentAt: new Date() } });
    audit.push({ actor: userActor(user), action: "depositor.create", objectType: "DEPOSITOR", objectId: d.id, after: { code, consent: true } });
    return Response.json({ depositor: d }, { status: 201 });
  });
});

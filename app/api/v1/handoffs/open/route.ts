import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseQuery } from "@/lib/http";
import { requireUnit } from "@/lib/auth";
import { resolveQr } from "@/lib/handoffs";
import { AppError } from "@/lib/errors";

export const runtime = "nodejs";

/** Alur C langkah 1 — mencari kiriman terbuka untuk QR yang dipindai di unit penerima. */
export const GET = route(["OPERATOR", "ADMIN", "TESTER"], async (req, { user }) => {
  const unitId = requireUnit(user);
  const { qr } = parseQuery(req, z.object({ qr: z.string().min(3) }));
  const obj = await prisma.$transaction((tx) => resolveQr(tx, qr));
  const where = obj.kind === "BATCH" ? { batchId: obj.batch!.id } : { lotId: obj.lot!.id };
  const h = await prisma.handoff.findFirst({
    where: { ...where, receiveReadingId: null },
    include: { fromUnit: { select: { name: true } }, toUnit: { select: { id: true, name: true } }, sendReading: { select: { weightG: true, measuredAt: true } } },
  });
  if (!h) throw new AppError(404, "NO_OPEN_HANDOFF", `Tidak ada kiriman terbuka untuk ${obj.qr}. Minta pengirim mencatat pengiriman (alur Kirim) dahulu.`);
  if (h.toUnitId !== unitId) throw new AppError(403, "NOT_RECIPIENT", `Kiriman ${obj.qr} ditujukan ke ${h.toUnit.name}, bukan unit Anda`);
  const category = obj.kind === "BATCH" ? obj.batch!.categoryCode : obj.lot!.categoryCode;
  const cat = await prisma.materialCategory.findUnique({ where: { code: category } });
  return {
    handoff: { id: h.id, objectType: h.objectType, qr: obj.qr, from: h.fromUnit.name, sendG: h.sendReading.weightG, sentAt: h.sentAt },
    category: { code: category, name: cat?.name, localTerm: cat?.localTerm, toleranceBp: cat?.toleranceBp },
  };
});

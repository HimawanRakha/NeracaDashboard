import { z } from "zod";
import { parseQuery, publicRoute } from "@/lib/http";
import { normalizeResi } from "@/lib/codes";
import { prisma } from "@/lib/db";
import { MATERIALS } from "@/lib/materials";

/** Satu kotak pencarian: jenis material, nama pemasok, kecamatan, atau kode resi. */
export const GET = publicRoute("cari", async (req) => {
  const { q } = parseQuery(req, z.object({ q: z.string().trim().min(1).max(60) }));
  const s = q.toLowerCase();
  const code = normalizeResi(q);
  const [units, resi] = await Promise.all([
    prisma.unit.findMany({ where: { status: "AKTIF", type: { in: ["BANK_SAMPAH", "TPS3R", "PENGEPUL"] }, OR: [{ name: { contains: q, mode: "insensitive" } }, { district: { contains: q, mode: "insensitive" } }] }, select: { code: true, name: true, district: true, type: true }, take: 6, orderBy: { name: "asc" } }),
    code ? prisma.shipment.findUnique({ where: { code }, select: { code: true, status: true } }) : null,
  ]);
  return { materials: MATERIALS.filter((m) => `${m.name} ${m.short} ${m.examples} ${m.group}`.toLowerCase().includes(s)).map((m) => ({ code: m.code, slug: m.slug, name: m.name })), units, resi };
}, 120);

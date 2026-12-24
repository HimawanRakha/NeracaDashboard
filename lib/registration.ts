import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Role, UnitType } from "@prisma/client";
import { prisma } from "./db";
import { withTx, SYSTEM_ACTOR } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { Errors } from "./errors";
import { DISTRICTS, REGION } from "./geo";
import { MATERIAL_CODES } from "./materials";

export const REGISTER_ROLES = ["pemasok", "pengepul", "recycler", "pemerintah"] as const;
export type RegisterRole = (typeof REGISTER_ROLES)[number];

export const registerSchema = z
  .object({
    role: z.enum(REGISTER_ROLES),
    unitType: z.enum(["BANK_SAMPAH", "TPS3R"]).nullish(),
    unitName: z.string().trim().min(3, "Nama lembaga minimal 3 huruf").max(80),
    district: z.enum(DISTRICTS.map((d) => d.name) as [string, ...string[]], { message: "Pilih kecamatan" }),
    address: z.string().trim().min(5, "Alamat minimal 5 huruf").max(160),
    lat: z.number().min(-11).max(6),
    lng: z.number().min(95).max(141),
    phone: z.string().trim().regex(/^[0-9+\-\s]{8,20}$/, "Nomor HP tidak valid"),
    name: z.string().trim().min(2, "Nama minimal 2 huruf").max(80),
    email: z.string().trim().toLowerCase().email("Alamat email tidak valid"),
    password: z.string().min(8, "Kata sandi minimal 8 karakter").max(72),
    /** Pemasok: jenis yang diterima dan harganya. Bisa dilengkapi belakangan. */
    materials: z.array(z.object({ code: z.enum(MATERIAL_CODES), buyPriceRp: z.number().int().min(0).max(500_000).nullish(), sellPriceRp: z.number().int().min(0).max(500_000).nullish() })).max(12).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.role === "pemasok" && !v.unitType) ctx.addIssue({ code: "custom", path: ["unitType"], message: "Pilih bank sampah atau TPS3R" });
  });
export type RegisterInput = z.infer<typeof registerSchema>;

const ROLE_OF: Record<RegisterRole, Role> = { pemasok: "PEMASOK", pengepul: "PENGEPUL", recycler: "RECYCLER", pemerintah: "PEMERINTAH" };
const PREFIX: Record<UnitType, string> = { BANK_SAMPAH: "BS", TPS3R: "TPS", PENGEPUL: "PGL", RECYCLER: "RCY", PEMERINTAH: "DLH" };

/** Kode lembaga yang mudah dibaca, contoh BS-RUNGKUT-02. */
export function unitCode(type: UnitType, district: string, n: number): string {
  return `${PREFIX[type]}-${district.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 10)}-${String(n).padStart(2, "0")}`;
}

/**
 * Pembeli bisa langsung memesan dengan penanda "belum diverifikasi".
 * Pemasok dan pemerintah menunggu verifikasi: stoknya belum tampil di pasar, dan data daerah belum terbuka.
 */
export async function register(input: RegisterInput) {
  const type: UnitType = input.role === "pemasok" ? input.unitType! : ROLE_OF[input.role] as UnitType;
  if (await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } })) throw Errors.conflict("EMAIL_TERPAKAI", "Email ini sudah terdaftar. Masuk dengan akun itu, atau pakai email lain.");
  const passwordHash = await bcrypt.hash(input.password, 10);
  return withTx(async (tx, audit) => {
    const prefix = unitCode(type, input.district, 0).slice(0, -2);
    const used = new Set((await tx.unit.findMany({ where: { code: { startsWith: prefix } }, select: { code: true } })).map((u) => u.code));
    let n = 1;
    while (used.has(unitCode(type, input.district, n))) n++;
    const buyer = type === "PENGEPUL" || type === "RECYCLER";
    const unit = await tx.unit.create({
      data: {
        code: unitCode(type, input.district, n), type, name: input.unitName, region: REGION, district: input.district, address: input.address, lat: input.lat, lng: input.lng, phone: input.phone, status: buyer ? "AKTIF" : "MENUNGGU",
        users: { create: { name: input.name, email: input.email, passwordHash, phone: input.phone, role: ROLE_OF[input.role] } },
        ...(input.materials.length ? { stocks: { create: input.materials.map((m) => ({ materialCode: m.code, buyPriceRp: m.buyPriceRp ?? null, sellPriceRp: m.sellPriceRp ?? null, listed: Boolean(m.sellPriceRp) && type !== "RECYCLER" })) } } : {}),
      },
    });
    audit.push({ actor: SYSTEM_ACTOR, action: "akun.daftar", objectType: "UNIT", objectId: unit.id, after: { code: unit.code, type, status: unit.status } });
    return { unitCode: unit.code, status: unit.status };
  });
}

export async function verifyUnit(user: SessionUser, id: string, decision: "terima" | "tolak", note?: string | null) {
  return withTx(async (tx, audit) => {
    const u = await tx.unit.findUnique({ where: { id } });
    if (!u) throw Errors.notFound("Lembaga");
    const row = await tx.unit.update({ where: { id }, data: decision === "terima" ? { status: "AKTIF", verifiedAt: new Date(), verifiedById: user.id, verifyNote: note || null } : { status: "DITOLAK", verifiedAt: null, verifiedById: user.id, verifyNote: note || null } });
    audit.push({ actor: userActor(user), action: decision === "terima" ? "akun.diverifikasi" : "akun.ditolak", objectType: "UNIT", objectId: id, before: { status: u.status }, after: { status: row.status, catatan: note ?? null } });
    return { status: row.status, verifiedAt: row.verifiedAt };
  });
}

export async function unitsForReview() {
  const rows = await prisma.unit.findMany({ orderBy: [{ createdAt: "desc" }], include: { users: { select: { name: true, email: true, phone: true, createdAt: true, lastLoginAt: true } }, stocks: { select: { materialCode: true, buyPriceRp: true, sellPriceRp: true, listed: true } } } });
  return rows.map((u) => ({ id: u.id, code: u.code, name: u.name, type: u.type, status: u.status, district: u.district, address: u.address, lat: u.lat, lng: u.lng, phone: u.phone, createdAt: u.createdAt, verifiedAt: u.verifiedAt, verifyNote: u.verifyNote, isSample: u.isSample, users: u.users, stocks: u.stocks }));
}
export type ReviewUnit = Awaited<ReturnType<typeof unitsForReview>>[number];

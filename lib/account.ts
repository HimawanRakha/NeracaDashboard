import bcrypt from "bcryptjs";
import { z } from "zod";
import { withTx } from "./audit";
import { requireUnit, userActor, type SessionUser } from "./auth";
import { prisma } from "./db";
import { AppError } from "./errors";
import { isQuickAccount } from "./quick-login";

export const unitProfileSchema = z.object({
  about: z.string().trim().max(240).nullish(),
  openHours: z.string().trim().max(60).nullish(),
  phone: z.string().trim().regex(/^[0-9+\-\s]{8,20}$/, "Nomor HP tidak valid").nullish().or(z.literal("").transform(() => null)),
  address: z.string().trim().min(5, "Alamat terlalu pendek").max(160),
});

export async function saveUnitProfile(user: SessionUser, input: z.infer<typeof unitProfileSchema>) {
  const id = requireUnit(user);
  return withTx(async (tx, audit) => {
    const before = await tx.unit.findUniqueOrThrow({ where: { id } });
    const row = await tx.unit.update({ where: { id }, data: { about: input.about || null, openHours: input.openHours || null, phone: input.phone || null, address: input.address } });
    audit.push({ actor: userActor(user), action: "lembaga.profil", objectType: "UNIT", objectId: id, before: { openHours: before.openHours, address: before.address }, after: { openHours: row.openHours, address: row.address } });
    return { ok: true };
  });
}

export const passwordSchema = z.object({ current: z.string().min(1, "Isi kata sandi sekarang"), next: z.string().min(8, "Paling sedikit 8 karakter").max(72) });
export async function changePassword(user: SessionUser, input: z.infer<typeof passwordSchema>) {
  // Akun contoh dipakai bersama saat demo, jadi kata sandinya tidak bisa diganti dari sini.
  if (isQuickAccount(user.email)) throw new AppError(422, "AKUN_CONTOH", "Kata sandi akun contoh tidak bisa diganti");
  const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(input.current, row.passwordHash))) throw new AppError(422, "SANDI_SALAH", "Kata sandi sekarang tidak cocok");
  const passwordHash = await bcrypt.hash(input.next, 11);
  return withTx(async (tx, audit) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
    audit.push({ actor: userActor(user), action: "akun.sandi", objectType: "USER", objectId: user.id });
    return { ok: true };
  });
}

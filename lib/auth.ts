import { cache } from "react";
import { auth } from "@/auth";
import type { Role } from "@prisma/client";
import type { Actor } from "./audit";
import { prisma } from "./db";
import { Errors } from "./errors";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  unitId: string | null;
};

/** Peran dan unit selalu dibaca dari basis data, jadi akun yang dicabut langsung kehilangan akses meski tokennya belum habis. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  const id = (session?.user as Partial<SessionUser> | undefined)?.id;
  if (!id) return null;
  const u = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, unitId: true, unit: { select: { status: true } } } });
  return u && u.unit?.status !== "NONAKTIF" ? { id: u.id, name: u.name, email: u.email, role: u.role, unitId: u.unitId } : null;
});

/** Memastikan pengguna masuk dan perannya termasuk daftar yang diizinkan. */
export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw Errors.unauthorized();
  if (roles && !roles.includes(user.role)) throw Errors.forbidden();
  return user;
}

/** Semua peran selain admin bekerja atas nama satu lembaga. */
export function requireUnit(user: SessionUser): string {
  if (!user.unitId) {
    throw Errors.unprocessable("NO_UNIT", "Akun ini belum terhubung ke lembaga. Hubungi admin CycleSale.");
  }
  return user.unitId;
}

export function userActor(user: SessionUser): Actor {
  return { type: "USER", id: user.id };
}

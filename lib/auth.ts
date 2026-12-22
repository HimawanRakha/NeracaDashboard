import { auth } from "@/auth";
import type { Role } from "@prisma/client";
import { Errors } from "./errors";
import type { Actor } from "./audit";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  unitId: string | null;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  const u = session?.user as Partial<SessionUser> | undefined;
  if (!u?.id || !u.role) return null;
  return {
    id: u.id,
    name: u.name ?? "",
    email: u.email ?? "",
    role: u.role,
    unitId: u.unitId ?? null,
  };
}

/** Memastikan pengguna masuk dan perannya termasuk daftar yang diizinkan. */
export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw Errors.unauthorized();
  if (roles && !roles.includes(user.role)) throw Errors.forbidden();
  return user;
}

/** Operator wajib terikat ke satu unit; peran lain boleh memilih unit bila diizinkan. */
export function requireUnit(user: SessionUser): string {
  if (!user.unitId) {
    throw Errors.unprocessable("NO_UNIT", "Akun ini belum terikat ke unit. Minta admin mengatur unit akun Anda.");
  }
  return user.unitId;
}

export function userActor(user: SessionUser): Actor {
  return { type: "USER", id: user.id };
}

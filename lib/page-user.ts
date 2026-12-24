import { redirect } from "next/navigation";
import { homeFor, type RoleName } from "./access";
import { getSessionUser, type SessionUser } from "./auth";
import { prisma } from "./db";

/** Penjaga halaman aplikasi. Peran dibaca lagi dari basis data, jadi tidak bergantung pada token saja. */
export async function pageUser(...roles: RoleName[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/masuk?sesi=berakhir");
  if (roles.length && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

/** Sama, tetapi juga mengembalikan lembaga tempat pengguna bekerja. */
export async function pageUnit(...roles: RoleName[]) {
  const user = await pageUser(...roles);
  const unit = user.unitId ? await prisma.unit.findUnique({ where: { id: user.unitId } }) : null;
  if (!unit) redirect("/akun");
  return { user, unit };
}

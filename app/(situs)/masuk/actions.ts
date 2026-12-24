"use server";

import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { homeFor, rolesForPath, type RoleName } from "@/lib/access";
import { prisma } from "@/lib/db";
import { loginBlocked } from "@/lib/login-limit";
import { isQuickAccount, quickLoginEnabled } from "@/lib/quick-login";

/** Tujuan setelah masuk. Hanya jalurnya yang dipakai sehingga situs luar diabaikan, dan hanya halaman yang boleh dibuka peran itu. */
function safeTarget(raw: string, role: RoleName): string | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw, "http://cyclesale.local"); } catch { return null; }
  if (u.pathname.startsWith("//") || u.pathname.startsWith("/masuk") || u.pathname.startsWith("/daftar")) return null;
  const allowed = rolesForPath(u.pathname);
  return !allowed || allowed.includes(role) ? u.pathname + u.search : null;
}

async function finish(email: string, form: FormData): Promise<never> {
  const user = await prisma.user.update({ where: { email }, data: { lastLoginAt: new Date() }, select: { role: true } });
  redirect(safeTarget(String(form.get("ke") ?? ""), user.role) ?? homeFor(user.role));
}

export type LoginState = { error: string | null };

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const tooMany = { error: "Terlalu banyak percobaan. Tunggu 10 menit, lalu coba lagi." };
  if (loginBlocked(email)) return tooMany;
  try {
    await signIn("credentials", { email, password: String(form.get("password") ?? ""), redirect: false });
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    return loginBlocked(email) ? tooMany : { error: "Email atau kata sandi tidak cocok." };
  }
  return finish(email, form);
}

/** Masuk cepat untuk demo. Akun dipilih dari tombol; tidak ada kata sandi yang dikirim. */
export async function quickLoginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!quickLoginEnabled() || !isQuickAccount(email)) return { error: "Akun contoh tidak tersedia di sini." };
  try {
    await signIn("quick", { email, redirect: false });
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    return { error: "Akun contoh belum ada. Jalankan npm run db:seed." };
  }
  return finish(email, form);
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}

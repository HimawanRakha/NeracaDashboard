"use server";

import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { prisma } from "@/lib/db";
import { homeFor, rolesForPath, type RoleName } from "@/lib/access";
import { isQuickAccount, quickLoginEnabled } from "@/lib/quick-login";

/**
 * Tujuan setelah masuk (dari ?callbackUrl). Hanya jalurnya yang dipakai, sehingga host luar diabaikan,
 * dan hanya jalur aplikasi yang boleh dibuka peran pengguna.
 */
function safeTarget(raw: string, role: RoleName): string | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw, "http://neraca.local");
  } catch {
    return null;
  }
  const allowed = rolesForPath(u.pathname);
  return allowed?.includes(role) ? u.pathname + u.search : null;
}

export async function loginAction(_prev: { error: string | null }, form: FormData): Promise<{ error: string | null }> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  try {
    await signIn("credentials", { email, password, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) {
      return { error: "Email atau kata sandi tidak cocok. Periksa ejaan email dan huruf besar-kecil kata sandi." };
    }
    throw e;
  }
  return finishLogin(email, form);
}

/** Arahkan langsung ke beranda peran agar alamat di peramban sesuai halaman yang tampil. */
async function finishLogin(email: string, form: FormData): Promise<never> {
  const user = await prisma.user.findUnique({ where: { email }, select: { role: true } });
  const role = (user?.role ?? "OPERATOR") as RoleName;
  redirect(safeTarget(String(form.get("callbackUrl") ?? ""), role) ?? homeFor(role));
}

/** Masuk cepat dengan satu klik (lab). Akun dipilih dari tombol; tidak ada kata sandi yang dikirim. */
export async function quickLoginAction(_prev: { error: string | null }, form: FormData): Promise<{ error: string | null }> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!quickLoginEnabled()) return { error: "Masuk cepat dimatikan di lingkungan ini. Masuk dengan email dan kata sandi." };
  if (!isQuickAccount(email)) return { error: "Akun ini tidak tersedia untuk masuk cepat." };
  try {
    await signIn("quick", { email, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) {
      return { error: `Akun ${email} belum ada. Jalankan npm run db:seed, lalu coba lagi.` };
    }
    throw e;
  }
  return finishLogin(email, form);
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}

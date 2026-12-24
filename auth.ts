import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { prisma } from "@/lib/db";
import { loginBlocked, loginFailed, loginPassed } from "@/lib/login-limit";
import { isQuickAccount, quickLoginEnabled } from "@/lib/quick-login";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

if (process.env.NODE_ENV === "production" && process.env.AUTH_SECRET?.startsWith("ganti-")) {
  console.warn("AUTH_SECRET masih nilai contoh. Siapa pun yang membaca repositori ini bisa membuat sesi palsu, jadi ganti sebelum situs dibuka untuk umum.");
}

// Pembanding untuk email yang tidak terdaftar, supaya lama jawabannya sama dan tidak membocorkan email mana yang ada.
let nobody: Promise<string> | null = null;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  // Kata sandi yang salah bukan galat server, jadi tidak ditulis ke catatan.
  logger: { error: (e) => { if ((e as { type?: string }).type !== "CredentialsSignin") console.error(e); } },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        if (loginBlocked(email)) return null;
        const user = await prisma.user.findUnique({ where: { email } });
        const ok = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? (await (nobody ??= bcrypt.hash("tidak ada", 10))));
        if (!user || !ok) {
          loginFailed(email);
          return null;
        }
        loginPassed(email);
        return { id: user.id, name: user.name, email: user.email, role: user.role, unitId: user.unitId };
      },
    }),
    // Masuk cepat (lab): tanpa kata sandi, hanya untuk akun contoh di QUICK_ACCOUNTS dan hanya saat diaktifkan.
    Credentials({
      id: "quick",
      name: "Masuk cepat",
      credentials: { email: {} },
      async authorize(raw) {
        if (!quickLoginEnabled()) return null;
        const email = String((raw as { email?: unknown })?.email ?? "").trim().toLowerCase();
        if (!isQuickAccount(email)) return null;
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return null;
        return { id: user.id, name: user.name, email: user.email, role: user.role, unitId: user.unitId };
      },
    }),
  ],
});

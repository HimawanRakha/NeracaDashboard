import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { prisma } from "@/lib/db";
import { isQuickAccount, quickLoginEnabled } from "@/lib/quick-login";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
        if (!user) return null;
        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;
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

import type { NextAuthConfig } from "next-auth";
import { homeFor, isPublicPath, rolesForPath, type RoleName } from "@/lib/access";

/** Konfigurasi Auth.js yang aman untuk middleware (tanpa Prisma dan bcrypt). */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 12 * 60 * 60 },
  trustHost: true,
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        const u = user as unknown as { id: string; role: RoleName; unitId: string | null };
        token.uid = u.id;
        token.role = u.role;
        token.unitId = u.unitId;
      }
      return token;
    },
    session({ session, token }) {
      const s = session as unknown as { user: Record<string, unknown> };
      s.user.id = token.uid;
      s.user.role = token.role;
      s.user.unitId = token.unitId ?? null;
      return session;
    },
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const user = auth?.user as { role?: RoleName } | undefined;
      if (pathname === "/login") {
        if (user?.role) return Response.redirect(new URL(homeFor(user.role), request.nextUrl));
        return true;
      }
      // Peta dan katalog pasar terbuka untuk siapa saja; keranjang, pesanan, dan kasir perlu masuk.
      if (isPublicPath(pathname)) return true;
      if (!user?.role) return false; // diarahkan ke /login
      const allowed = rolesForPath(pathname);
      if (allowed && !allowed.includes(user.role)) {
        return Response.redirect(new URL(homeFor(user.role), request.nextUrl));
      }
      return true;
    },
  },
} satisfies NextAuthConfig;

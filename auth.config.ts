import type { NextAuthConfig } from "next-auth";
import { homeFor, rolesForPath, type RoleName } from "@/lib/access";

/** Konfigurasi Auth.js yang aman untuk middleware (tanpa Prisma dan bcrypt). */
export const authConfig = {
  pages: { signIn: "/masuk" },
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
      const role = (auth?.user as { role?: RoleName } | undefined)?.role;
      // "sesi" ditandai saat akun di token sudah tidak ada, supaya halaman masuk tetap bisa dibuka.
      if (role && !request.nextUrl.searchParams.has("sesi") && (pathname === "/masuk" || pathname === "/daftar" || pathname.startsWith("/daftar/"))) {
        return Response.redirect(new URL(homeFor(role), request.nextUrl));
      }
      // Lihat dulu, daftar belakangan: hanya halaman aplikasi yang butuh masuk.
      const allowed = rolesForPath(pathname);
      if (!allowed) return true;
      if (!role) return Response.redirect(new URL(`/masuk?ke=${encodeURIComponent(pathname + request.nextUrl.search)}`, request.nextUrl));
      if (!allowed.includes(role)) return Response.redirect(new URL(homeFor(role), request.nextUrl));
      return true;
    },
  },
} satisfies NextAuthConfig;

import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  // API memeriksa sesi/kunci API sendiri; middleware hanya menjaga halaman.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|brand|gambar|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};

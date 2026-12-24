import type { MetadataRoute } from "next";

/** Mesin pencari hanya membaca halaman publik. Halaman aplikasi, struk, dan tautan kamera tidak ikut. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/kelola", "/beli", "/daerah", "/admin", "/akun", "/cetak/", "/kamera/", "/resi/", "/struk/"] } };
}

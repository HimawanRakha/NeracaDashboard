/**
 * Peta akses halaman per peran. Berkas ini tidak memuat Prisma agar aman dipakai di middleware.
 */
export type RoleName = "OPERATOR" | "REVIEWER" | "CLAIMANT" | "ADMIN" | "TESTER" | "BUYER" | "GOVERNMENT";

export const ROLE_LABEL: Record<RoleName, string> = {
  OPERATOR: "Operator TPS",
  REVIEWER: "Peninjau",
  CLAIMANT: "Pengklaim",
  ADMIN: "Admin",
  TESTER: "Penguji",
  BUYER: "Pembeli",
  GOVERNMENT: "Pemerintah (DLH)",
};

export type NavItem = { href: string; label: string; roles: RoleName[] };

/** Halaman dasbor per peran. Urutan = urutan menu. */
export const DASHBOARD_NAV: NavItem[] = [
  { href: "/dasbor/daerah", label: "Capaian daerah", roles: ["GOVERNMENT", "ADMIN"] },
  { href: "/dasbor", label: "Ringkasan", roles: ["ADMIN", "REVIEWER"] },
  { href: "/dasbor/pasar", label: "Pasar", roles: ["ADMIN", "REVIEWER"] },
  { href: "/dasbor/tinjauan", label: "Antrean tinjauan", roles: ["REVIEWER", "ADMIN"] },
  { href: "/dasbor/paspor", label: "Paspor", roles: ["OPERATOR", "REVIEWER", "CLAIMANT", "ADMIN", "TESTER", "GOVERNMENT"] },
  { href: "/dasbor/neraca", label: "Neraca unit", roles: ["ADMIN", "OPERATOR", "GOVERNMENT"] },
  { href: "/dasbor/klaim", label: "Registri klaim", roles: ["CLAIMANT", "ADMIN", "GOVERNMENT"] },
  { href: "/dasbor/pencocokan", label: "Pencocokan", roles: ["OPERATOR", "ADMIN"] },
  { href: "/dasbor/perangkat", label: "Perangkat", roles: ["ADMIN", "TESTER"] },
  { href: "/dasbor/uji", label: "Pusat uji", roles: ["ADMIN", "TESTER"] },
  { href: "/dasbor/pengaturan", label: "Pengaturan", roles: ["ADMIN"] },
];

export const OPERATOR_ROLES: RoleName[] = ["OPERATOR", "TESTER", "ADMIN"];

/** Halaman yang dapat dibuka tanpa masuk: beranda, pasar, peta, belanja, toko, dan detail barang. */
export function isPublicPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/pasar" || pathname === "/peta" || pathname === "/cari" || pathname.startsWith("/toko/") || pathname.startsWith("/barang/");
}

/** Peran yang melihat menu Admin (laporan, audit, uji, dan pengaturan lama). */
export const ADMIN_AREA_ROLES: RoleName[] = ["ADMIN", "REVIEWER", "CLAIMANT", "TESTER", "GOVERNMENT"];

/** Peran yang boleh mengajukan dan melihat klaim tonase. */
export const CLAIM_ROLES: RoleName[] = ["CLAIMANT", "ADMIN", "GOVERNMENT"];

export function homeFor(role: RoleName): string {
  switch (role) {
    case "OPERATOR":
      return "/kasir";
    case "BUYER":
    case "ADMIN":
      return "/pasar";
    case "REVIEWER":
      return "/dasbor/tinjauan";
    case "CLAIMANT":
      return "/dasbor/klaim";
    case "GOVERNMENT":
      return "/dasbor/daerah";
    case "TESTER":
      return "/dasbor/uji";
    default:
      return "/dasbor";
  }
}

/** Mengembalikan peran yang boleh membuka sebuah jalur halaman, atau null bila bebas untuk semua yang masuk. */
export function rolesForPath(pathname: string): RoleName[] | null {
  if (pathname === "/kasir" || pathname.startsWith("/kasir/")) return ["OPERATOR"];
  if (pathname === "/kamera") return ["OPERATOR", "ADMIN", "TESTER"];
  if (pathname === "/keranjang" || pathname.startsWith("/keranjang/") || pathname === "/pesanan" || pathname.startsWith("/pesanan/")) return ["BUYER"];
  if (pathname.startsWith("/operator")) return OPERATOR_ROLES;
  if (pathname.startsWith("/dasbor")) {
    const match = [...DASHBOARD_NAV]
      .filter((n) => n.href !== "/dasbor")
      .find((n) => pathname === n.href || pathname.startsWith(n.href + "/"));
    if (match) return match.roles;
    if (pathname === "/dasbor") return DASHBOARD_NAV[0].roles;
  }
  return null;
}

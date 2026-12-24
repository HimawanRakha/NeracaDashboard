/**
 * Peran, menu, dan izin halaman. Tanpa Prisma agar aman dipakai di middleware dan peramban.
 */
export type RoleName = "PEMASOK" | "PENGEPUL" | "RECYCLER" | "PEMERINTAH" | "ADMIN";

export type NavIcon =
  | "ringkasan" | "setoran" | "stok" | "pesanan" | "pindai" | "nasabah" | "laporan"
  | "cari" | "rekomendasi" | "keranjang" | "asal" | "jual"
  | "aliran" | "pemasok" | "selisih" | "ekspor"
  | "verifikasi" | "perangkat" | "uji" | "aturan" | "audit";

export type NavItem = {
  href: string;
  /** Nama di menu samping. */
  label: string;
  /** Nama pendek untuk menu bawah di HP. */
  short: string;
  icon: NavIcon;
  roles?: RoleName[];
  /** Hanya cocok bila alamatnya sama persis. */
  exact?: boolean;
  badge?: "pesananMasuk" | "siapKirim" | "keranjang" | "terima" | "peringatan" | "verifikasi";
};

export type AppKey = "pemasok" | "pembeli" | "pemerintah" | "admin";

/** Urutan menu mengikuti urutan pemakaian sehari-hari; empat pertama tampil di menu bawah HP. */
export const APP_NAV: Record<AppKey, NavItem[]> = {
  pemasok: [
    { href: "/kelola", label: "Ringkasan", short: "Ringkasan", icon: "ringkasan", exact: true },
    { href: "/kelola/setoran", label: "Meja setoran", short: "Setoran", icon: "setoran" },
    { href: "/kelola/stok", label: "Stok", short: "Stok", icon: "stok" },
    { href: "/kelola/pesanan", label: "Pesanan masuk", short: "Pesanan", icon: "pesanan", badge: "pesananMasuk" },
    { href: "/kelola/kirim", label: "Kirim barang", short: "Kirim", icon: "pindai", badge: "siapKirim" },
    { href: "/kelola/nasabah", label: "Nasabah", short: "Nasabah", icon: "nasabah" },
    { href: "/kelola/laporan", label: "Laporan", short: "Laporan", icon: "laporan" },
  ],
  pembeli: [
    { href: "/beli", label: "Cari stok", short: "Cari", icon: "cari", exact: true },
    { href: "/beli/rekomendasi", label: "Rekomendasi", short: "Rekomendasi", icon: "rekomendasi" },
    { href: "/beli/pesanan", label: "Pesanan", short: "Pesanan", icon: "keranjang", badge: "keranjang" },
    { href: "/beli/terima", label: "Terima barang", short: "Terima", icon: "pindai", badge: "terima" },
    { href: "/beli/asal", label: "Asal material", short: "Asal", icon: "asal" },
    { href: "/beli/jual-lagi", label: "Jual lagi", short: "Jual lagi", icon: "jual", roles: ["PENGEPUL"], badge: "pesananMasuk" },
  ],
  pemerintah: [
    { href: "/daerah", label: "Ringkasan", short: "Ringkasan", icon: "ringkasan", exact: true },
    { href: "/daerah/aliran", label: "Aliran material", short: "Aliran", icon: "aliran" },
    { href: "/daerah/pemasok", label: "Pemasok dan stok", short: "Pemasok", icon: "pemasok" },
    { href: "/daerah/selisih", label: "Selisih", short: "Selisih", icon: "selisih", badge: "peringatan" },
    { href: "/daerah/laporan", label: "Laporan", short: "Laporan", icon: "ekspor" },
  ],
  admin: [
    { href: "/admin", label: "Verifikasi", short: "Verifikasi", icon: "verifikasi", exact: true, badge: "verifikasi" },
    { href: "/admin/perangkat", label: "Timbangan", short: "Perangkat", icon: "perangkat" },
    { href: "/admin/uji", label: "Pusat uji", short: "Uji", icon: "uji" },
    { href: "/admin/aturan", label: "Aturan sistem", short: "Aturan", icon: "aturan" },
    { href: "/admin/audit", label: "Jejak perubahan", short: "Jejak", icon: "audit" },
  ],
};

export const BUYER_ROLES: RoleName[] = ["PENGEPUL", "RECYCLER"];
/** Peran yang mengelola stok sendiri dan bisa menjual. */
export const SELLER_ROLES: RoleName[] = ["PEMASOK", "PENGEPUL"];

export function appFor(role: RoleName): AppKey {
  return role === "PEMASOK" ? "pemasok" : role === "PEMERINTAH" ? "pemerintah" : role === "ADMIN" ? "admin" : "pembeli";
}

export function navFor(app: AppKey, role: RoleName): NavItem[] {
  return APP_NAV[app].filter((n) => !n.roles || n.roles.includes(role));
}

export function homeFor(role: RoleName): string {
  return APP_NAV[appFor(role)][0].href;
}

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/** Peran yang boleh membuka sebuah halaman aplikasi; null berarti halaman publik. */
export function rolesForPath(pathname: string): RoleName[] | null {
  if (under(pathname, "/kelola")) return ["PEMASOK"];
  if (under(pathname, "/beli/jual-lagi")) return ["PENGEPUL"];
  if (under(pathname, "/beli")) return BUYER_ROLES;
  if (under(pathname, "/daerah") || under(pathname, "/cetak/daerah")) return ["PEMERINTAH", "ADMIN"];
  if (under(pathname, "/admin")) return ["ADMIN"];
  return null;
}

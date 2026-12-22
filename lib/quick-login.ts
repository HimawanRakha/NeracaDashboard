/**
 * Masuk cepat untuk lingkungan lab: satu klik per akun contoh dari seed, tanpa kata sandi.
 * Aktif otomatis saat `npm run dev`; di produksi hanya bila QUICK_LOGIN=true. QUICK_LOGIN=false mematikannya di mana pun.
 * Hanya akun di daftar ini yang dapat dimasuki lewat jalur ini.
 */
export type QuickIcon = "admin" | "bank" | "tps" | "collector" | "recycler";

export const QUICK_ACCOUNTS: { email: string; title: string; icon: QuickIcon; group: "Pembeli" | "Penjual" | "Pengelola" }[] = [
  { email: "pengepul@neraca.lab", title: "Pembeli pengepul", icon: "collector", group: "Pembeli" },
  { email: "recycler@neraca.lab", title: "Pembeli recycler", icon: "recycler", group: "Pembeli" },
  { email: "tps@neraca.lab", title: "Kasir TPS3R", icon: "tps", group: "Penjual" },
  { email: "bs1@neraca.lab", title: "Kasir bank sampah", icon: "bank", group: "Penjual" },
  { email: "admin@neraca.lab", title: "Admin", icon: "admin", group: "Pengelola" },
];

export function quickLoginEnabled(): boolean {
  const flag = process.env.QUICK_LOGIN?.trim().toLowerCase();
  if (flag === "false") return false;
  if (flag === "true") return true;
  return process.env.NODE_ENV === "development";
}

export function isQuickAccount(email: string): boolean {
  return QUICK_ACCOUNTS.some((a) => a.email === email.trim().toLowerCase());
}

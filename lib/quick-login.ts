/**
 * Masuk cepat untuk demo: satu klik per akun contoh dari seed, tanpa kata sandi.
 * Aktif otomatis saat `npm run dev`; di produksi hanya bila QUICK_LOGIN=true. QUICK_LOGIN=false mematikannya di mana pun.
 * Hanya akun di daftar ini yang dapat dimasuki lewat jalur ini.
 */
import type { RoleName } from "./access";

export type QuickAccount = { email: string; title: string; role: RoleName; hint: string };

export const QUICK_ACCOUNTS: QuickAccount[] = [
  { email: "pemasok@cyclesale.lab", title: "Bank sampah", role: "PEMASOK", hint: "Catat setoran, jual stok" },
  { email: "tps3r@cyclesale.lab", title: "TPS3R", role: "PEMASOK", hint: "Catat hasil pilah" },
  { email: "pengepul@cyclesale.lab", title: "Pengepul", role: "PENGEPUL", hint: "Beli dan jual lagi" },
  { email: "recycler@cyclesale.lab", title: "Recycler", role: "RECYCLER", hint: "Beli bahan baku" },
  { email: "dlh@cyclesale.lab", title: "Pemerintah daerah", role: "PEMERINTAH", hint: "Pantau dan ekspor" },
  { email: "admin@cyclesale.lab", title: "Admin CycleSale", role: "ADMIN", hint: "Verifikasi dan uji" },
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

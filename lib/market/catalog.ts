/**
 * Kosakata pasar untuk orang awam: nama material, kualitas, status pesanan, dan harga acuan.
 * Tanpa Prisma agar aman dipakai di komponen klien.
 */
export type MaterialCode = "PET_BENING" | "PET_BERWARNA" | "HDPE" | "KARDUS_KERTAS" | "LOGAM" | "LAINNYA";
export type GradeCode = "A" | "B" | "C";

export type MaterialInfo = {
  code: MaterialCode;
  label: string;
  short: string;
  examples: string;
  /** Warna serpihan terrazzo ROBRIES; selalu disertai teks, tidak pernah sendirian. */
  color: string;
  /** Harga acuan per kg untuk kualitas Bersih. */
  price: number;
};

export const MATERIALS: MaterialInfo[] = [
  { code: "PET_BENING", label: "Botol plastik bening", short: "Botol bening", examples: "Botol air mineral, botol minuman bening", color: "#2c64cf", price: 5000 },
  { code: "PET_BERWARNA", label: "Botol plastik warna", short: "Botol warna", examples: "Botol minuman hijau, biru, cokelat", color: "#2aa198", price: 2800 },
  { code: "HDPE", label: "Plastik keras", short: "Plastik keras", examples: "Jeriken, botol sabun, krat, tutup botol", color: "#f2a600", price: 4500 },
  { code: "KARDUS_KERTAS", label: "Kardus & kertas", short: "Kardus", examples: "Kardus bekas, koran, kertas", color: "#b8682a", price: 2200 },
  { code: "LOGAM", label: "Kaleng & logam", short: "Logam", examples: "Kaleng minuman, aluminium, besi", color: "#c2185b", price: 12000 },
  { code: "LAINNYA", label: "Campuran", short: "Campuran", examples: "Plastik campur, kresek, sachet", color: "#8e8e8a", price: 900 },
];

const BY_CODE = new Map(MATERIALS.map((m) => [m.code, m]));

export function material(code: string): MaterialInfo {
  return BY_CODE.get(code as MaterialCode) ?? { code: "LAINNYA", label: code, short: code, examples: "", color: "#8a8a85", price: 0 };
}

export const GRADES: { code: GradeCode; label: string; hint: string; factor: number }[] = [
  { code: "A", label: "Bersih", hint: "Sudah dipilah, kering, tanpa sisa isi", factor: 1 },
  { code: "B", label: "Cukup bersih", hint: "Dipilah, sebagian masih berlabel atau basah", factor: 0.85 },
  { code: "C", label: "Campur", hint: "Belum dipilah rapi, ada material lain", factor: 0.65 },
];

export function gradeLabel(code: string): string {
  return GRADES.find((g) => g.code === code)?.label ?? code;
}

/** Harga usulan kasir: harga acuan × faktor kualitas, dibulatkan ke Rp50. */
export function suggestPrice(code: string, grade: string): number {
  const base = material(code).price;
  const f = GRADES.find((g) => g.code === grade)?.factor ?? 1;
  return Math.round((base * f) / 50) * 50;
}

/** Nilai barang dari berat (gram) dan harga per kg, dibulatkan ke rupiah. */
export function lineTotal(weightG: number, pricePerKg: number): number {
  return Math.round((weightG * pricePerKg) / 1000);
}

export const ORDER_STATUS: Record<string, { label: string; tone: "warn" | "ok" | "idle" | "bad" }> = {
  MENUNGGU: { label: "Menunggu konfirmasi", tone: "warn" },
  DISIAPKAN: { label: "Siap diambil", tone: "ok" },
  SELESAI: { label: "Selesai", tone: "idle" },
  DIBATALKAN: { label: "Dibatalkan", tone: "bad" },
};

export const SALE_STATE_LABEL: Record<string, string> = {
  TERSEDIA: "Dijual",
  DIPESAN: "Dipesan",
  TERJUAL: "Terjual",
  DITARIK: "Ditarik",
};

/** Batas keyakinan kamera agar jenis dianggap "dicek kamera". */
export const CV_CONFIDENT = 0.7;

export type CvTop = { label: string; p: number }[] | null;

/** Apakah hasil kamera mendukung jenis yang dipilih operator. */
export function cameraAgrees(cvTop: CvTop, code: string): { agrees: boolean; p: number | null; label: string | null } {
  const top = cvTop?.[0];
  if (!top) return { agrees: false, p: null, label: null };
  return { agrees: top.label === code && top.p >= CV_CONFIDENT, p: top.p, label: top.label };
}

/** Jarak dua titik di bumi dalam km (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function km(d: number): string {
  return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`;
}

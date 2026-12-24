/** Jenis material. Berkas ini bebas dari server agar bisa dipakai di peramban juga. */
export type MaterialCode = "PET_BENING" | "PET_WARNA" | "HDPE" | "KARDUS" | "LOGAM" | "PLASTIK_CAMPUR";

export type MaterialInfo = {
  code: MaterialCode;
  slug: string;
  name: string;
  short: string;
  group: "Plastik" | "Kertas" | "Logam";
  /** Contoh barang, untuk orang yang baru pertama memilah. */
  examples: string;
  image: string;
  color: string;
  refPriceRp: number;
  toleranceBp: number;
  needsMoisture: boolean;
  sipsnCode: string;
};

export const MATERIALS: MaterialInfo[] = [
  { code: "PET_BENING", slug: "pet-bening", name: "Botol PET bening", short: "PET bening", group: "Plastik", examples: "Botol air mineral", image: "/gambar/material/pet-bening.webp", color: "#0fa3b1", refPriceRp: 5200, toleranceBp: 200, needsMoisture: false, sipsnCode: "Plastik" },
  { code: "PET_WARNA", slug: "pet-warna", name: "Botol PET warna", short: "PET warna", group: "Plastik", examples: "Botol soda dan teh", image: "/gambar/material/pet-warna.webp", color: "#0b7a3b", refPriceRp: 2900, toleranceBp: 200, needsMoisture: false, sipsnCode: "Plastik" },
  { code: "HDPE", slug: "hdpe", name: "Plastik keras HDPE", short: "HDPE", group: "Plastik", examples: "Jeriken, botol sabun", image: "/gambar/material/hdpe.webp", color: "#257de0", refPriceRp: 4600, toleranceBp: 200, needsMoisture: false, sipsnCode: "Plastik" },
  { code: "KARDUS", slug: "kardus", name: "Kardus dan kertas", short: "Kardus", group: "Kertas", examples: "Kardus, koran, kertas", image: "/gambar/material/kardus.webp", color: "#b8702f", refPriceRp: 2100, toleranceBp: 400, needsMoisture: true, sipsnCode: "Kertas/Karton" },
  { code: "LOGAM", slug: "logam", name: "Kaleng dan logam", short: "Logam", group: "Logam", examples: "Kaleng minuman, tutup", image: "/gambar/material/logam.webp", color: "#6a4ce2", refPriceRp: 12500, toleranceBp: 150, needsMoisture: false, sipsnCode: "Logam" },
  { code: "PLASTIK_CAMPUR", slug: "plastik-campur", name: "Plastik campur", short: "Plastik campur", group: "Plastik", examples: "Saset, gelas, kresek", image: "/gambar/material/plastik-campur.webp", color: "#f2a600", refPriceRp: 900, toleranceBp: 300, needsMoisture: false, sipsnCode: "Plastik" },
];

/** Warna penanda untuk nama warna barang pada profil kualitas. */
const ITEM_COLOR: Record<string, string> = { bening: "#cfe9ec", kebiruan: "#a8d2ea", putih: "#dde3df", biru: "#3b7bd6", hijau: "#2a8c5c", cokelat: "#8a5a32", merah: "#d04a3c", kuning: "#f0b429", hitam: "#33403e", campur: "#a9b5af" };
export const itemColor = (name: string): string => ITEM_COLOR[name.toLowerCase()] ?? "#a9b5af";

export const MATERIAL_CODES = MATERIALS.map((m) => m.code) as [MaterialCode, ...MaterialCode[]];
const BY_CODE = new Map(MATERIALS.map((m) => [m.code as string, m]));
const BY_SLUG = new Map(MATERIALS.map((m) => [m.slug, m]));

export function material(code: string): MaterialInfo {
  return BY_CODE.get(code) ?? MATERIALS[MATERIALS.length - 1];
}
export function materialBySlug(slug: string | null | undefined): MaterialInfo | null {
  return (slug && (BY_SLUG.get(slug) ?? BY_CODE.get(slug))) || null;
}
export function isMaterialCode(x: unknown): x is MaterialCode {
  return typeof x === "string" && BY_CODE.has(x);
}

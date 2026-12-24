/** Saringan dasbor daerah di alamat halaman. Aman dipakai di peramban dan server. */
import { DISTRICTS } from "./geo";
import { materialBySlug } from "./materials";

export const PERIODS = [["1", "Bulan ini"], ["3", "3 bulan"], ["6", "6 bulan"], ["12", "1 tahun"]] as const;
export type RegionQuery = { bulan: string; kecamatan: string; jenis: string };
/** Pilihan terakhir disimpan supaya tetap sama saat pindah menu. */
export const REGION_COOKIE = "cs-daerah";
const KEYS = ["bulan", "kecamatan", "jenis"] as const;

export function readRegionQuery(raw: Record<string, string | undefined>, saved?: string): RegionQuery {
  const from: Record<string, string | undefined> = KEYS.some((k) => raw[k] !== undefined) ? raw : Object.fromEntries(new URLSearchParams(saved ?? ""));
  return {
    bulan: PERIODS.some(([k]) => k === from.bulan) ? from.bulan! : "3",
    kecamatan: DISTRICTS.some((d) => d.name === from.kecamatan) ? from.kecamatan! : "",
    jenis: materialBySlug(from.jenis)?.slug ?? "",
  };
}
export const regionSearch = (q: RegionQuery): string => new URLSearchParams(KEYS.filter((k) => q[k]).map((k) => [k, q[k]])).toString();

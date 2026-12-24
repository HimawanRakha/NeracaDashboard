/** Label tampilan untuk pilihan tetap di basis data. */
import type { RoleName } from "./access";

export const UNIT_TYPE_LABEL: Record<string, string> = { BANK_SAMPAH: "Bank sampah", TPS3R: "TPS3R", PENGEPUL: "Pengepul", RECYCLER: "Recycler", PEMERINTAH: "Pemerintah daerah" };
export const ROLE_LABEL: Record<RoleName, string> = { PEMASOK: "Pemasok", PENGEPUL: "Pengepul", RECYCLER: "Recycler", PEMERINTAH: "Pemerintah", ADMIN: "Admin" };
export const TIER_LABEL: Record<string, string> = { BERSIH: "Bersih", CUKUP: "Cukup bersih", CAMPUR: "Campur" };
export const SOURCE_LABEL: Record<string, string> = { TIMBANGAN: "Timbangan terhubung", DIKETIK: "Diketik" };
export const DEPOSIT_SOURCE_LABEL: Record<string, string> = { NASABAH: "Setoran nasabah", HASIL_PILAH: "Hasil pilah TPS3R", BELI_LUAR: "Beli dari luar" };
export const PAY_LABEL: Record<string, string> = { TABUNGAN: "Masuk tabungan", TUNAI: "Tunai", TANPA: "Tanpa bayar" };
export const MOVE_LABEL: Record<string, string> = { SETORAN: "Setoran masuk", TERIMA: "Terima kiriman", KIRIM: "Kirim barang", OPNAME: "Opname", KOREKSI: "Pembatalan" };
export const REASON_LABEL: Record<string, string> = { SUSUT: "Susut", MENGERING: "Mengering", SALAH_CATAT: "Salah catat", LAINNYA: "Lainnya" };
export const ORDER_LABEL: Record<string, string> = { MENUNGGU: "Menunggu persetujuan", DISETUJUI: "Siap diambil", DIKIRIM: "Dalam perjalanan", SELESAI: "Diterima", DITOLAK: "Ditolak", DIBATALKAN: "Dibatalkan" };
export const FLAG_LABEL: Record<string, string> = { SELISIH_BERAT: "Selisih berat", OPNAME_BESAR: "Koreksi stok besar", KELUHAN_MUTU: "Keluhan mutu" };
export const FLAG_STATUS_LABEL: Record<string, string> = { BARU: "Baru", DITINJAU: "Ditinjau", SELESAI: "Selesai" };
export const ENGINE_LABEL: Record<string, string> = { GEMINI: "AI Gemini", LOKAL: "AI lokal", MANUAL: "Dinilai petugas" };
export const UNIT_STATUS_LABEL: Record<string, string> = { MENUNGGU: "Menunggu verifikasi", AKTIF: "Terverifikasi", DITOLAK: "Ditolak", NONAKTIF: "Nonaktif" };
export const STRATEGY_LABEL: Record<string, string> = { TERMURAH: "Termurah", TERDEKAT: "Terdekat", TERPERCAYA: "Paling terpercaya" };
export const TEST_LABEL: Record<string, string> = { NERACA_STOK: "Neraca stok", SELISIH_RESI: "Selisih resi", AKURASI_AI: "Akurasi AI kualitas", KALIBRASI_TIMBANGAN: "Kalibrasi timbangan", REKOMENDASI: "Rekomendasi" };

/** Lembaga contoh. Semua nama fiktif; lokasinya perkiraan titik di tiap kecamatan Surabaya. */
import type { UnitType } from "@prisma/client";
import type { MaterialCode } from "../../lib/materials";

export type UnitSeed = {
  code: string; type: UnitType; name: string; district: string; address: string; dLat: number; dLng: number; phone: string; openHours: string; about?: string;
  /** Rata-rata kg masuk per hari buka. */ size?: number;
  /** Peluang buka per hari, Minggu sampai Sabtu. */ days?: number[];
  /** Timbangan terhubung: id stasiun, sensor kadar air, dan porsi berat yang lewat timbangan. */ scale?: { id: string; moisture: boolean; use: number };
  /** Mutu dasar 0–1 dan ketelitian berat kirim. */ clean?: number; care?: number; mix?: Partial<Record<MaterialCode, number>>; customers?: number;
};

const SAT = [0, 1, 1, 1, 1, 1, 1];
const MID = [0, 0, 1, 0, 1, 0, 1];
const ALL = [0.5, 1, 1, 1, 1, 1, 1];

export const UNITS: UnitSeed[] = [
  { code: "BS-RUNGKUT-01", type: "BANK_SAMPAH", name: "Bank Sampah Daun Muda", district: "Rungkut", address: "Jl. Daun Muda 12, Kel. Kalirungkut", dLat: 0.004, dLng: -0.003, phone: "0800-1000-101", openHours: "Senin–Sabtu, 08.00–15.00", about: "Dikelola warga 9 RT. Botol dipilah per warna sejak dari rumah.", size: 96, days: SAT, scale: { id: "TB-01", moisture: true, use: 0.96 }, clean: 0.9, care: 0.96, customers: 84 },
  { code: "BS-WONOKROMO-01", type: "BANK_SAMPAH", name: "Bank Sampah Kali Jernih", district: "Wonokromo", address: "Jl. Kali Jernih 5, Kel. Jagir", dLat: -0.003, dLng: 0.004, phone: "0800-1000-102", openHours: "Senin–Sabtu, 08.00–14.00", about: "Melayani kampung tepi kali, setoran terbanyak botol dan kardus.", size: 72, days: SAT, scale: { id: "TB-02", moisture: true, use: 0.92 }, clean: 0.86, care: 0.93, customers: 66 },
  { code: "BS-GUBENG-01", type: "BANK_SAMPAH", name: "Bank Sampah Pagi Cerah", district: "Gubeng", address: "Jl. Pagi Cerah 21, Kel. Mojo", dLat: 0.002, dLng: 0.006, phone: "0800-1000-103", openHours: "Senin–Sabtu, 07.30–13.00", size: 64, days: SAT, scale: { id: "TB-03", moisture: false, use: 0.9 }, clean: 0.84, care: 0.92, customers: 58 },
  { code: "BS-SUKOLILO-01", type: "BANK_SAMPAH", name: "Bank Sampah Lumbung Botol", district: "Sukolilo", address: "Jl. Lumbung Botol 8, Kel. Keputih", dLat: 0.001, dLng: -0.008, phone: "0800-1000-104", openHours: "Senin–Sabtu, 08.00–15.00", about: "Dekat kampus dan kos, sehingga botol PET bening paling banyak.", size: 88, days: SAT, scale: { id: "TB-04", moisture: false, use: 0.94 }, clean: 0.92, care: 0.95, mix: { PET_BENING: 0.4, KARDUS: 0.22 }, customers: 71 },
  { code: "BS-TEGALSARI-01", type: "BANK_SAMPAH", name: "Bank Sampah Rukun Pilah", district: "Tegalsari", address: "Jl. Rukun Pilah 3, Kel. Keputran", dLat: -0.002, dLng: 0.003, phone: "0800-1000-105", openHours: "Selasa, Kamis, Sabtu, 08.00–14.00", size: 70, days: MID, clean: 0.76, care: 0.82, customers: 44 },
  { code: "BS-WIYUNG-01", type: "BANK_SAMPAH", name: "Bank Sampah Taman Telaga", district: "Wiyung", address: "Jl. Taman Telaga 17, Kel. Babatan", dLat: 0.003, dLng: -0.005, phone: "0800-1000-106", openHours: "Senin–Sabtu, 08.00–14.00", size: 58, days: SAT, scale: { id: "TB-05", moisture: false, use: 0.88 }, clean: 0.88, care: 0.93, customers: 49 },
  { code: "BS-TANDES-01", type: "BANK_SAMPAH", name: "Bank Sampah Sawo Kecik", district: "Tandes", address: "Jl. Sawo Kecik 9, Kel. Manukan", dLat: 0.002, dLng: 0.002, phone: "0800-1000-107", openHours: "Selasa, Kamis, Sabtu, 08.00–13.00", size: 66, days: MID, clean: 0.72, care: 0.8, customers: 38 },
  { code: "BS-KENJERAN-01", type: "BANK_SAMPAH", name: "Bank Sampah Pesisir Bersih", district: "Kenjeran", address: "Jl. Pesisir Bersih 2, Kel. Tambak Wedi", dLat: -0.004, dLng: 0.002, phone: "0800-1000-108", openHours: "Senin–Sabtu, 08.00–14.00", size: 54, days: SAT, clean: 0.68, care: 0.78, mix: { PLASTIK_CAMPUR: 0.3 }, customers: 41 },
  { code: "BS-KARANGPIL-01", type: "BANK_SAMPAH", name: "Bank Sampah Karang Asri", district: "Karang Pilang", address: "Jl. Karang Asri 30, Kel. Kedurus", dLat: 0.005, dLng: 0.002, phone: "0800-1000-109", openHours: "Senin–Sabtu, 08.00–14.00", size: 52, days: SAT, scale: { id: "TB-06", moisture: false, use: 0.86 }, clean: 0.82, care: 0.9, customers: 46 },
  { code: "BS-SEMAMPIR-01", type: "BANK_SAMPAH", name: "Bank Sampah Tunas Ampelan", district: "Semampir", address: "Jl. Tunas Ampelan 6, Kel. Sidotopo", dLat: -0.003, dLng: 0.001, phone: "0800-1000-110", openHours: "Selasa, Kamis, Sabtu, 08.00–13.00", size: 60, days: MID, clean: 0.7, care: 0.79, customers: 33 },
  { code: "TPS-JAMBANGAN-01", type: "TPS3R", name: "TPS3R Sumber Pilah", district: "Jambangan", address: "Jl. Sumber Pilah 1, Kel. Pagesangan", dLat: 0.002, dLng: 0.003, phone: "0800-1000-201", openHours: "Setiap hari, 06.00–15.00", about: "Memilah sampah dari 1.200 rumah. Hasil pilah dipres di tempat.", size: 230, days: ALL, scale: { id: "TB-07", moisture: true, use: 0.97 }, clean: 0.8, care: 0.95 },
  { code: "TPS-MULYOREJO-01", type: "TPS3R", name: "TPS3R Tirta Makmur", district: "Mulyorejo", address: "Jl. Tirta Makmur 14, Kel. Kalisari", dLat: -0.004, dLng: 0.004, phone: "0800-1000-202", openHours: "Senin–Sabtu, 06.00–14.00", size: 190, days: SAT, scale: { id: "TB-08", moisture: false, use: 0.93 }, clean: 0.76, care: 0.92 },
  { code: "TPS-BENOWO-01", type: "TPS3R", name: "TPS3R Bumi Resik", district: "Benowo", address: "Jl. Bumi Resik 4, Kel. Kandangan", dLat: 0.003, dLng: -0.004, phone: "0800-1000-203", openHours: "Senin–Sabtu, 06.00–14.00", size: 170, days: SAT, clean: 0.66, care: 0.76 },
  { code: "TPS-GAYUNGAN-01", type: "TPS3R", name: "TPS3R Rejo Pilah", district: "Gayungan", address: "Jl. Rejo Pilah 10, Kel. Dukuh Menanggal", dLat: 0.001, dLng: 0.004, phone: "0800-1000-204", openHours: "Setiap hari, 06.00–15.00", size: 180, days: ALL, scale: { id: "TB-09", moisture: true, use: 0.95 }, clean: 0.83, care: 0.94 },
  { code: "PGL-ASEMROWO-01", type: "PENGEPUL", name: "CV Timur Daur", district: "Asemrowo", address: "Jl. Timur Daur 88, Kel. Genting Kalianak", dLat: 0.003, dLng: 0.002, phone: "0800-1000-301", openHours: "Senin–Sabtu, 07.00–16.00", about: "Gudang 600 m2, mengumpulkan dari bank sampah lalu mengirim ke pabrik.", scale: { id: "TB-10", moisture: false, use: 1 }, clean: 0.86, care: 0.95 },
  { code: "PGL-SAWAHAN-01", type: "PENGEPUL", name: "UD Karya Pilah", district: "Sawahan", address: "Jl. Karya Pilah 45, Kel. Petemon", dLat: 0.002, dLng: -0.002, phone: "0800-1000-302", openHours: "Senin–Sabtu, 07.00–16.00", scale: { id: "TB-11", moisture: false, use: 0.9 }, clean: 0.8, care: 0.9 },
  { code: "PGL-SIMOKERTO-01", type: "PENGEPUL", name: "UD Sinar Kumpul", district: "Simokerto", address: "Jl. Sinar Kumpul 19, Kel. Kapasan", dLat: -0.001, dLng: 0.002, phone: "0800-1000-303", openHours: "Senin–Sabtu, 07.00–15.00", clean: 0.72, care: 0.82 },
  { code: "PGL-TAMBAKSARI-01", type: "PENGEPUL", name: "CV Gudang Rapi", district: "Tambaksari", address: "Jl. Gudang Rapi 7, Kel. Pacarkeling", dLat: 0.002, dLng: -0.003, phone: "0800-1000-304", openHours: "Senin–Sabtu, 07.00–16.00", clean: 0.78, care: 0.86 },
  { code: "RCY-PAKAL-01", type: "RECYCLER", name: "PT Serpih Plastik Nusa", district: "Pakal", address: "Kawasan gudang Serpih Nusa, Kel. Sumberrejo", dLat: 0.002, dLng: 0.004, phone: "0800-1000-401", openHours: "Senin–Sabtu, 07.00–17.00", about: "Mengolah botol PET dan HDPE menjadi serpih plastik.", scale: { id: "TB-12", moisture: false, use: 1 }, clean: 0.9, care: 0.98 },
  { code: "RCY-LAKARSANTR-01", type: "RECYCLER", name: "PT Kertas Putar Raya", district: "Lakarsantri", address: "Kawasan gudang Putar Raya, Kel. Lidah Kulon", dLat: 0.004, dLng: 0.001, phone: "0800-1000-402", openHours: "Senin–Sabtu, 07.00–17.00", about: "Mengolah kardus dan kertas bekas menjadi bubur kertas.", scale: { id: "TB-13", moisture: true, use: 1 }, clean: 0.9, care: 0.98 },
  { code: "RCY-GUNUNGANYA-01", type: "RECYCLER", name: "PT Lebur Logam Wetan", district: "Gunung Anyar", address: "Kawasan gudang Lebur Wetan, Kel. Rungkut Menanggal", dLat: 0.001, dLng: -0.004, phone: "0800-1000-403", openHours: "Senin–Jumat, 07.00–16.00", about: "Melebur kaleng dan logam bekas.", clean: 0.9, care: 0.97 },
  { code: "DLH-GENTENG-01", type: "PEMERINTAH", name: "Dinas Lingkungan Hidup (contoh)", district: "Genteng", address: "Kantor contoh, Kec. Genteng", dLat: 0, dLng: 0, phone: "0800-1000-501", openHours: "Senin–Jumat, 08.00–16.00" },
];

/** Bobot jenis untuk bank sampah dan TPS3R bila tidak diatur sendiri. */
export const MIX: Record<"BANK_SAMPAH" | "TPS3R", Record<MaterialCode, number>> = {
  BANK_SAMPAH: { PET_BENING: 0.24, PET_WARNA: 0.1, HDPE: 0.13, KARDUS: 0.31, LOGAM: 0.07, PLASTIK_CAMPUR: 0.15 },
  TPS3R: { PET_BENING: 0.19, PET_WARNA: 0.09, HDPE: 0.12, KARDUS: 0.34, LOGAM: 0.06, PLASTIK_CAMPUR: 0.2 },
};

export const FIRST = ["Siti", "Agus", "Dewi", "Budi", "Rina", "Joko", "Sri", "Hadi", "Nur", "Eko", "Wati", "Yanto", "Lestari", "Imam", "Ratna", "Slamet", "Endang", "Bambang", "Tutik", "Rudi", "Yuli", "Anton", "Mira", "Fajar", "Ningsih", "Dedi", "Lilis", "Arif", "Umi", "Heri", "Indah", "Teguh", "Suparmi", "Wahyu", "Kartini", "Gatot", "Murni", "Dian", "Sulastri", "Rahmat"];
export const LAST = ["Aminah", "Santoso", "Rahayu", "Wibowo", "Puspita", "Prasetyo", "Hartono", "Utami", "Setiawan", "Kusuma", "Handayani", "Susilo", "Permata", "Nugroho", "Anggraini", "Suryadi", "Wulandari", "Mulyono", "Safitri", "Purnomo", "Astuti", "Hidayat", "Maharani", "Firmansyah", "Yuliani", "Basuki", "Oktavia", "Saputra", "Lestari", "Gunawan"];

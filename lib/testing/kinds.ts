import type { TestKind } from "@prisma/client";

export type KindMeta = {
  kind: TestKind;
  table: string; // tujuan di proposal
  codePrefix: string; // UJI-<prefix>-NN
  title: string;
  how: "manual" | "auto" | "upload";
  description: string;
  defaultConfig: Record<string, unknown>;
  needsStation?: boolean;
};

export const TEST_KINDS: KindMeta[] = [
  {
    kind: "SCALE_ACCURACY",
    table: "Tabel L1.1",
    codePrefix: "L1.1",
    title: "Galat timbangan",
    how: "manual",
    description: "Pilih beban acuan, letakkan di timbangan, lalu simpan. Lima ulangan per beban.",
    defaultConfig: { loadsG: [500, 1000, 2000, 5000, 10000], repetitions: 5 },
    needsStation: true,
  },
  {
    kind: "SCALE_STABILITY",
    table: "Tabel L1.2",
    codePrefix: "L1.2",
    title: "Kestabilan timbangan",
    how: "manual",
    description: "Beban 5 kg didiamkan 10 menit; aplikasi merekam otomatis setiap menit.",
    defaultConfig: { loadG: 5000, minutes: 10 },
    needsStation: true,
  },
  {
    kind: "OFFLINE_QUEUE",
    table: "Tabel L1.2",
    codePrefix: "L1.2",
    title: "Antrean dan kirim ulang",
    how: "auto",
    description: "Putus koneksi stasiun selama 10 penimbangan, nyalakan lagi, lalu tarik rekaman dari stasiun.",
    defaultConfig: { weighings: 10, resendThresholdSec: 10 },
    needsStation: true,
  },
  {
    kind: "CHAIN_TRACE",
    table: "Subbab 3.1",
    codePrefix: "3.1-RANTAI",
    title: "Rantai pasok",
    how: "auto",
    description: "20 batch melalui 2 bank sampah → 1 pengepul → 1 recycler, lalu setiap batch ditelusuri.",
    defaultConfig: { batches: 20 },
  },
  {
    kind: "ANOMALY_DETECTION",
    table: "Tabel L1.3",
    codePrefix: "L1.3",
    title: "Anomali disisipkan",
    how: "auto",
    description: "Menyisipkan setiap jenis anomali V1–V7 dan batch kontrol, lalu membandingkan status harapan dan hasil.",
    defaultConfig: { controlBatches: 5 },
  },
  {
    kind: "DOUBLE_CLAIM",
    table: "Tabel L1.3",
    codePrefix: "L1.3",
    title: "Klaim ganda",
    how: "auto",
    description: "Dua klaim serentak atas batch yang sama untuk tujuan yang sama; klaim kedua harus ditolak.",
    defaultConfig: { pairs: 5 },
  },
  {
    kind: "CV_EVAL",
    table: "Tabel L1.4",
    codePrefix: "L1.4",
    title: "Computer vision",
    how: "upload",
    description: "Unggah foto uji berlabel; aplikasi menjalankan model atas setiap foto dan menghitung precision, recall, F1.",
    defaultConfig: {},
  },
  {
    kind: "MATCHING",
    table: "Tabel L1.5",
    codePrefix: "L1.5",
    title: "Pencocokan",
    how: "auto",
    description: "Membuat stok lot skenario lalu mencatat rekomendasi pembeli beserta skor dan alasannya.",
    defaultConfig: {},
  },
  {
    kind: "RECORDING_TIME",
    table: "Subbab 3.1",
    codePrefix: "3.1-WAKTU",
    title: "Waktu pencatatan",
    how: "auto",
    description: "Mengambil durasi alur A (layar dibuka hingga QR terbit) dari setiap transaksi sejak uji dibuka.",
    defaultConfig: {},
  },
  {
    kind: "INTEGRATION",
    table: "Subbab 3.1",
    codePrefix: "3.1-TKT4",
    title: "Integrasi alat asli (TKT 4)",
    how: "manual",
    description: "10 transaksi dengan stasiun timbang asli; rekam setiap batch setelah statusnya final.",
    defaultConfig: { transactions: 10 },
    needsStation: true,
  },
];

export const KIND_META: Record<TestKind, KindMeta> = Object.fromEntries(TEST_KINDS.map((k) => [k.kind, k])) as Record<TestKind, KindMeta>;

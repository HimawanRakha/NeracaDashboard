/**
 * Seed NERACA: unit, stasiun (kunci API ditulis ke tools/.station-keys.json), kategori, akun per peran,
 * versi aturan awal, kebutuhan pembeli, unit/stasiun uji untuk Pusat uji, dan data fiktif untuk dasbor.
 * Jalankan: npm run db:seed   (SEED_DEMO=0 untuk melewati data fiktif)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import bcrypt from "bcryptjs";
import { PrismaClient, type Grade, type Role, type UnitType } from "@prisma/client";
import { generateApiKey, ingestReadings } from "../lib/readings";
import { withTx, type Actor } from "../lib/audit";
import { createBatch } from "../lib/batches";
import { sendHandoff, receiveHandoff } from "../lib/handoffs";
import { createLot } from "../lib/lots";
import { createClaim } from "../lib/claims";
import { savePhoto } from "../lib/photos";
import { syntheticImage, rng } from "../lib/testing/fixtures";
import { createHash } from "node:crypto";
import { phashFromBuffer } from "../lib/phash";
import { acceptOrder, addToCart, cancelOrder, checkout, completeOrder, createListing, weighOrderItem, withdrawListing } from "../lib/market/orders";
import { suggestPrice, MATERIALS } from "../lib/market/catalog";

const prisma = new PrismaClient();
if (existsSync(".env")) loadEnvFile(".env");
// Kata sandi akun contoh hanya dari .env (tidak pernah ditulis di kode yang dikomit).
const PASSWORD = process.env.SEED_PASSWORD ?? "";
if (!PASSWORD) throw new Error("SEED_PASSWORD belum diisi. Salin .env.example ke .env lalu isi kata sandi akun contoh.");
const KEYS_FILE = path.resolve(process.env.STATION_KEYS_FILE || "tools/.station-keys.json");

type UnitSeed = { code: string; type: UnitType; name: string; region: string; lat: number; lng: number; isTest?: boolean; address?: string; photoUrl?: string; openHours?: string };

const UNITS: UnitSeed[] = [
  // Penjual di pasar (nama dan alamat fiktif; koordinat perkiraan di tiap kecamatan).
  { code: "BS-SDA-01", type: "BANK_SAMPAH", name: "Bank Sampah Sekar Melati", region: "Sidoarjo", lat: -7.4478, lng: 112.7183, address: "Kel. Sidokare, Kec. Sidoarjo", photoUrl: "/foto/toko/toko-5.webp", openHours: "Senin–Sabtu, 08.00–15.00" },
  { code: "BS-SDA-02", type: "BANK_SAMPAH", name: "Bank Sampah Gemah Ripah", region: "Candi, Sidoarjo", lat: -7.4925, lng: 112.7096, address: "Desa Sugihwaras, Kec. Candi", photoUrl: "/foto/toko/toko-4.webp", openHours: "Senin–Jumat, 08.00–14.00" },
  { code: "TPS3R-SDA-01", type: "TPS3R", name: "TPS3R Sumber Rejeki", region: "Waru, Sidoarjo", lat: -7.3517, lng: 112.7279, address: "Desa Kepuh Kiriman, Kec. Waru", photoUrl: "/foto/toko/toko-1.webp", openHours: "Setiap hari, 07.00–16.00" },
  { code: "TPS3R-SDA-02", type: "TPS3R", name: "TPS3R Bumi Lestari", region: "Taman, Sidoarjo", lat: -7.3545, lng: 112.6905, address: "Desa Bebekan, Kec. Taman", photoUrl: "/foto/toko/toko-2.webp", openHours: "Senin–Sabtu, 07.00–15.00" },
  { code: "TPS3R-SDA-03", type: "TPS3R", name: "TPS3R Tunas Hijau", region: "Sukodono, Sidoarjo", lat: -7.402, lng: 112.674, address: "Desa Suruh, Kec. Sukodono", photoUrl: "/foto/toko/toko-6.webp", openHours: "Senin–Sabtu, 07.00–15.00" },
  { code: "BS-SDA-03", type: "BANK_SAMPAH", name: "Bank Sampah Mekar Sari", region: "Buduran, Sidoarjo", lat: -7.424, lng: 112.739, address: "Desa Siwalanpanji, Kec. Buduran", photoUrl: "/foto/toko/toko-8.webp", openHours: "Selasa–Sabtu, 09.00–14.00" },
  { code: "BS-SDA-04", type: "BANK_SAMPAH", name: "Bank Sampah Berkah Resik", region: "Tanggulangin, Sidoarjo", lat: -7.506, lng: 112.702, address: "Desa Kalitengah, Kec. Tanggulangin", photoUrl: "/foto/toko/toko-3.webp", openHours: "Senin–Sabtu, 08.00–15.00" },
  { code: "TPS3R-SDA-04", type: "TPS3R", name: "TPS3R Delta Asri", region: "Krian, Sidoarjo", lat: -7.4095, lng: 112.585, address: "Desa Tropodo, Kec. Krian", photoUrl: "/foto/toko/toko-7.webp", openHours: "Setiap hari, 07.00–16.00" },
  { code: "BS-SDA-05", type: "BANK_SAMPAH", name: "Bank Sampah Bahari Sedati", region: "Sedati, Sidoarjo", lat: -7.395, lng: 112.753, address: "Desa Pabean, Kec. Sedati", photoUrl: "/foto/toko/toko-9.webp", openHours: "Senin–Jumat, 08.00–14.00" },
  { code: "TPS3R-SDA-05", type: "TPS3R", name: "TPS3R Porong Mandiri", region: "Porong, Sidoarjo", lat: -7.539, lng: 112.688, address: "Desa Juwet Kenongo, Kec. Porong", photoUrl: "/foto/barang/kardus-6.webp", openHours: "Senin–Sabtu, 07.00–15.00" },
  { code: "BS-SDA-06", type: "BANK_SAMPAH", name: "Bank Sampah Wonoayu Resik", region: "Wonoayu, Sidoarjo", lat: -7.4225, lng: 112.633, address: "Desa Simoketawang, Kec. Wonoayu", photoUrl: "/foto/barang/campuran-3.webp", openHours: "Senin–Sabtu, 08.00–15.00" },
  // Pembeli
  { code: "PG-SDA-01", type: "PENGEPUL", name: "Pengepul Sinar Jaya", region: "Buduran, Sidoarjo", lat: -7.428, lng: 112.723, address: "Desa Banjarkemantren, Kec. Buduran" },
  { code: "RC-SDA-01", type: "RECYCLER", name: "ROBRIES Gedangan", region: "Gedangan, Sidoarjo", lat: -7.3925, lng: 112.7286, address: "Kec. Gedangan, Sidoarjo" },
  { code: "PG-SDA-02", type: "PENGEPUL", name: "Pengepul Maju Bersama", region: "Krian, Sidoarjo", lat: -7.4105, lng: 112.5905, address: "Desa Sidomulyo, Kec. Krian" },
  { code: "RC-MJK-01", type: "RECYCLER", name: "Recycler PET Mojokerto", region: "Mojokerto", lat: -7.4722, lng: 112.4338 },
  { code: "RC-PSR-01", type: "RECYCLER", name: "Recycler HDPE Pasuruan", region: "Pasuruan", lat: -7.6453, lng: 112.9075 },
  // Unit fiktif untuk skenario Pusat uji
  { code: "BS-UJI-01", type: "BANK_SAMPAH", name: "Bank Sampah Uji 1", region: "Lab NERACA", lat: -7.282, lng: 112.795, isTest: true },
  { code: "BS-UJI-02", type: "BANK_SAMPAH", name: "Bank Sampah Uji 2", region: "Lab NERACA", lat: -7.29, lng: 112.78, isTest: true },
  { code: "BS-UJI-03", type: "BANK_SAMPAH", name: "Bank Sampah Uji Anomali", region: "Lab NERACA", lat: -7.295, lng: 112.77, isTest: true },
  { code: "PG-UJI-01", type: "PENGEPUL", name: "Pengepul Uji 1", region: "Lab NERACA", lat: -7.3, lng: 112.76, isTest: true },
  { code: "PG-UJI-02", type: "PENGEPUL", name: "Pengepul Uji 2", region: "Lab NERACA", lat: -7.32, lng: 112.74, isTest: true },
  { code: "RC-UJI-01", type: "RECYCLER", name: "Recycler Uji 1", region: "Lab NERACA", lat: -7.33, lng: 112.73, isTest: true },
  { code: "RC-UJI-02", type: "RECYCLER", name: "Recycler Uji 2", region: "Lab NERACA", lat: -7.36, lng: 112.7, isTest: true },
];

const STATIONS: { id: string; unit: string; capacityG: number; isSimulator: boolean }[] = [
  { id: "BS-01", unit: "BS-SDA-01", capacityG: 20_000, isSimulator: false },
  { id: "BS-02", unit: "BS-SDA-02", capacityG: 20_000, isSimulator: false },
  { id: "TPS-01", unit: "TPS3R-SDA-01", capacityG: 20_000, isSimulator: false },
  { id: "TPS-02", unit: "TPS3R-SDA-02", capacityG: 20_000, isSimulator: false },
  { id: "TPS-03", unit: "TPS3R-SDA-03", capacityG: 20_000, isSimulator: false },
  { id: "BS-03", unit: "BS-SDA-03", capacityG: 20_000, isSimulator: false },
  { id: "BS-04", unit: "BS-SDA-04", capacityG: 20_000, isSimulator: false },
  { id: "TPS-04", unit: "TPS3R-SDA-04", capacityG: 20_000, isSimulator: false },
  { id: "BS-05", unit: "BS-SDA-05", capacityG: 20_000, isSimulator: false },
  { id: "TPS-05", unit: "TPS3R-SDA-05", capacityG: 20_000, isSimulator: false },
  { id: "BS-06", unit: "BS-SDA-06", capacityG: 20_000, isSimulator: false },
  { id: "PG-01", unit: "PG-SDA-01", capacityG: 300_000, isSimulator: false },
  { id: "RC-01", unit: "RC-SDA-01", capacityG: 1_000_000, isSimulator: false },
  { id: "SIM-BS1", unit: "BS-UJI-01", capacityG: 20_000, isSimulator: true },
  { id: "SIM-BS2", unit: "BS-UJI-02", capacityG: 20_000, isSimulator: true },
  { id: "SIM-BS3", unit: "BS-UJI-03", capacityG: 20_000, isSimulator: true },
  { id: "SIM-PG1", unit: "PG-UJI-01", capacityG: 500_000, isSimulator: true },
  { id: "SIM-PG2", unit: "PG-UJI-02", capacityG: 500_000, isSimulator: true },
  { id: "SIM-RC1", unit: "RC-UJI-01", capacityG: 1_000_000, isSimulator: true },
  { id: "SIM-RC2", unit: "RC-UJI-02", capacityG: 1_000_000, isSimulator: true },
];

// Toleransi susut awal — nilai sementara sampai tim menetapkan (Keputusan terbuka #1), dikalibrasi Bulan 4.
const CATEGORIES = [
  { code: "PET_BENING", name: "PET bening", sipsnCode: "PLASTIK", localTerm: "Botol putih", toleranceBp: 300, priceRpPerKg: 5000 },
  { code: "PET_BERWARNA", name: "PET berwarna", sipsnCode: "PLASTIK", localTerm: "Botol warna", toleranceBp: 300, priceRpPerKg: 2800 },
  { code: "HDPE", name: "HDPE", sipsnCode: "PLASTIK", localTerm: "Kerasan HD", toleranceBp: 300, priceRpPerKg: 4500 },
  { code: "KARDUS_KERTAS", name: "Kardus/kertas", sipsnCode: "KERTAS", localTerm: "Kardus / dus", toleranceBp: 500, priceRpPerKg: 2200 },
  { code: "LOGAM", name: "Logam", sipsnCode: "LOGAM", localTerm: "Kaleng & besi", toleranceBp: 200, priceRpPerKg: 12000 },
  { code: "LAINNYA", name: "Lainnya", sipsnCode: "LAINNYA", localTerm: "Campuran", toleranceBp: 500, priceRpPerKg: 900 },
];

const USERS: { email: string; name: string; role: Role; unit?: string }[] = [
  { email: "admin@neraca.lab", name: "Admin NERACA", role: "ADMIN" },
  { email: "peninjau@neraca.lab", name: "Peninjau NERACA", role: "REVIEWER" },
  { email: "produsen@neraca.lab", name: "Produsen Minuman (pengklaim)", role: "CLAIMANT" },
  { email: "dlh@neraca.lab", name: "DLH Kabupaten (pengklaim)", role: "CLAIMANT" },
  { email: "penguji@neraca.lab", name: "Penguji NERACA", role: "TESTER", unit: "BS-SDA-01" },
  { email: "bs1@neraca.lab", name: "Operator Sekar Melati", role: "OPERATOR", unit: "BS-SDA-01" },
  { email: "bs2@neraca.lab", name: "Operator Gemah Ripah", role: "OPERATOR", unit: "BS-SDA-02" },
  { email: "tps@neraca.lab", name: "Operator TPS3R Sumber Rejeki", role: "OPERATOR", unit: "TPS3R-SDA-01" },
  { email: "pengepul@neraca.lab", name: "Pembeli Sinar Jaya", role: "BUYER", unit: "PG-SDA-01" },
  { email: "recycler@neraca.lab", name: "Pembeli ROBRIES", role: "BUYER", unit: "RC-SDA-01" },
  { email: "pembeli-pg-sda-02@neraca.lab", name: "Pembeli Maju Bersama", role: "BUYER", unit: "PG-SDA-02" },
  { email: "pembeli-rc-mjk@neraca.lab", name: "Pembeli Recycler PET Mojokerto", role: "BUYER", unit: "RC-MJK-01" },
  { email: "pembeli-rc-psr@neraca.lab", name: "Pembeli Recycler HDPE Pasuruan", role: "BUYER", unit: "RC-PSR-01" },
  // Operator kasir untuk penjual tambahan di pasar.
  { email: "op-tps3r-sda-02@neraca.lab", name: "Operator TPS3R Bumi Lestari", role: "OPERATOR", unit: "TPS3R-SDA-02" },
  { email: "op-tps3r-sda-03@neraca.lab", name: "Operator TPS3R Tunas Hijau", role: "OPERATOR", unit: "TPS3R-SDA-03" },
  { email: "op-bs-sda-03@neraca.lab", name: "Operator Mekar Sari", role: "OPERATOR", unit: "BS-SDA-03" },
  { email: "op-bs-sda-04@neraca.lab", name: "Operator Berkah Resik", role: "OPERATOR", unit: "BS-SDA-04" },
  { email: "op-tps3r-sda-04@neraca.lab", name: "Operator TPS3R Delta Asri", role: "OPERATOR", unit: "TPS3R-SDA-04" },
  { email: "op-bs-sda-05@neraca.lab", name: "Operator Bahari Sedati", role: "OPERATOR", unit: "BS-SDA-05" },
  { email: "op-tps3r-sda-05@neraca.lab", name: "Operator TPS3R Porong Mandiri", role: "OPERATOR", unit: "TPS3R-SDA-05" },
  { email: "op-bs-sda-06@neraca.lab", name: "Operator Wonoayu Resik", role: "OPERATOR", unit: "BS-SDA-06" },
  // Operator unit uji: dipakai tes E2E Playwright agar data uji tidak bercampur dengan data pilot.
  { email: "uji-operator@neraca.lab", name: "Operator Bank Sampah Uji", role: "OPERATOR", unit: "BS-UJI-01" },
];

const BUYER_NEEDS: { unit: string; cat: string; minGrade: Grade; minVolumeG: number; radiusKm: number; pricePerKg: number }[] = [
  { unit: "RC-SDA-01", cat: "HDPE", minGrade: "B", minVolumeG: 150_000, radiusKm: 30, pricePerKg: 6_000 },
  { unit: "RC-SDA-01", cat: "PET_BERWARNA", minGrade: "C", minVolumeG: 100_000, radiusKm: 30, pricePerKg: 3_500 },
  // Panel terrazzo menerima HDPE campuran warna (grade C) dalam volume kecil.
  { unit: "RC-SDA-01", cat: "HDPE", minGrade: "C", minVolumeG: 50_000, radiusKm: 30, pricePerKg: 4_800 },
  { unit: "RC-MJK-01", cat: "PET_BENING", minGrade: "A", minVolumeG: 300_000, radiusKm: 50, pricePerKg: 8_000 },
  { unit: "RC-PSR-01", cat: "HDPE", minGrade: "B", minVolumeG: 200_000, radiusKm: 50, pricePerKg: 6_300 },
  // Kebutuhan pembeli fiktif untuk uji MATCHING
  { unit: "RC-UJI-01", cat: "PET_BENING", minGrade: "A", minVolumeG: 50_000, radiusKm: 30, pricePerKg: 8_200 },
  { unit: "RC-UJI-01", cat: "HDPE", minGrade: "B", minVolumeG: 60_000, radiusKm: 30, pricePerKg: 6_500 },
  { unit: "RC-UJI-02", cat: "HDPE", minGrade: "B", minVolumeG: 30_000, radiusKm: 40, pricePerKg: 6_200 },
  { unit: "RC-UJI-02", cat: "KARDUS_KERTAS", minGrade: "C", minVolumeG: 15_000, radiusKm: 25, pricePerKg: 2_300 },
  { unit: "RC-UJI-02", cat: "PET_BENING", minGrade: "B", minVolumeG: 100_000, radiusKm: 40, pricePerKg: 7_600 },
];

function loadKeys(): Record<string, string> {
  if (!existsSync(KEYS_FILE)) return {};
  try {
    return JSON.parse(readFileSync(KEYS_FILE, "utf8"));
  } catch {
    return {};
  }
}

async function main() {
  console.log("› Unit");
  const unitIds = new Map<string, string>();
  for (const u of UNITS) {
    const row = await prisma.unit.upsert({
      where: { code: u.code },
      create: { code: u.code, type: u.type, name: u.name, region: u.region, lat: u.lat, lng: u.lng, isTest: u.isTest ?? false, address: u.address, photoUrl: u.photoUrl, openHours: u.openHours },
      update: { type: u.type, name: u.name, region: u.region, lat: u.lat, lng: u.lng, isTest: u.isTest ?? false, address: u.address, photoUrl: u.photoUrl, openHours: u.openHours },
    });
    unitIds.set(u.code, row.id);
  }

  console.log("› Stasiun timbang");
  const keys = loadKeys();
  for (const s of STATIONS) {
    const existing = await prisma.station.findUnique({ where: { id: s.id } });
    let key = keys[s.id];
    if (!existing || !key) {
      key = generateApiKey(s.id);
      keys[s.id] = key;
    }
    const apiKeyHash = existing && keys[s.id] === key && existing.apiKeyHash && (await bcrypt.compare(key, existing.apiKeyHash)) ? existing.apiKeyHash : await bcrypt.hash(key, 10);
    await prisma.station.upsert({
      where: { id: s.id },
      create: { id: s.id, unitId: unitIds.get(s.unit)!, apiKeyHash, capacityG: s.capacityG, isSimulator: s.isSimulator },
      update: { unitId: unitIds.get(s.unit)!, apiKeyHash, capacityG: s.capacityG, isSimulator: s.isSimulator },
    });
  }
  mkdirSync(path.dirname(KEYS_FILE), { recursive: true });
  writeFileSync(KEYS_FILE, JSON.stringify(keys, null, 2));
  console.log(`  kunci API stasiun disimpan di ${path.relative(process.cwd(), KEYS_FILE)} (jangan dikomit)`);

  console.log("› Kategori material");
  for (const c of CATEGORIES) {
    await prisma.materialCategory.upsert({ where: { code: c.code }, create: c, update: { name: c.name, sipsnCode: c.sipsnCode, localTerm: c.localTerm, priceRpPerKg: c.priceRpPerKg } });
  }

  console.log("› Akun per peran");
  const hash = await bcrypt.hash(PASSWORD, 10);
  const userIds = new Map<string, string>();
  for (const u of USERS) {
    const row = await prisma.user.upsert({
      where: { email: u.email },
      create: { email: u.email, name: u.name, role: u.role, passwordHash: hash, unitId: u.unit ? unitIds.get(u.unit)! : null },
      update: { name: u.name, role: u.role, unitId: u.unit ? unitIds.get(u.unit)! : null },
    });
    userIds.set(u.email, row.id);
  }

  console.log("› Versi aturan awal");
  if (!(await prisma.ruleConfig.findFirst())) {
    await prisma.ruleConfig.create({
      data: {
        version: 1,
        createdById: userIds.get("admin@neraca.lab")!,
        params: {
          phashMaxDistance: 6,
          readingFreshSec: 60,
          readingMaxUseSec: 900,
          matchWeights: { volume: 0.4, distance: 0.3, price: 0.3 },
          matchTopN: 3,
          toleranceBp: Object.fromEntries(CATEGORIES.map((c) => [c.code, c.toleranceBp])),
        },
      },
    });
  }

  console.log("› Kebutuhan pembeli");
  {
    // Aditif: kebutuhan yang belum ada (unit + kategori + grade) ditambahkan, yang sudah ada tidak diubah.
    for (const n of BUYER_NEEDS) {
      const exists = await prisma.buyerNeed.findFirst({ where: { buyerUnitId: unitIds.get(n.unit)!, categoryCode: n.cat, minGrade: n.minGrade } });
      if (exists) continue;
      await prisma.buyerNeed.create({ data: { buyerUnitId: unitIds.get(n.unit)!, categoryCode: n.cat, minGrade: n.minGrade, minVolumeG: n.minVolumeG, radiusKm: n.radiusKm, pricePerKg: n.pricePerKg } });
    }
  }

  console.log("› Nasabah pseudonim");
  for (const unit of ["BS-SDA-01", "BS-SDA-02", "TPS3R-SDA-01"]) {
    for (let i = 1; i <= 12; i++) {
      const code = `N-${String(i).padStart(4, "0")}`;
      await prisma.depositor.upsert({
        where: { unitId_code: { unitId: unitIds.get(unit)!, code } },
        create: { unitId: unitIds.get(unit)!, code, consent: i !== 12, consentAt: i !== 12 ? new Date() : null },
        update: {},
      });
    }
  }

  if (process.env.SEED_DEMO !== "0") {
    if ((await prisma.batch.count({ where: { testRunId: null } })) === 0) {
      console.log("› Data fiktif untuk dasbor (8 minggu terakhir)");
      await demo(unitIds, userIds);
    }
    await ensureAvailableLot(unitIds, userIds);
    await seedMarket(unitIds, userIds);
    await seedMarketHistory(unitIds, userIds);
  }

  console.log(`\nSelesai. Masuk di http://localhost:3000/login dengan salah satu akun berikut (kata sandi: SEED_PASSWORD di .env):`);
  for (const u of USERS) console.log(`  ${u.role.padEnd(9)} ${u.email}`);
}

async function demo(unitIds: Map<string, string>, userIds: Map<string, string>) {
  const rand = rng(20261222);
  const seqs = new Map<string, number>();
  const reading = async (stationId: string, weightG: number, at: Date, measuredAt: Date | null = at) => {
    const station = await prisma.station.findUniqueOrThrow({ where: { id: stationId } });
    const last = seqs.get(stationId) ?? (await prisma.reading.findFirst({ where: { stationId }, orderBy: { seq: "desc" } }))?.seq ?? 0;
    const seq = last + 1;
    seqs.set(stationId, seq);
    const [r] = await ingestReadings(station, [{ station_id: stationId, seq, weight_g: weightG, measured_at: measuredAt?.toISOString() ?? null, stable: true, fw: "0.3.1" }], { receivedAt: at, testRunId: null });
    return BigInt(r.readingId!);
  };
  const actorOf = (email: string): Actor => ({ type: "USER", id: userIds.get(email)! });

  const origins = [
    { unit: "BS-SDA-01", station: "BS-01", email: "bs1@neraca.lab" },
    { unit: "BS-SDA-02", station: "BS-02", email: "bs2@neraca.lab" },
    { unit: "TPS3R-SDA-01", station: "TPS-01", email: "tps@neraca.lab" },
  ];
  const cats = ["PET_BENING", "PET_BERWARNA", "HDPE", "HDPE", "KARDUS_KERTAS", "LOGAM", "PET_BENING"];
  const grades: Grade[] = ["A", "B", "B", "C"];
  const pg = { unit: "PG-SDA-01", station: "PG-01", email: "pengepul@neraca.lab" };
  const now = Date.now();
  const DAY = 86_400_000;
  const created: { qr: string; id: string; cat: string; received: boolean; at: number }[] = [];

  for (let i = 0; i < 42; i++) {
    const o = origins[i % origins.length];
    const cat = cats[Math.floor(rand() * cats.length)];
    const grade = grades[Math.floor(rand() * grades.length)];
    const at = now - Math.floor((56 - i * 1.25) * DAY) + Math.floor(rand() * 6) * 3_600_000;
    const w = 1_500 + Math.floor(rand() * 16_000);
    const deps = await prisma.depositor.findMany({ where: { unitId: unitIds.get(o.unit)!, consent: true } });
    let photoId: string | null = null;
    if (i % 3 === 0) {
      const p = await savePhoto(await syntheticImage(5_000 + i), { uploadedById: userIds.get(o.email)!, actor: actorOf(o.email) });
      photoId = p.photoId;
    }
    const rid = await reading(o.station, w, new Date(at));
    const flowSec = 28 + Math.floor(rand() * 40);
    const b = await withTx((tx, audit) =>
      createBatch(tx, audit, {
        actor: actorOf(o.email),
        userId: userIds.get(o.email)!,
        unitId: unitIds.get(o.unit)!,
        readingId: rid,
        photoId,
        categoryCode: cat,
        grade,
        depositorId: deps[Math.floor(rand() * deps.length)]?.id ?? null,
        flowStartedAt: new Date(at - flowSec * 1000),
        at: new Date(at),
        skipFreshness: true,
      }),
    );
    // Sebagian besar dikirim ke pengepul 1–3 hari kemudian; beberapa terakhir masih di bank sampah atau di perjalanan.
    if (i >= 39) {
      created.push({ qr: b.qrCode, id: b.id, cat, received: false, at });
      continue;
    }
    const sendAt = at + (1 + Math.floor(rand() * 2)) * DAY;
    const sendG = w + Math.floor((rand() - 0.5) * 40);
    const sid = await reading(o.station, sendG, new Date(sendAt));
    const s = await withTx((tx, audit) =>
      sendHandoff(tx, audit, { actor: actorOf(o.email), userId: userIds.get(o.email)!, fromUnitId: unitIds.get(o.unit)!, toUnitId: unitIds.get(pg.unit)!, qr: b.qrCode, readingId: sid, at: new Date(sendAt), skipFreshness: true }),
    );
    if (i >= 36) {
      created.push({ qr: b.qrCode, id: b.id, cat, received: false, at });
      continue; // masih di perjalanan → contoh Alur C
    }
    const recvAt = sendAt + 3 * 3_600_000;
    // Anomali yang terjadi di lapangan: satu susut besar (V1) dan satu jam stasiun tertinggal (V7).
    const loss = i === 17 ? 0.09 : 0.003 + rand() * 0.012;
    const recvG = Math.round(sendG * (1 - loss));
    const measured = i === 23 ? new Date(sendAt - 2 * 3_600_000) : new Date(recvAt);
    const rr = await reading(pg.station, recvG, new Date(recvAt), measured);
    await withTx((tx, audit) =>
      receiveHandoff(tx, audit, { actor: actorOf(pg.email), userId: userIds.get(pg.email)!, unitId: unitIds.get(pg.unit)!, handoffId: s.handoff.id, readingId: rr, at: new Date(recvAt), skipFreshness: true }),
    );
    created.push({ qr: b.qrCode, id: b.id, cat, received: true, at });
  }

  // Pengepul menggabungkan batch PET berwarna dan HDPE yang sudah terverifikasi menjadi lot.
  const verified = await prisma.batch.findMany({ where: { id: { in: created.filter((c) => c.received).map((c) => c.id) }, status: "VERIFIED" } });
  const lots: { qr: string; weightG: number }[] = [];
  for (const cat of ["PET_BERWARNA", "HDPE"]) {
    const members = verified.filter((b) => b.categoryCode === cat).slice(0, 6);
    if (members.length < 2) continue;
    const lotAt = now - 9 * DAY + lots.length * DAY;
    const lotG = Math.round(members.reduce((s, b) => s + b.initialWeightG, 0) * 0.985);
    const lr = await reading(pg.station, lotG, new Date(lotAt));
    const lot = await withTx((tx, audit) =>
      createLot(tx, audit, { actor: actorOf(pg.email), userId: userIds.get(pg.email)!, unitId: unitIds.get(pg.unit)!, qrCodes: members.map((m) => m.qrCode), readingId: lr, at: new Date(lotAt), skipFreshness: true }),
    );
    lots.push({ qr: lot.qrCode, weightG: lotG });
  }
  // Lot pertama dikirim ke ROBRIES dan diterima; lot kedua tersedia untuk pencocokan.
  if (lots[0]) {
    const sendAt = now - 5 * DAY;
    const sr = await reading(pg.station, lots[0].weightG, new Date(sendAt));
    const s = await withTx((tx, audit) =>
      sendHandoff(tx, audit, { actor: actorOf(pg.email), userId: userIds.get(pg.email)!, fromUnitId: unitIds.get(pg.unit)!, toUnitId: unitIds.get("RC-SDA-01")!, qr: lots[0].qr, readingId: sr, at: new Date(sendAt), skipFreshness: true }),
    );
    const rr = await reading("RC-01", lots[0].weightG - 260, new Date(sendAt + 4 * 3_600_000));
    await withTx((tx, audit) =>
      receiveHandoff(tx, audit, { actor: actorOf("recycler@neraca.lab"), userId: userIds.get("recycler@neraca.lab")!, unitId: unitIds.get("RC-SDA-01")!, handoffId: s.handoff.id, readingId: rr, at: new Date(sendAt + 4 * 3_600_000), skipFreshness: true }),
    );
  }

  // Beberapa klaim produsen dan DLH atas batch terverifikasi.
  const claimable = await prisma.batch.findMany({ where: { status: "VERIFIED", testRunId: null }, take: 6, orderBy: { createdAt: "asc" } });
  const q = (d: Date) => `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
  for (const [i, b] of claimable.entries()) {
    const amt = Math.round(b.initialWeightG * 0.6);
    await createClaim({ actor: actorOf("produsen@neraca.lab"), claimantId: userIds.get("produsen@neraca.lab")!, qr: b.qrCode, amountG: amt, purpose: "EPR_PRODUSEN", period: q(b.createdAt) });
    if (i % 2 === 0) {
      await createClaim({ actor: actorOf("dlh@neraca.lab"), claimantId: userIds.get("dlh@neraca.lab")!, qr: b.qrCode, amountG: Math.round(b.initialWeightG * 0.5), purpose: "CAPAIAN_DAERAH", period: q(b.createdAt) });
    }
  }
  console.log(`  ${created.length} batch, ${lots.length} lot, ${claimable.length} batch diklaim`);
}

/** Memastikan pengepul fiktif punya satu lot yang belum dikirim, sebagai contoh di halaman Pencocokan. */
async function ensureAvailableLot(unitIds: Map<string, string>, userIds: Map<string, string>) {
  const pgId = unitIds.get("PG-SDA-01")!;
  const available = await prisma.lot.count({ where: { currentUnitId: pgId, handoffs: { none: {} } } });
  if (available > 0) return;
  const candidates = await prisma.batch.findMany({
    where: { currentUnitId: pgId, status: "VERIFIED", lotMember: null, testRunId: null, grade: { in: ["A", "B"] } },
    orderBy: { createdAt: "asc" },
  });
  const byCat = new Map<string, typeof candidates>();
  for (const b of candidates) byCat.set(b.categoryCode, [...(byCat.get(b.categoryCode) ?? []), b]);
  const best = [...byCat.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  if (!best || best[1].length < 2) return;
  const members = best[1].slice(0, 8);
  const station = await prisma.station.findUniqueOrThrow({ where: { id: "PG-01" } });
  const last = await prisma.reading.findFirst({ where: { stationId: "PG-01" }, orderBy: { seq: "desc" } });
  const lotG = Math.round(members.reduce((s, b) => s + b.initialWeightG, 0) * 0.985);
  const at = new Date(Date.now() - 2 * 86_400_000);
  const [r] = await ingestReadings(station, [{ station_id: "PG-01", seq: (last?.seq ?? 0) + 1, weight_g: lotG, measured_at: at.toISOString(), stable: true, fw: "0.3.1" }], { receivedAt: at, testRunId: null });
  const email = "pengepul@neraca.lab";
  const lot = await withTx((tx, audit) =>
    createLot(tx, audit, { actor: { type: "USER", id: userIds.get(email)! }, userId: userIds.get(email)!, unitId: pgId, qrCodes: members.map((m) => m.qrCode), readingId: BigInt(r.readingId!), at, skipFreshness: true }),
  );
  console.log(`› Lot contoh untuk pencocokan: ${lot.qrCode} (${best[0]}, ${members.length} batch)`);
}

// ── Pasar: barang berfoto di tiap TPS, beberapa pesanan contoh, dan isi keranjang ──────────────

type Cat = "PET_BENING" | "PET_BERWARNA" | "HDPE" | "KARDUS_KERTAS" | "LOGAM" | "LAINNYA";

const PHOTO_SETS: Record<Cat, string[]> = {
  PET_BENING: ["pet-bening-1", "pet-bening-2", "pet-bening-3", "pet-bening-4", "pet-bening-5", "pet-bening-6"],
  PET_BERWARNA: ["pet-warna-1", "pet-warna-2", "pet-warna-3", "pet-warna-4"],
  HDPE: ["hdpe-1", "hdpe-2", "hdpe-3", "hdpe-4", "hdpe-5", "hdpe-6"],
  KARDUS_KERTAS: ["kardus-1", "kardus-2", "kardus-3", "kardus-4", "kardus-5", "kardus-6"],
  LOGAM: ["logam-1", "logam-2", "logam-3", "logam-4", "logam-5", "logam-6", "logam-7"],
  LAINNYA: ["campuran-1", "campuran-2", "campuran-3", "campuran-4"],
};

// Rentang berat satu karung (gram), di bawah kapasitas load cell 20 kg. Botol dan kaleng ringan, kardus berat.
const WEIGHT_RANGE: Record<Cat, [number, number]> = {
  PET_BENING: [4_200, 13_800],
  PET_BERWARNA: [3_600, 11_500],
  HDPE: [5_000, 17_500],
  KARDUS_KERTAS: [8_000, 19_400],
  LOGAM: [3_100, 9_400],
  LAINNYA: [6_000, 15_500],
};

// Isi toko: [unit, stasiun, email operator, daftar barang].
const STORE_PLAN: [string, string, string, Cat[]][] = [
  ["BS-SDA-01", "BS-01", "bs1@neraca.lab", ["PET_BENING", "PET_BENING", "PET_BENING", "KARDUS_KERTAS", "KARDUS_KERTAS", "LOGAM"]],
  ["BS-SDA-02", "BS-02", "bs2@neraca.lab", ["PET_BERWARNA", "PET_BERWARNA", "HDPE", "HDPE", "LAINNYA"]],
  ["TPS3R-SDA-01", "TPS-01", "tps@neraca.lab", ["PET_BENING", "PET_BENING", "HDPE", "HDPE", "KARDUS_KERTAS", "KARDUS_KERTAS", "LOGAM"]],
  ["TPS3R-SDA-02", "TPS-02", "op-tps3r-sda-02@neraca.lab", ["KARDUS_KERTAS", "KARDUS_KERTAS", "KARDUS_KERTAS", "PET_BENING"]],
  ["TPS3R-SDA-03", "TPS-03", "op-tps3r-sda-03@neraca.lab", ["HDPE", "HDPE", "LOGAM", "LOGAM"]],
  ["BS-SDA-03", "BS-03", "op-bs-sda-03@neraca.lab", ["PET_BENING", "PET_BENING", "PET_BERWARNA"]],
  ["BS-SDA-04", "BS-04", "op-bs-sda-04@neraca.lab", ["LOGAM", "LOGAM", "LAINNYA", "KARDUS_KERTAS"]],
  ["TPS3R-SDA-04", "TPS-04", "op-tps3r-sda-04@neraca.lab", ["PET_BERWARNA", "PET_BERWARNA", "HDPE", "LAINNYA"]],
  ["BS-SDA-05", "BS-05", "op-bs-sda-05@neraca.lab", ["PET_BENING", "PET_BENING", "LOGAM"]],
  ["TPS3R-SDA-05", "TPS-05", "op-tps3r-sda-05@neraca.lab", ["KARDUS_KERTAS", "KARDUS_KERTAS", "LAINNYA", "HDPE"]],
  ["BS-SDA-06", "BS-06", "op-bs-sda-06@neraca.lab", ["PET_BERWARNA", "KARDUS_KERTAS", "PET_BENING"]],
];

async function seedMarket(unitIds: Map<string, string>, userIds: Map<string, string>) {
  if ((await prisma.batch.count({ where: { saleState: { not: null } } })) > 0) return;
  console.log("› Pasar: barang di toko, pesanan contoh, keranjang");
  const rand = rng(20261223);
  const DAY = 86_400_000;
  const now = Date.now();
  const kit = marketKit(unitIds, userIds, rand);
  const { reading, actorOf } = kit;

  // Setiap foto dipakai dua kali: asli dan potongan cermin ("b"), diacak per jenis.
  const pools = new Map<Cat, string[]>();
  for (const [cat, names] of Object.entries(PHOTO_SETS) as [Cat, string[]][]) {
    const all = [...names, ...names.map((n) => `${n}b`)];
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    pools.set(cat, all);
  }
  const list = async (unit: string, station: string, email: string, cat: Cat, at: Date, opts: { lowCv?: boolean } = {}) => {
    const name = pools.get(cat)!.pop();
    if (!name) throw new Error(`Foto ${cat} habis`);
    return kit.list(unit, station, email, cat, at, { photo: name, lowCv: opts.lowCv });
  };

  // Barang terjual minggu lalu (pesanan selesai) dipasang lebih dulu.
  const pengepul = "pengepul@neraca.lab";
  const recycler = "recycler@neraca.lab";
  const buyerUnit: Record<string, string> = { [pengepul]: unitIds.get("PG-SDA-01")!, [recycler]: unitIds.get("RC-SDA-01")! };
  const sold: { unit: string; station: string; email: string; buyer: string; cats: Cat[]; daysAgo: number; drift: number[] }[] = [
    { unit: "TPS3R-SDA-01", station: "TPS-01", email: "tps@neraca.lab", buyer: pengepul, cats: ["LOGAM", "HDPE"], daysAgo: 7, drift: [-0.004, -0.006] },
    { unit: "BS-SDA-02", station: "BS-02", email: "bs2@neraca.lab", buyer: recycler, cats: ["HDPE", "HDPE"], daysAgo: 3, drift: [-0.008, -0.042] },
  ];
  for (const s of sold) {
    const listedAt = new Date(now - (s.daysAgo + 2) * DAY);
    const items: Awaited<ReturnType<typeof list>>[] = [];
    for (const c of s.cats) items.push(await list(s.unit, s.station, s.email, c, listedAt));
    const orderedAt = new Date(now - s.daysAgo * DAY - 6 * 3_600_000);
    const [order] = await withTx((tx, audit) =>
      checkout(tx, audit, { actor: actorOf(s.buyer), userId: userIds.get(s.buyer)!, buyerUnitId: buyerUnit[s.buyer], qrs: items.map((i) => i.qrCode), plans: {}, at: orderedAt }),
    );
    await withTx((tx, audit) => acceptOrder(tx, audit, { actor: actorOf(s.email), unitId: unitIds.get(s.unit)!, code: order.code, at: new Date(orderedAt.getTime() + 2 * 3_600_000) }));
    const pickAt = new Date(now - s.daysAgo * DAY + 3 * 3_600_000);
    for (const [k, it] of items.entries()) {
      const rid = await reading(s.station, Math.round(it.initialWeightG * (1 + s.drift[k])), new Date(pickAt.getTime() + k * 90_000));
      await withTx((tx, audit) =>
        weighOrderItem(tx, audit, { actor: actorOf(s.email), userId: userIds.get(s.email)!, unitId: unitIds.get(s.unit)!, code: order.code, qr: it.qrCode, readingId: rid, at: new Date(pickAt.getTime() + k * 90_000), skipFreshness: true }),
      );
    }
    await withTx((tx, audit) => completeOrder(tx, audit, { actor: actorOf(s.email), unitId: unitIds.get(s.unit)!, code: order.code, at: new Date(pickAt.getTime() + 5 * 60_000) }));
  }

  // Barang yang sedang dijual: dipasang 0–6 hari terakhir.
  const listed = new Map<string, { qr: string; cat: Cat }[]>();
  let n = 0;
  for (const [unit, station, email, cats] of STORE_PLAN) {
    const rows: { qr: string; cat: Cat }[] = [];
    for (const cat of cats) {
      const at = new Date(now - Math.floor((0.15 + rand() * 6) * DAY));
      const b = await list(unit, station, email, cat, at, { lowCv: n % 11 === 7 });
      rows.push({ qr: b.qrCode, cat });
      n++;
    }
    listed.set(unit, rows);
  }

  // Pesanan berjalan: siap diambil, menunggu konfirmasi, dan satu yang dibatalkan pembeli.
  const pick = (unit: string, cat: Cat) => {
    const rows = listed.get(unit)!;
    const i = rows.findIndex((r) => r.cat === cat);
    return rows.splice(i, 1)[0].qr;
  };
  const ready = await withTx((tx, audit) =>
    checkout(tx, audit, {
      actor: actorOf(pengepul),
      userId: userIds.get(pengepul)!,
      buyerUnitId: buyerUnit[pengepul],
      qrs: [pick("BS-SDA-01", "PET_BENING"), pick("BS-SDA-01", "KARDUS_KERTAS")],
      plans: { [unitIds.get("BS-SDA-01")!]: { pickupDate: new Date(now + DAY), note: "Ambil pakai pikap sekitar jam 10 pagi." } },
      at: new Date(now - 20 * 3_600_000),
    }),
  );
  await withTx((tx, audit) => acceptOrder(tx, audit, { actor: actorOf("bs1@neraca.lab"), unitId: unitIds.get("BS-SDA-01")!, code: ready[0].code, at: new Date(now - 18 * 3_600_000) }));
  await withTx((tx, audit) =>
    checkout(tx, audit, {
      actor: actorOf(recycler),
      userId: userIds.get(recycler)!,
      buyerUnitId: buyerUnit[recycler],
      qrs: [pick("TPS3R-SDA-04", "HDPE")],
      plans: { [unitIds.get("TPS3R-SDA-04")!]: { pickupDate: new Date(now + 2 * DAY), note: null } },
      at: new Date(now - 2 * 3_600_000),
    }),
  );
  const cancelled = await withTx((tx, audit) =>
    checkout(tx, audit, { actor: actorOf(pengepul), userId: userIds.get(pengepul)!, buyerUnitId: buyerUnit[pengepul], qrs: [listed.get("BS-SDA-04")![0].qr], plans: {}, at: new Date(now - 3 * DAY) }),
  );
  await withTx((tx, audit) =>
    cancelOrder(tx, audit, { actor: actorOf(pengepul), code: cancelled[0].code, by: { buyerUnitId: buyerUnit[pengepul] }, reason: "Truk sedang diperbaiki, belum bisa mengambil minggu ini.", at: new Date(now - 2.5 * DAY) }),
  );

  // Keranjang pembeli pengepul berisi dua barang dari toko berbeda.
  await addToCart(userIds.get(pengepul)!, [listed.get("TPS3R-SDA-02")![0].qr, listed.get("TPS3R-SDA-03")!.find((r) => r.cat === "LOGAM")!.qr]);
  console.log(`  ${n} barang dijual di ${STORE_PLAN.length} toko, 5 pesanan contoh`);
}

/** Pembantu seed pasar: bacaan timbangan berurutan per stasiun, dan pasang satu karung lengkap dengan foto. */
function marketKit(unitIds: Map<string, string>, userIds: Map<string, string>, rand: () => number) {
  const seqs = new Map<string, number>();
  const reading = async (stationId: string, weightG: number, at: Date) => {
    const station = await prisma.station.findUniqueOrThrow({ where: { id: stationId } });
    const last = seqs.get(stationId) ?? (await prisma.reading.findFirst({ where: { stationId }, orderBy: { seq: "desc" } }))?.seq ?? 0;
    const seq = last + 1;
    seqs.set(stationId, seq);
    const [r] = await ingestReadings(station, [{ station_id: stationId, seq, weight_g: weightG, measured_at: at.toISOString(), stable: true, fw: "0.3.1" }], { receivedAt: at, testRunId: null });
    return BigInt(r.readingId!);
  };
  const actorOf = (email: string): Actor => ({ type: "USER", id: userIds.get(email)! });
  const others = MATERIALS.map((m) => m.code);

  const list = async (unit: string, station: string, email: string, cat: Cat, at: Date, opts: { photo: string; lowCv?: boolean; priceFactor?: number }) => {
    const file = path.resolve("public/foto/barang", `${opts.photo}.webp`);
    const buf = readFileSync(file);
    const p1 = opts.lowCv ? 0.45 + rand() * 0.15 : 0.82 + rand() * 0.15;
    const alt = others.filter((c) => c !== cat);
    const second = alt[Math.floor(rand() * alt.length)];
    const top = opts.lowCv
      ? [{ label: second, p: +(p1 + 0.04).toFixed(3) }, { label: cat, p: +p1.toFixed(3) }]
      : [{ label: cat, p: +p1.toFixed(3) }, { label: second, p: +((1 - p1) * 0.7).toFixed(3) }];
    const photo = await prisma.photo.create({
      data: {
        path: `/foto/barang/${opts.photo}.webp`,
        sha256: createHash("sha256").update(buf).digest("hex"),
        phash: await phashFromBuffer(buf),
        cvTop: top,
        modelVersion: "contoh-seed",
        cvLatencyMs: 180 + Math.floor(rand() * 220),
        uploadedById: userIds.get(email)!,
        createdAt: at,
      },
    });
    const [lo, hi] = WEIGHT_RANGE[cat];
    const weight = Math.round((lo + rand() * (hi - lo)) / 5) * 5;
    const grade: Grade = cat === "LAINNYA" ? (rand() < 0.7 ? "C" : "B") : rand() < 0.42 ? "A" : rand() < 0.8 ? "B" : "C";
    const rid = await reading(station, weight, at);
    const price = Math.round((suggestPrice(cat, grade) * (opts.priceFactor ?? 1) * (0.94 + rand() * 0.14)) / 50) * 50;
    return withTx((tx, audit) =>
      createListing(tx, audit, {
        actor: actorOf(email),
        userId: userIds.get(email)!,
        unitId: unitIds.get(unit)!,
        readingId: rid,
        photoId: photo.id,
        categoryCode: cat,
        grade,
        priceRpPerKg: price,
        flowStartedAt: new Date(at.getTime() - (25 + Math.floor(rand() * 30)) * 1000),
        at,
        skipFreshness: true,
      }),
    );
  };
  return { reading, actorOf, list };
}

// Pembeli dan jenis yang biasa mereka cari (bobot), untuk riwayat transaksi.
const BUYER_PREFS: { email: string; unit: string; cats: [Cat, number][]; weight: number; maxItems: number }[] = [
  { email: "pengepul@neraca.lab", unit: "PG-SDA-01", cats: [["KARDUS_KERTAS", 4], ["LOGAM", 3], ["PET_BENING", 2], ["LAINNYA", 1]], weight: 4, maxItems: 3 },
  { email: "pembeli-pg-sda-02@neraca.lab", unit: "PG-SDA-02", cats: [["KARDUS_KERTAS", 3], ["LAINNYA", 2], ["PET_BERWARNA", 2], ["LOGAM", 2]], weight: 2, maxItems: 3 },
  { email: "recycler@neraca.lab", unit: "RC-SDA-01", cats: [["HDPE", 5], ["PET_BERWARNA", 1]], weight: 3, maxItems: 3 },
  { email: "pembeli-rc-mjk@neraca.lab", unit: "RC-MJK-01", cats: [["PET_BENING", 4], ["PET_BERWARNA", 2]], weight: 3, maxItems: 4 },
  { email: "pembeli-rc-psr@neraca.lab", unit: "RC-PSR-01", cats: [["HDPE", 1]], weight: 1, maxItems: 4 },
];

// Selama 8 minggu harga bergerak pelan: botol bening dan plastik keras naik, kardus turun.
const PRICE_DRIFT: Record<Cat, number> = { PET_BENING: 0.1, PET_BERWARNA: 0.04, HDPE: 0.07, KARDUS_KERTAS: -0.08, LOGAM: 0.03, LAINNYA: 0 };

// Rata-rata jam sampai tiap toko (urutan STORE_PLAN) mengonfirmasi pesanan.
const RESPOND_HOURS = [2, 5, 1.5, 8, 3, 12, 6, 2.5, 4, 18, 7];

const REJECT_REASONS = ["Barang basah kena hujan, belum layak jual.", "Karung tertukar dengan setoran nasabah, sedang dipilah ulang.", "Stok sudah diambil pengepul langganan sebelum pesanan masuk."];
const CANCEL_REASONS = ["Truk sedang diperbaiki.", "Gudang penuh minggu ini.", "Harga sudah tidak cocok dengan pabrik."];

/**
 * Riwayat pasar 8 minggu ke belakang: pesanan selesai, ditolak toko, dan dibatalkan pembeli,
 * dengan harga yang bergerak, waktu konfirmasi yang berbeda per toko, dan selisih timbang ulang.
 * Hanya berjalan sekali (dilewati bila sudah ada pesanan berumur lebih dari dua minggu).
 */
async function seedMarketHistory(unitIds: Map<string, string>, userIds: Map<string, string>) {
  const DAY = 86_400_000;
  const HOUR = 3_600_000;
  const now = Date.now();
  if ((await prisma.order.count({ where: { createdAt: { lt: new Date(now - 14 * DAY) } } })) > 0) return;
  console.log("› Pasar: riwayat transaksi 8 minggu");
  const rand = rng(20261029);
  const kit = marketKit(unitIds, userIds, rand);
  const pick = <T,>(items: [T, number][]): T => {
    let r = rand() * items.reduce((a, [, w]) => a + w, 0);
    for (const [v, w] of items) if ((r -= w) <= 0) return v;
    return items[items.length - 1][0];
  };
  const photoFor = (cat: Cat) => {
    const names = PHOTO_SETS[cat];
    const n = names[Math.floor(rand() * names.length)];
    return rand() < 0.5 ? n : `${n}b`;
  };
  const tally = { orders: 0, done: 0, rejected: 0, cancelled: 0, items: 0 };

  for (let w = 8; w >= 1; w--) {
    const count = Math.round(3 + (8 - w) * 0.55 + rand() * 2);
    for (let k = 0; k < count; k++) {
      const buyer = pick(BUYER_PREFS.map((b) => [b, b.weight] as [(typeof BUYER_PREFS)[number], number]));
      const first = pick(buyer.cats);
      const stores = STORE_PLAN.filter((s) => s[3].includes(first));
      const storeIdx = STORE_PLAN.indexOf(stores[Math.floor(rand() * stores.length)] ?? STORE_PLAN[0]);
      const [unit, station, email, storeCats] = STORE_PLAN[storeIdx];
      const n = 1 + Math.floor(rand() * buyer.maxItems);
      const cats: Cat[] = [first];
      for (let i = 1; i < n; i++) {
        const c = pick(buyer.cats);
        cats.push(storeCats.includes(c) ? c : first);
      }
      let orderAt = now - w * 7 * DAY + rand() * 6.5 * DAY;
      if (orderAt > now - 4 * DAY) orderAt = now - (4 + rand() * 2) * DAY;
      const listedAt = orderAt - (0.2 + rand() * 3.5) * DAY;
      const age = Math.min(1, (now - listedAt) / (56 * DAY));
      const listed: Awaited<ReturnType<typeof kit.list>>[] = [];
      for (const [i, c] of cats.entries()) {
        listed.push(await kit.list(unit, station, email, c, new Date(listedAt + i * 240_000), { photo: photoFor(c), lowCv: rand() < 0.12, priceFactor: 1 - PRICE_DRIFT[c] * age }));
      }
      const sellerId = unitIds.get(unit)!;
      const buyerId = unitIds.get(buyer.unit)!;
      const [order] = await withTx((tx, audit) =>
        checkout(tx, audit, { actor: kit.actorOf(buyer.email), userId: userIds.get(buyer.email)!, buyerUnitId: buyerId, qrs: listed.map((b) => b.qrCode), plans: {}, at: new Date(orderAt) }),
      );
      tally.orders++;
      const fate = rand();
      const acceptAt = orderAt + Math.max(0.2, RESPOND_HOURS[storeIdx] * (0.3 + rand() * 1.4)) * HOUR;
      // Barang dari pesanan yang batal lalu dijual toko di luar aplikasi: ditarik dari pasar.
      const withdrawAll = async () => {
        for (const b of listed) await withTx((tx, audit) => withdrawListing(tx, audit, { actor: kit.actorOf(email), unitId: sellerId, qr: b.qrCode }));
      };
      if (fate < 0.05) {
        await withTx((tx, audit) =>
          cancelOrder(tx, audit, { actor: kit.actorOf(email), code: order.code, by: { sellerUnitId: sellerId }, reason: REJECT_REASONS[Math.floor(rand() * REJECT_REASONS.length)], at: new Date(acceptAt) }),
        );
        await withdrawAll();
        tally.rejected++;
        continue;
      }
      await withTx((tx, audit) => acceptOrder(tx, audit, { actor: kit.actorOf(email), unitId: sellerId, code: order.code, at: new Date(acceptAt) }));
      if (fate < 0.11) {
        await withTx((tx, audit) =>
          cancelOrder(tx, audit, { actor: kit.actorOf(buyer.email), code: order.code, by: { buyerUnitId: buyerId }, reason: CANCEL_REASONS[Math.floor(rand() * CANCEL_REASONS.length)], at: new Date(acceptAt + (0.5 + rand() * 1.5) * DAY) }),
        );
        await withdrawAll();
        tally.cancelled++;
        continue;
      }
      let pickAt = acceptAt + (0.6 + rand() * 2.4) * DAY;
      if (pickAt > now - 3 * HOUR) pickAt = now - (3 + rand() * 20) * HOUR;
      for (const [i, b] of listed.entries()) {
        // Umumnya susut sedikit (karung mengering, tutup terlepas); sesekali jauh lebih ringan.
        const drift = rand() < 0.07 ? -(0.03 + rand() * 0.05) : (rand() - 0.65) * 0.022;
        const at = new Date(pickAt + i * 100_000);
        const rid = await kit.reading(station, Math.round(b.initialWeightG * (1 + drift)), at);
        await withTx((tx, audit) =>
          weighOrderItem(tx, audit, { actor: kit.actorOf(email), userId: userIds.get(email)!, unitId: sellerId, code: order.code, qr: b.qrCode, readingId: rid, at, skipFreshness: true }),
        );
        tally.items++;
      }
      await withTx((tx, audit) => completeOrder(tx, audit, { actor: kit.actorOf(email), unitId: sellerId, code: order.code, at: new Date(pickAt + listed.length * 100_000 + 4 * 60_000) }));
      tally.done++;
    }
  }
  console.log(`  ${tally.orders} pesanan: ${tally.done} selesai (${tally.items} karung), ${tally.rejected} ditolak toko, ${tally.cancelled} dibatalkan pembeli`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

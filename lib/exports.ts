/** Berkas ekspor untuk pemerintah daerah dan dataset terbuka. Tidak satu pun memuat data pribadi nasabah. */
import { prisma, Prisma } from "./db";
import { material, MATERIALS } from "./materials";
import { monthRange } from "./period";
import { demand, suppliersNow, type RegionFilter } from "./region";
import { UNIT_TYPE_LABEL, DEPOSIT_SOURCE_LABEL } from "./labels";

export type Cell = string | number | null | undefined;
export type Table = { name: string; head: string[]; rows: Cell[][] };

/** Awalan ' mencegah sel dibaca sebagai rumus oleh Excel. */
const cell = (v: Cell): string => {
  if (v == null) return "";
  if (typeof v === "number") return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (t: Table): string => `\uFEFF${[t.head, ...t.rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;

const kg = (g: number) => Math.round(g) / 1000;
const bounds = (f: RegionFilter) => ({ start: monthRange(f.months[0]).start, end: monthRange(f.months[f.months.length - 1]).end });
const WIB = Prisma.sql`AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta'`;
/** Isi kasus uji bisa berupa teks atau objek kecil; keduanya ditulis sebagai teks biasa. */
const plain = (v: unknown): string => (v === null || v === undefined ? "" : typeof v === "object" ? Object.entries(v as object).filter(([k]) => k !== "checkId").flatMap(([k, x]) => (x && typeof x === "object" ? Object.entries(x as object) : [[k, x]])).map(([k, x]) => `${k}=${x}`).join(" ") : String(v));
export const today = () => day(new Date()).slice(0, 10);
const day = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16).replace("T", " ") : "");

async function depositRows(f: RegionFilter) {
  const { start, end } = bounds(f);
  return prisma.$queryRaw<{ month: string; code: string; unit: string; name: string; type: string; district: string; source: string; g: bigint; s: bigint; n: number }[]>`
    SELECT to_char(d.at ${WIB}, 'YYYY-MM') AS month, l."materialCode" AS code, u.code AS unit, u.name, u.type::text AS type, u.district, d.source::text AS source, SUM(l."weightG")::bigint AS g,
           SUM(CASE WHEN l."weightSource" = 'TIMBANGAN' THEN l."weightG" ELSE 0 END)::bigint AS s, COUNT(DISTINCT d.id)::int AS n
    FROM "DepositLine" l JOIN "Deposit" d ON d.id = l."depositId" JOIN "Unit" u ON u.id = d."unitId"
    WHERE d."voidedAt" IS NULL AND d.source <> 'BELI_LUAR' AND d.at >= ${start} AND d.at < ${end}
      ${f.district ? Prisma.sql`AND u.district = ${f.district}` : Prisma.empty} ${f.materialCode ? Prisma.sql`AND l."materialCode" = ${f.materialCode}` : Prisma.empty}
    GROUP BY 1, 2, 3, 4, 5, 6, 7 ORDER BY 1, 4, 2`;
}

/** Dataset terbuka: agregat per bulan, kecamatan, dan jenis. Kelompok berisi kurang dari 3 setoran dilewati. */
export async function openDataset(f: RegionFilter): Promise<Table> {
  const m = new Map<string, { k: string[]; g: number; s: number; n: number }>();
  for (const r of await depositRows(f)) {
    const k = [r.month, r.district, material(r.code).name];
    const x = m.get(k.join("|")) ?? { k, g: 0, s: 0, n: 0 };
    x.g += Number(r.g); x.s += Number(r.s); x.n += r.n;
    m.set(k.join("|"), x);
  }
  return { name: "cyclesale-data-terbuka", head: ["bulan", "kecamatan", "jenis", "berat_kg", "berat_dari_timbangan_kg", "jumlah_setoran"], rows: [...m.values()].filter((x) => x.n >= 3).map((x) => [...x.k, kg(x.g), kg(x.s), x.n]) };
}

async function depositTable(f: RegionFilter): Promise<Table> {
  return { name: "setoran-per-pemasok", head: ["bulan", "kode_lembaga", "lembaga", "jenis_lembaga", "kecamatan", "sumber", "jenis_material", "berat_kg", "berat_dari_timbangan_kg", "jumlah_setoran"], rows: (await depositRows(f)).map((r) => [r.month, r.unit, r.name, UNIT_TYPE_LABEL[r.type], r.district, DEPOSIT_SOURCE_LABEL[r.source], material(r.code).name, kg(Number(r.g)), kg(Number(r.s)), r.n]) };
}

async function stockTable(f: RegionFilter): Promise<Table> {
  const rows = await prisma.stock.findMany({ where: { unit: { status: "AKTIF", type: { in: ["BANK_SAMPAH", "TPS3R", "PENGEPUL"] }, ...(f.district ? { district: f.district } : {}) }, ...(f.materialCode ? { materialCode: f.materialCode } : {}) }, include: { unit: true }, orderBy: [{ unit: { name: "asc" } }, { materialCode: "asc" }] });
  return { name: "stok-dan-kualitas", head: ["kode_lembaga", "lembaga", "jenis_lembaga", "kecamatan", "jenis_material", "stok_kg", "dipesan_kg", "harga_jual_rp_per_kg", "mutu", "bersih_persen", "kadar_air_persen", "sampel_terakhir"], rows: rows.map((s) => [s.unit.code, s.unit.name, UNIT_TYPE_LABEL[s.unit.type], s.unit.district, material(s.materialCode).name, kg(s.stockG), kg(s.reservedG), s.sellPriceRp, s.tier, s.cleanPct, s.moisturePct, day(s.qualityAt)]) };
}

async function shipmentTable(f: RegionFilter): Promise<Table> {
  const { start, end } = bounds(f);
  const rows = await prisma.shipmentItem.findMany({ where: { sentG: { not: null }, ...(f.materialCode ? { materialCode: f.materialCode } : {}), shipment: { sentAt: { gte: start, lt: end }, ...(f.district ? { order: { seller: { district: f.district } } } : {}) } }, include: { shipment: { include: { order: { include: { seller: true, buyer: true } } } } }, orderBy: { shipment: { sentAt: "asc" } } });
  return { name: "resi-dan-selisih", head: ["resi", "dikirim", "diterima", "pengirim", "kecamatan_pengirim", "penerima", "kecamatan_penerima", "jenis_material", "berat_kirim_kg", "sumber_berat_kirim", "berat_terima_kg", "sumber_berat_terima", "selisih_persen", "ditandai", "keluhan_mutu"], rows: rows.map((i) => { const o = i.shipment.order; return [i.shipment.code, day(i.shipment.sentAt), day(i.shipment.receivedAt), o.seller.name, o.seller.district, o.buyer.name, o.buyer.district, material(i.materialCode).name, kg(i.sentG!), i.sentSource, i.receivedG == null ? null : kg(i.receivedG), i.receivedSource, i.gapBp == null ? null : i.gapBp / 100, i.flagged ? "ya" : "tidak", i.complaint]; }) };
}

async function demandTable(f: RegionFilter): Promise<Table> {
  return { name: "permintaan-dan-harga", head: ["bulan", "jenis_material", "dipesan_kg", "harga_rata_rata_rp_per_kg", "jumlah_pesanan"], rows: (await demand(f)).map((r) => [r.month, material(r.code).name, kg(r.grams), r.priceRp, r.orders]) };
}

/**
 * Rancangan kolom untuk bahan isian SIPSN (data fasilitas: identitas, lokasi, sampah masuk, sampah terkelola, dan komposisinya).
 * Susunan akhirnya perlu dicocokkan dengan formulir SIPSN yang dipakai DLH.
 */
async function sipsnTable(f: RegionFilter): Promise<Table> {
  const { start, end } = bounds(f);
  const [dep, sold, units] = await Promise.all([
    depositRows(f),
    prisma.$queryRaw<{ id: string; g: bigint }[]>`SELECT o."sellerId" AS id, SUM(COALESCE(i."receivedG", i."sentG"))::bigint AS g FROM "ShipmentItem" i JOIN "Shipment" s ON s.id = i."shipmentId" JOIN "Order" o ON o.id = s."orderId" WHERE i."sentG" IS NOT NULL AND s."sentAt" >= ${start} AND s."sentAt" < ${end} ${f.materialCode ? Prisma.sql`AND i."materialCode" = ${f.materialCode}` : Prisma.empty} GROUP BY 1`,
    prisma.unit.findMany({ where: { type: { in: ["BANK_SAMPAH", "TPS3R"] }, status: "AKTIF", ...(f.district ? { district: f.district } : {}) }, orderBy: { name: "asc" } }),
  ]);
  const groups = [...new Set(MATERIALS.map((m) => m.sipsnCode))];
  const period = f.months.length > 1 ? `${f.months[0]} s.d. ${f.months[f.months.length - 1]}` : f.months[0];
  return {
    name: "bahan-sipsn", head: ["tahun", "periode", "provinsi", "kabupaten_kota", "nama_fasilitas", "jenis_fasilitas", "kecamatan", "alamat", "lintang", "bujur", "sampah_masuk_kg", "sampah_terkelola_kg", ...groups.map((g) => `komposisi_${g.toLowerCase().replace(/[^a-z]+/g, "_")}_kg`), "berat_dari_timbangan_persen"],
    rows: units.map((u) => { const mine = dep.filter((d) => d.unit === u.code); const g = mine.reduce((a, d) => a + Number(d.g), 0), s = mine.reduce((a, d) => a + Number(d.s), 0); return [f.months[f.months.length - 1].slice(0, 4), period, "Jawa Timur", "Kota Surabaya", u.name, u.type === "TPS3R" ? "TPS3R" : "Bank Sampah Unit", u.district, u.address, u.lat, u.lng, kg(g), kg(Number(sold.find((x) => x.id === u.id)?.g ?? 0)), ...groups.map((c) => kg(mine.filter((d) => material(d.code).sipsnCode === c).reduce((a, d) => a + Number(d.g), 0))), g ? Math.round((s / g) * 100) : null]; }),
  };
}

async function supplierTable(f: RegionFilter): Promise<Table> {
  return { name: "pemasok", head: ["kode_lembaga", "lembaga", "jenis_lembaga", "kecamatan", "stok_kg", "setoran_30_hari_kg", "timbangan_persen", "nilai_keandalan"], rows: (await suppliersNow(f)).map((s) => [s.code, s.name, UNIT_TYPE_LABEL[s.type], s.district, kg(s.stockG), kg(s.monthG), Math.round(s.scaleShare * 100), s.reliability]) };
}

async function testTable(): Promise<Table> {
  const runs = await prisma.testRun.findMany({ include: { records: { orderBy: { seq: "asc" } } }, orderBy: { startedAt: "desc" } });
  return { name: "hasil-uji", head: ["kode_uji", "jenis_uji", "mulai", "selesai", "lulus_uji", "nomor", "kasus", "harapan", "hasil", "lulus_kasus"], rows: runs.flatMap((r) => r.records.map((x) => [r.code, r.kind, day(r.startedAt), day(r.endedAt), r.passed == null ? "" : r.passed ? "ya" : "tidak", x.seq, x.label, plain(x.expected), plain(x.actual), x.pass == null ? "" : x.pass ? "ya" : "tidak"])) };
}

export const EXPORTS = { setoran: depositTable, stok: stockTable, resi: shipmentTable, permintaan: demandTable, sipsn: sipsnTable, pemasok: supplierTable, uji: testTable } as const;
export type ExportKind = keyof typeof EXPORTS;

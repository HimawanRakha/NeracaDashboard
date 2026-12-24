/** Alat bantu tes basis data: lembaga, setoran, timbangan, dan pesanan contoh dalam satu baris. */
import type { Role, UnitType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { expect } from "vitest";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createDeposit } from "@/lib/deposits";
import { AppError } from "@/lib/errors";
import { MATERIALS, type MaterialCode } from "@/lib/materials";
import { savePrice } from "@/lib/opname";
import { approveOrder, createOrders } from "@/lib/orders";
import { clearRulesCache, DEFAULT_RULES } from "@/lib/rules";
import { receiveShipment, sendShipment } from "@/lib/shipments";

export type Who = { user: SessionUser; unitId: string; code: string; name: string };
export let admin: SessionUser;
let n = 0;

export async function resetDb() {
  const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
  if (!db.endsWith("_test")) throw new Error(`Tes hanya boleh berjalan di basis data berakhiran _test, bukan ${db}`);
  const tables = await prisma.$queryRaw<{ t: string }[]>`SELECT tablename AS t FROM pg_tables WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((x) => `"${x.t}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await prisma.material.createMany({ data: MATERIALS.map((m, i) => ({ code: m.code, name: m.name, group: m.group, sort: i + 1, refPriceRp: m.refPriceRp, toleranceBp: m.toleranceBp, needsMoisture: m.needsMoisture, sipsnCode: m.sipsnCode })) });
  const u = await prisma.user.create({ data: { name: "Admin Tes", email: "admin@tes.lab", role: "ADMIN", passwordHash: "-" } });
  admin = { id: u.id, name: u.name, email: u.email, role: "ADMIN", unitId: null };
  await prisma.ruleConfig.create({ data: { params: DEFAULT_RULES, note: "Aturan tes", active: true, actorId: u.id } });
  clearRulesCache();
}

const ROLE: Record<UnitType, Role> = { BANK_SAMPAH: "PEMASOK", TPS3R: "PEMASOK", PENGEPUL: "PENGEPUL", RECYCLER: "RECYCLER", PEMERINTAH: "PEMERINTAH" };

export async function makeUnit(type: UnitType, name: string, extra: { lat?: number; lng?: number; district?: string; status?: "AKTIF" | "MENUNGGU" } = {}): Promise<Who> {
  n++;
  const unit = await prisma.unit.create({ data: { code: `T-${n}`, type, name, region: "Kota Surabaya", district: extra.district ?? "Rungkut", address: "Jl. Tes 1", lat: extra.lat ?? -7.32, lng: extra.lng ?? 112.78, status: extra.status ?? "AKTIF" } });
  const u = await prisma.user.create({ data: { name: `Petugas ${name}`, email: `u${n}@tes.lab`, role: ROLE[type], passwordHash: "-", unitId: unit.id } });
  return { unitId: unit.id, code: unit.code, name, user: { id: u.id, name: u.name, email: u.email, role: u.role, unitId: unit.id } };
}

/** Menaruh stok lewat setoran biasa (berat diketik), lalu memasang harganya di pasar. */
export async function stockUp(who: Who, code: MaterialCode, kg: number, sellPriceRp = 5000, minOrderG = 1000) {
  const type = (await prisma.unit.findUniqueOrThrow({ where: { id: who.unitId } })).type;
  const d = await createDeposit(who.user, who.unitId, { source: type === "PENGEPUL" ? "BELI_LUAR" : "NASABAH", sourceLabel: type === "PENGEPUL" ? "Pasar Tes" : null, payMode: "TANPA", lines: [{ materialCode: code, weight: { weightG: Math.round(kg * 1000) } }] });
  await savePrice(who.user, who.unitId, { materialCode: code, sellPriceRp, listed: true, minOrderG });
  return d;
}

export const stockOf = (who: Who, code: MaterialCode) => prisma.stock.findUniqueOrThrow({ where: { unitId_materialCode: { unitId: who.unitId, materialCode: code } } });

/** Pesan, setujui, kirim, dan terima satu jenis barang. Mengembalikan kode resinya. */
export async function sell(from: Who, to: Who, code: MaterialCode, kg: number, received = kg) {
  const [o] = await createOrders(to.user, to.unitId, [{ sellerId: from.unitId, materialCode: code, weightG: Math.round(kg * 1000) }]);
  const { code: resi } = await approveOrder(from.user, from.unitId, o.id);
  await sendShipment(from.user, from.unitId, resi, { items: [{ materialCode: code, weight: { weightG: Math.round(kg * 1000) } }] });
  const r = await receiveShipment(to.user, to.unitId, resi, { items: [{ materialCode: code, weight: { weightG: Math.round(received * 1000) } }], confirm: true });
  return { orderId: o.id, resi, ...r };
}

export async function makeStation(who: Who, id: string, hasMoisture = false) {
  const key = `kunci-${id}`;
  await prisma.station.create({ data: { id, unitId: who.unitId, name: "Meja tes", hasMoisture, apiKeyHash: await bcrypt.hash(key, 4) } });
  return key;
}

/** Memastikan sebuah aksi ditolak dengan kode galat tertentu. */
export async function rejects(p: Promise<unknown>, code: string) {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e, "aksi ini seharusnya ditolak").toBeInstanceOf(AppError);
  expect((e as AppError).code).toBe(code);
  return e as AppError;
}

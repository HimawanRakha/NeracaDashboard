/**
 * Keadaan "sekarang" untuk demo: pesanan baru, resi siap kirim, kiriman di jalan, dan pendaftar baru.
 * Memakai fungsi yang sama dengan aplikasi, jadi semua aturan ikut berlaku.
 */
import { prisma } from "../../lib/db";
import { withTx } from "../../lib/audit";
import type { SessionUser } from "../../lib/auth";
import { district, REGION } from "../../lib/geo";
import type { MaterialCode } from "../../lib/materials";
import { approveOrder, createOrdersTx, setCart, type OrderLine } from "../../lib/orders";
import { orderPlan, recommendFor } from "../../lib/plans";
import { DEFAULT_RULES } from "../../lib/rules";
import { sendShipment } from "../../lib/shipments";
import { runTest } from "../../lib/testing";

type Ctx = { adminId: string; passwordHash: string; unit: (code: string) => { id: string; actor: string; name: string } };
const HOUR = 3_600_000;

export async function finishDemo(ctx: Ctx) {
  const user = (code: string, role: SessionUser["role"]): SessionUser => {
    const u = ctx.unit(code);
    return { id: u.actor, name: u.name, email: "", role, unitId: u.id };
  };
  const free = async (code: string, m: MaterialCode) => {
    const s = await prisma.stock.findUniqueOrThrow({ where: { unitId_materialCode: { unitId: ctx.unit(code).id, materialCode: m } } });
    return s.stockG - s.reservedG;
  };
  const order = async (buyer: SessionUser, lines: [string, MaterialCode, number][], hoursAgo: number, note?: string) => {
    const rows: OrderLine[] = [];
    for (const [seller, m, share] of lines) {
      const g = Math.floor(((await free(seller, m)) * share) / 5000) * 5000;
      if (g >= 10_000) rows.push({ sellerId: ctx.unit(seller).id, materialCode: m, weightG: g });
    }
    if (!rows.length) return [];
    return withTx((tx, audit) => createOrdersTx(tx, audit, buyer, buyer.unitId!, rows, { serviceFeeBp: DEFAULT_RULES.serviceFeeBp, note, at: new Date(Date.now() - hoursAgo * HOUR) }));
  };
  const typed = async (code: string, orderId: string) => {
    const items = await prisma.shipmentItem.findMany({ where: { shipment: { orderId } } });
    return { items: items.map((i) => ({ materialCode: i.materialCode as MaterialCode, weight: { weightG: Math.round((i.orderedG * 0.996) / 100) * 100 } })), vehicle: "L 8124 KP" };
  };

  const pengepul = user("PGL-ASEMROWO-01", "PENGEPUL");
  const recycler = user("RCY-PAKAL-01", "RECYCLER");
  const kertas = user("RCY-LAKARSANTR-01", "RECYCLER");
  const daun = user("BS-RUNGKUT-01", "PEMASOK");

  // Bank Sampah Daun Muda: dua pesanan menunggu, satu resi siap dikirim.
  await order(pengepul, [["BS-RUNGKUT-01", "PET_BENING", 0.4], ["BS-RUNGKUT-01", "HDPE", 0.5]], 3, "Bisa diambil besok pagi?");
  await order(kertas, [["BS-RUNGKUT-01", "KARDUS", 0.55]], 1);
  const [siap] = await order(recycler, [["BS-RUNGKUT-01", "PET_WARNA", 0.6]], 26);
  if (siap) await approveOrder(daun, daun.unitId!, siap.id, new Date(Date.now() - 22 * HOUR));

  // TPS3R: satu pesanan menunggu dan satu resi siap dikirim.
  const tps = user("TPS-JAMBANGAN-01", "PEMASOK");
  await order(pengepul, [["TPS-JAMBANGAN-01", "PLASTIK_CAMPUR", 0.5]], 2);
  const [siap2] = await order(kertas, [["TPS-JAMBANGAN-01", "KARDUS", 0.5]], 25);
  if (siap2) await approveOrder(tps, tps.unitId!, siap2.id, new Date(Date.now() - 20 * HOUR));

  // Kiriman yang sedang di jalan ke pengepul dan ke recycler.
  for (const [seller, role, buyer, m] of [["BS-SUKOLILO-01", "PEMASOK", pengepul, "PET_BENING"], ["TPS-GAYUNGAN-01", "PEMASOK", recycler, "PET_BENING"]] as const) {
    const s = user(seller, role);
    const [o] = await order(buyer, [[seller, m, 0.6]], 30);
    if (!o) continue;
    const { code } = await approveOrder(s, s.unitId!, o.id, new Date(Date.now() - 24 * HOUR));
    await sendShipment(s, s.unitId!, code, await typed(code, o.id));
  }
  // Pesanan masuk untuk pengepul yang menjual lagi, dan isi keranjangnya.
  await order(recycler, [["PGL-ASEMROWO-01", "HDPE", 0.6]], 5);
  for (const [seller, m] of [["BS-WONOKROMO-01", "KARDUS"], ["BS-GUBENG-01", "LOGAM"]] as const) {
    const g = Math.floor(((await free(seller, m)) * 0.5) / 5000) * 5000;
    if (g >= 10_000) await setCart(pengepul, pengepul.unitId!, { sellerId: ctx.unit(seller).id, materialCode: m, weightG: g });
  }
  // Satu pembelian lewat rekomendasi, supaya rencana rutenya terlihat di halaman pesanan.
  const gudang = await prisma.unit.findUniqueOrThrow({ where: { id: recycler.unitId! } });
  const need = { materialCode: "HDPE" as const, needG: 250_000, lat: gudang.lat, lng: gudang.lng, minTier: "CUKUP" as const, preorder: false };
  const best = (await recommendFor(need, recycler.unitId)).plans[0];
  if (best?.complete) await orderPlan(recycler, recycler.unitId!, { ...need, strategy: "TERMURAH", totalRp: best.totalRp });

  // Pendaftar baru untuk halaman verifikasi admin.
  const baru = [
    { code: "BS-SAMBIKEREP-01", type: "BANK_SAMPAH" as const, name: "Bank Sampah Embun Pagi", district: "Sambikerep", address: "Jl. Embun Pagi 11, Kel. Lontar", phone: "0800-1000-111", days: 1, role: "PEMASOK" as const },
    { code: "TPS-SUKOMANUNG-01", type: "TPS3R" as const, name: "TPS3R Langkah Resik", district: "Sukomanunggal", address: "Jl. Langkah Resik 2, Kel. Simomulyo", phone: "0800-1000-205", days: 3, role: "PEMASOK" as const },
  ];
  for (const b of baru) {
    const d = district(b.district)!;
    await prisma.unit.create({ data: { code: b.code, type: b.type, name: b.name, region: REGION, district: b.district, address: b.address, lat: d.lat + 0.002, lng: d.lng - 0.002, phone: b.phone, status: "MENUNGGU", isSample: true, createdAt: new Date(Date.now() - b.days * 24 * HOUR), users: { create: { name: `Petugas ${b.name}`, email: `${b.code.toLowerCase()}@cyclesale.lab`, passwordHash: ctx.passwordHash, role: b.role, phone: b.phone } }, stocks: { create: [{ materialCode: "PET_BENING", buyPriceRp: 3300, sellPriceRp: 5000, listed: true }, { materialCode: "KARDUS", buyPriceRp: 1300, sellPriceRp: 2000, listed: true }] } } });
  }

  // Tiga uji otomatis dijalankan sungguhan terhadap data ini.
  const admin: SessionUser = { id: ctx.adminId, name: "Admin CycleSale", email: "", role: "ADMIN", unitId: null };
  for (const kind of ["NERACA_STOK", "SELISIH_RESI", "REKOMENDASI"] as const) {
    const r = await runTest(admin, kind);
    console.log(`  Uji ${kind.toLowerCase().replace("_", " ")}: ${r.passed ? "lolos" : "TIDAK LOLOS"}`);
  }
}

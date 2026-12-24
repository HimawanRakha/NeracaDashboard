import type { NavItem } from "./access";
import type { SessionUser } from "./auth";
import { prisma } from "./db";

export type Badges = Partial<Record<NonNullable<NavItem["badge"]>, number>>;

/** Angka kecil di menu: hal yang menunggu dikerjakan pengguna ini. */
export async function badgesFor(user: SessionUser): Promise<Badges> {
  const unitId = user.unitId ?? "";
  const sells = user.role === "PEMASOK" || user.role === "PENGEPUL";
  const buys = user.role === "PENGEPUL" || user.role === "RECYCLER";
  const watches = user.role === "PEMERINTAH" || user.role === "ADMIN";
  const [pesananMasuk, siapKirim, keranjang, terima, peringatan, verifikasi] = await Promise.all([
    sells ? prisma.order.count({ where: { sellerId: unitId, status: "MENUNGGU" } }) : 0,
    sells ? prisma.shipment.count({ where: { status: "SIAP", order: { sellerId: unitId, status: "DISETUJUI" } } }) : 0,
    buys ? prisma.cartItem.count({ where: { userId: user.id } }) : 0,
    buys ? prisma.shipment.count({ where: { status: "DIKIRIM", order: { buyerId: unitId } } }) : 0,
    watches ? prisma.flag.count({ where: { status: "BARU" } }) : 0,
    user.role === "ADMIN" ? prisma.unit.count({ where: { status: "MENUNGGU" } }) : 0,
  ]);
  return { pesananMasuk, siapKirim, keranjang, terima, peringatan, verifikasi };
}

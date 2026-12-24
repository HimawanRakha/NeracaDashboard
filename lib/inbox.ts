import type { OrderStatus } from "@prisma/client";
import type { InboxTab } from "@/components/seller/order-inbox";
import { baseUrl } from "./base-url";
import { qrSvg } from "./codes";
import { prisma } from "./db";
import { listOrders } from "./orders";

const STATUS: Record<InboxTab, OrderStatus[]> = { baru: ["MENUNGGU"], siap: ["DISETUJUI"], jalan: ["DIKIRIM"], selesai: ["SELESAI", "DITOLAK", "DIBATALKAN"] };

/** Pesanan masuk untuk satu tab, lengkap dengan QR resi yang siap dipindai. */
export async function inbox(unitId: string, raw: string | undefined) {
  const tab: InboxTab = raw && raw in STATUS ? (raw as InboxTab) : "baru";
  const [orders, groups, base] = await Promise.all([listOrders({ unitId, side: "jual", status: STATUS[tab], take: 40 }), prisma.order.groupBy({ by: ["status"], where: { sellerId: unitId }, _count: true }), baseUrl()]);
  const count = (s: OrderStatus[]) => groups.filter((g) => s.includes(g.status)).reduce((a, g) => a + g._count, 0);
  // Yang baru didahulukan menurut waktu pesan, supaya yang menunggu paling lama tidak terlewat.
  if (tab === "baru") orders.reverse();
  const qr: Record<string, string> = {};
  if (tab === "siap") for (const o of orders) if (o.resi) qr[o.resi.code] = await qrSvg(`${base}/lacak/${o.resi.code}`);
  return { tab, orders, qr, counts: { baru: count(STATUS.baru), siap: count(STATUS.siap), jalan: count(STATUS.jalan), selesai: count(STATUS.selesai) } };
}

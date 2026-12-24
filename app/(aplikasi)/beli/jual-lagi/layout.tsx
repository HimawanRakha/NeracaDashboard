import { ResellTabs } from "@/components/buyer/resell-tabs";
import { prisma } from "@/lib/db";
import { pageUnit } from "@/lib/page-user";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { unit } = await pageUnit("PENGEPUL");
  const [baru, siap] = await Promise.all([prisma.order.count({ where: { sellerId: unit.id, status: "MENUNGGU" } }), prisma.shipment.count({ where: { status: "SIAP", order: { sellerId: unit.id, status: "DISETUJUI" } } })]);
  return <><ResellTabs waiting={baru} ready={siap} />{children}</>;
}

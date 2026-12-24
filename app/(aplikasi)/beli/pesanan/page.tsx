import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { TabNav } from "@/components/app/tab-nav";
import { CartPanel } from "@/components/buyer/cart-panel";
import { PurchaseList } from "@/components/buyer/purchase-list";
import { cartView, listOrders } from "@/lib/orders";
import { pageUnit } from "@/lib/page-user";
import { activeRules } from "@/lib/rules";

export const metadata: Metadata = { title: "Keranjang dan pesanan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { user, unit } = await pageUnit("PENGEPUL", "RECYCLER");
  const [{ tab: raw }, lines, running, rules] = await Promise.all([searchParams, cartView(user.id), listOrders({ unitId: unit.id, side: "beli", status: ["MENUNGGU", "DISETUJUI", "DIKIRIM"] }), activeRules()]);
  const tab = raw === "keranjang" || raw === "jalan" || raw === "selesai" ? raw : lines.length ? "keranjang" : "jalan";
  const done = tab === "selesai" ? await listOrders({ unitId: unit.id, side: "beli", status: ["SELESAI", "DITOLAK", "DIBATALKAN"], take: 30 }) : [];
  const at = { lat: unit.lat, lng: unit.lng };
  return (
    <>
      <AppHead title="Pesanan" />
      <TabNav label="Keranjang dan pesanan" current={tab} className="mb-6" items={[{ key: "keranjang", href: "/beli/pesanan?tab=keranjang", label: "Keranjang", count: lines.length, urgent: true }, { key: "jalan", href: "/beli/pesanan?tab=jalan", label: "Berjalan", count: running.length }, { key: "selesai", href: "/beli/pesanan?tab=selesai", label: "Riwayat" }]} />
      {tab === "keranjang" ? <CartPanel lines={lines} origin={at} rules={{ roadFactor: rules.roadFactor, maxStops: rules.maxStops, stopRp: rules.stopRp, serviceFeeBp: rules.serviceFeeBp, transport: rules.transport }} /> : <PurchaseList orders={tab === "selesai" ? done : running} done={tab === "selesai"} origin={at} />}
    </>
  );
}

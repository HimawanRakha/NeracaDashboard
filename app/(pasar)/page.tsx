import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import { buyerOrigin, storesForMap } from "@/lib/market/queries";
import { MATERIALS, type MaterialCode } from "@/lib/market/catalog";
import { MarketMap } from "@/components/market/market-map";

export const metadata: Metadata = { title: "Peta sampah terpilah" };
export const dynamic = "force-dynamic";

export default async function MapPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const user = await getSessionUser();
  const [stores, origin] = await Promise.all([storesForMap(), buyerOrigin(user?.role === "BUYER" ? user.unitId : null)]);
  const initial = MATERIALS.some((x) => x.code === m) ? (m as MaterialCode) : null;
  return <MarketMap stores={stores} origin={origin} initialMaterial={initial} />;
}

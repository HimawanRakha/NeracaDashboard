import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import { buyerOrigin, storesForMap } from "@/lib/market/queries";
import { MATERIALS, type MaterialCode } from "@/lib/market/catalog";
import { StoreDirectory } from "@/components/market/store-directory";

export const metadata: Metadata = { title: "Semua toko" };
export const dynamic = "force-dynamic";

export default async function MapPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const user = await getSessionUser();
  const [stores, origin] = await Promise.all([storesForMap(), buyerOrigin(user?.role === "BUYER" ? user.unitId : null)]);
  const initial = MATERIALS.some((x) => x.code === m) ? (m as MaterialCode) : null;
  return <StoreDirectory stores={stores} origin={origin} initialMaterial={initial} />;
}

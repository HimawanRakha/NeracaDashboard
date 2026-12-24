import type { Metadata } from "next";
import { SellerHomeView } from "@/components/seller/home-view";
import { pageUnit } from "@/lib/page-user";
import { sellerHome } from "@/lib/seller-home";

export const metadata: Metadata = { title: "Ringkasan hari ini" };

export default async function Page() {
  const { unit } = await pageUnit("PEMASOK");
  return <SellerHomeView h={await sellerHome(unit.id)} name={unit.name} base="/kelola" />;
}

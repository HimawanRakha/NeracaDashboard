import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { OrderInbox } from "@/components/seller/order-inbox";
import { inbox } from "@/lib/inbox";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Pesanan masuk" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { unit } = await pageUnit("PEMASOK");
  return <><AppHead title="Pesanan masuk" /><OrderInbox {...await inbox(unit.id, (await searchParams).tab)} shipHref="/kelola/kirim" /></>;
}

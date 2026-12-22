import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { sellerStock } from "@/lib/market/queries";
import { StockList } from "./stock-list";

export const metadata: Metadata = { title: "Stok toko" };
export const dynamic = "force-dynamic";

export default async function StockPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "OPERATOR" || !user.unitId) redirect("/");
  const items = await sellerStock(user.unitId);
  return (
    <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-4 p-3 md:p-4">
      <StockList items={items} />
    </main>
  );
}

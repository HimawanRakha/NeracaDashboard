import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { buyerOrigin, cartFor } from "@/lib/market/queries";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Buat pesanan" };
export const dynamic = "force-dynamic";

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ pilih?: string }> }) {
  const user = await getSessionUser();
  if (!user || user.role !== "BUYER") redirect("/login?callbackUrl=/keranjang");
  const { pilih } = await searchParams;
  const want = new Set((pilih ?? "").split(",").filter(Boolean));
  const origin = await buyerOrigin(user.unitId);
  const items = (await cartFor(user.id, origin)).filter((i) => i.available && (want.size === 0 || want.has(i.qr)));
  if (items.length === 0) redirect("/keranjang");
  const tomorrow = new Date(Date.now() + 7 * 3_600_000 + 86_400_000).toISOString().slice(0, 10);
  return (
    <main className="mx-auto flex w-full max-w-[1000px] flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <h1 className="text-[28px] leading-tight font-semibold md:text-[34px]">Buat pesanan</h1>
      <CheckoutForm items={items} buyerName={origin?.name ?? user.name} defaultDate={tomorrow} />
    </main>
  );
}

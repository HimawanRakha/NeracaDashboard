import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { buyerOrigin, cartFor } from "@/lib/market/queries";
import { CartView } from "./cart-view";

export const metadata: Metadata = { title: "Keranjang" };
export const dynamic = "force-dynamic";

export default async function CartPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "BUYER") redirect("/login?callbackUrl=/keranjang");
  const origin = await buyerOrigin(user.unitId);
  const items = await cartFor(user.id, origin);
  return (
    <main className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 px-3 py-5 md:px-6 md:py-8">
      <div className="flex flex-col gap-1 px-1">
        <h1 className="text-[28px] leading-tight font-semibold text-forest md:text-[34px]" style={{ letterSpacing: "-0.8px" }}>
          Keranjang
        </h1>
        <p className="text-[15px] text-graphite">Pesanan dipisah per toko. Tidak ada ongkos kirim; barang diambil sendiri.</p>
      </div>
      <CartView items={items} />
    </main>
  );
}

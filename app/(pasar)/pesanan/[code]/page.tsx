import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink, MapPin } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { orderForBuyer, tolerances } from "@/lib/market/queries";
import { dateOnly } from "@/lib/format";
import { OrderBadge } from "@/components/market/bits";
import { OrderLines, OrderSteps } from "@/components/market/order-parts";
import { CancelOrder } from "./cancel-order";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  return { title: `Pesanan ${(await params).code}` };
}

export default async function OrderPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ baru?: string }> }) {
  const user = await getSessionUser();
  if (!user || user.role !== "BUYER" || !user.unitId) redirect("/login?callbackUrl=/pesanan");
  const [{ code }, { baru }] = await Promise.all([params, searchParams]);
  const o = await orderForBuyer(code, user.unitId);
  if (!o) notFound();
  const tol = await tolerances();
  return (
    <main className="mx-auto flex w-full max-w-[860px] flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <Link href="/pesanan" className="flex items-center gap-2 self-start text-[15px] text-graphite hover:text-ink">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Pesanan saya
      </Link>
      {baru ? <p className="rounded-2xl bg-ok-bg px-4 py-3 text-ok">Pesanan terkirim ke {o.seller.name}. Kode ambil muncul setelah TPS mengonfirmasi.</p> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-[14px] text-graphite">Pesanan {o.code}</p>
          <h1 className="text-[28px] leading-tight font-semibold md:text-[34px]">{o.seller.name}</h1>
        </div>
        <OrderBadge status={o.status} className="text-[14px]" />
      </div>

      <OrderSteps o={o} />

      {o.status === "DISIAPKAN" ? (
        <section aria-labelledby="kode" className="flex flex-col gap-4 rounded-3xl bg-ink p-6 text-paper md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1">
            <h2 id="kode" className="text-[15px] text-[#cfcfca]">
              Tunjukkan kode ini di kasir
            </h2>
            <p className="num text-[48px] leading-none font-semibold tracking-[0.12em]">
              {o.pickupCode.slice(0, 3)} {o.pickupCode.slice(3)}
            </p>
          </div>
          <div className="flex flex-col gap-1 text-[14px] text-[#e6e6e2]">
            {o.pickupDate ? <p>Rencana ambil {dateOnly(o.pickupDate)}</p> : null}
            <p className="flex items-start gap-1.5">
              <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> {o.seller.address ?? o.seller.region}
            </p>
            {o.seller.openHours ? (
              <p className="flex items-center gap-1.5">
                <Clock aria-hidden="true" className="h-4 w-4 shrink-0" /> {o.seller.openHours}
              </p>
            ) : null}
            {o.seller.lat !== null ? (
              <a href={`https://www.openstreetmap.org/directions?route=%3B${o.seller.lat}%2C${o.seller.lng}#map=16/${o.seller.lat}/${o.seller.lng}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 underline underline-offset-4">
                Rute ke lokasi <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                <span className="sr-only">(membuka OpenStreetMap di tab baru)</span>
              </a>
            ) : null}
          </div>
        </section>
      ) : null}
      {o.status === "MENUNGGU" ? <p className="rounded-2xl bg-warn-bg px-4 py-3 text-[15px] text-warn">Menunggu {o.seller.name} mengonfirmasi. Barang sudah dikunci untuk Anda dan tidak bisa dipesan orang lain.</p> : null}
      {o.status === "SELESAI" ? <p className="rounded-2xl bg-ok-bg px-4 py-3 text-[15px] text-ok">Selesai. Setiap karung ditimbang dua kali: saat dipasang di toko dan saat Anda ambil. Harga mengikuti timbangan kedua.</p> : null}

      <OrderLines o={o} tolerance={tol} />
      {o.note ? <p className="text-[15px] text-graphite">Catatan Anda: {o.note}</p> : null}
      {o.status === "MENUNGGU" || o.status === "DISIAPKAN" ? <CancelOrder code={o.code} /> : null}
    </main>
  );
}

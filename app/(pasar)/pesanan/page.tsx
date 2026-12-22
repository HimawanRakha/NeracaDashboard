import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, ChevronRight } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { ordersForBuyer } from "@/lib/market/queries";
import { ORDER_STATUS } from "@/lib/market/catalog";
import { dateOnly, kg, rupiah } from "@/lib/format";
import { OrderBadge, Photo } from "@/components/market/bits";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Pesanan saya" };
export const dynamic = "force-dynamic";

const TABS = ["", "MENUNGGU", "DISIAPKAN", "SELESAI", "DIBATALKAN"] as const;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; baru?: string }> }) {
  const user = await getSessionUser();
  if (!user || user.role !== "BUYER" || !user.unitId) redirect("/login?callbackUrl=/pesanan");
  const { status, baru } = await searchParams;
  const all = await ordersForBuyer(user.unitId);
  const list = status ? all.filter((o) => o.status === status) : all;
  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-4 py-6 md:px-6 md:py-8">
      <h1 className="text-[28px] leading-tight font-semibold md:text-[34px]">Pesanan saya</h1>
      {baru ? <p className="rounded-2xl bg-ok-bg px-4 py-3 text-ok">{baru} pesanan terkirim ke TPS. Anda akan melihat kode ambil setelah TPS mengonfirmasi.</p> : null}
      <nav aria-label="Status pesanan" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2 pb-1">
          {TABS.map((t) => {
            const n = t ? all.filter((o) => o.status === t).length : all.length;
            const active = (status ?? "") === t;
            return (
              <li key={t || "semua"}>
                <Link href={t ? `/pesanan?status=${t}` : "/pesanan"} aria-current={active ? "true" : undefined} className={cn("flex h-10 items-center gap-2 rounded-pill px-4 text-[14px] whitespace-nowrap", active ? "bg-ink text-paper" : "bg-concrete hover:bg-concrete-2")}>
                  {t ? ORDER_STATUS[t].label : "Semua"} <span className="num opacity-70">{n}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {list.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl bg-concrete p-8">
          <h2 className="text-xl font-semibold">Belum ada pesanan di sini</h2>
          <Link href="/pasar" className="rounded-pill bg-ink px-5 py-3 font-medium text-paper">
            Cari barang di pasar
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map((o) => (
            <li key={o.code}>
              <Link href={`/pesanan/${o.code}`} className="flex flex-col gap-3 rounded-3xl p-4 ring-1 ring-line transition-colors hover:bg-concrete/60 md:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[17px] font-semibold">{o.seller.name}</span>
                  <OrderBadge status={o.status} />
                </div>
                <div className="flex items-center gap-2">
                  {o.items.slice(0, 5).map((i) => (
                    <Photo key={i.qr} src={i.photo} alt="" className="h-14 w-16 rounded-lg" />
                  ))}
                  {o.items.length > 5 ? <span className="text-[13px] text-graphite">+{o.items.length - 5}</span> : null}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] text-graphite">
                  <span className="flex items-center gap-1.5">
                    <CalendarDays aria-hidden="true" className="h-4 w-4" />
                    {o.status === "SELESAI" ? `Diambil ${dateOnly(o.completedAt)}` : o.pickupDate ? `Rencana ambil ${dateOnly(o.pickupDate)}` : `Dipesan ${dateOnly(o.createdAt)}`}
                  </span>
                  <span className="flex items-center gap-2 text-ink">
                    <span className="num">{kg(o.finalWeightG ?? o.listedWeightG, 1)} kg</span>
                    <span className="num font-semibold">{rupiah(o.final ?? o.estimate)}</span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4 text-graphite" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

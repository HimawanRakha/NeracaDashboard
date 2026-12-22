import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, ChevronRight, MessageSquareText } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { ordersForSeller, type OrderView } from "@/lib/market/queries";
import { material } from "@/lib/market/catalog";
import { dateOnly, dateTime, kg, rupiah } from "@/lib/format";
import { OrderBadge, Photo } from "@/components/market/bits";
import { AcceptReject, PickupCodeForm } from "./order-actions";

export const metadata: Metadata = { title: "Pesanan masuk" };
export const dynamic = "force-dynamic";

export default async function KasirOrdersPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "OPERATOR" || !user.unitId) redirect("/");
  const all = await ordersForSeller(user.unitId);
  const waiting = all.filter((o) => o.status === "MENUNGGU");
  const ready = all.filter((o) => o.status === "DISIAPKAN");
  const closed = all.filter((o) => o.status === "SELESAI" || o.status === "DIBATALKAN").slice(0, 12);

  return (
    <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-4 p-3 md:p-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-4 self-start lg:sticky lg:top-[88px]">
        <PickupCodeForm />
        <section aria-labelledby="siap" className="flex flex-col gap-3 rounded-[28px] bg-paper p-4 md:p-5">
          <h2 id="siap" className="text-[18px] font-semibold">
            Siap diambil <span className="num font-normal text-graphite">{ready.length}</span>
          </h2>
          {ready.length === 0 ? (
            <p className="text-[14px] text-graphite">Belum ada. Pesanan yang Anda terima muncul di sini sampai pembeli datang.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {ready.map((o) => (
                <li key={o.code}>
                  <Link href={`/kasir/pesanan/${o.code}`} className="flex items-center gap-3 rounded-2xl bg-concrete px-3 py-3 hover:bg-concrete-2">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{o.buyer.name}</span>
                      <span className="text-[13px] text-graphite">
                        {o.items.length} karung, {kg(o.listedWeightG, 1)} kg{o.pickupDate ? `, ambil ${dateOnly(o.pickupDate)}` : ""}
                      </span>
                    </span>
                    <span className="text-[13px] font-medium">Layani</span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>

      <div className="flex min-w-0 flex-col gap-4">
        <section aria-labelledby="baru" className="flex flex-col gap-3 rounded-[28px] bg-paper p-4 md:p-5">
          <h1 id="baru" className="text-[24px] font-semibold md:text-[28px]">
            Pesanan baru <span className="num font-normal text-graphite">{waiting.length}</span>
          </h1>
          {waiting.length === 0 ? (
            <p className="py-6 text-[15px] text-graphite">Belum ada pesanan baru. Barang yang dipesan pembeli akan muncul di sini untuk Anda terima atau tolak.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {waiting.map((o) => (
                <li key={o.code}>
                  <IncomingOrder o={o} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {closed.length ? (
          <section aria-labelledby="riwayat" className="flex flex-col gap-3 rounded-[28px] bg-paper p-4 md:p-5">
            <h2 id="riwayat" className="text-[18px] font-semibold">
              Riwayat
            </h2>
            <ul className="divide-y divide-line">
              {closed.map((o) => (
                <li key={o.code}>
                  <Link href={`/kasir/pesanan/${o.code}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 hover:bg-concrete/50">
                    <span className="min-w-0 flex-1 font-medium">{o.buyer.name}</span>
                    <span className="text-[13px] text-graphite">{dateTime(o.completedAt ?? o.cancelledAt)}</span>
                    <span className="num w-28 text-right font-medium">{rupiah(o.final ?? o.estimate)}</span>
                    <OrderBadge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  );
}

function IncomingOrder({ o }: { o: OrderView }) {
  return (
    <article className="flex flex-col gap-4 rounded-3xl p-4 ring-1 ring-line md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col">
          <h3 className="text-[18px] font-semibold">{o.buyer.name}</h3>
          <p className="text-[13px] text-graphite">
            Pesanan {o.code}, masuk {dateTime(o.createdAt)}
          </p>
        </div>
        <p className="flex items-center gap-1.5 rounded-pill bg-concrete px-3 py-1.5 text-[14px]">
          <CalendarDays aria-hidden="true" className="h-4 w-4" /> {o.pickupDate ? `Ambil ${dateOnly(o.pickupDate)}` : "Tanggal ambil belum ditentukan"}
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {o.items.map((i) => (
          <li key={i.qr} className="flex items-center gap-3">
            <Photo src={i.photo} alt="" className="h-12 w-16 shrink-0 rounded-lg" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-medium">{material(i.category).label}</span>
              <span className="text-[12px] text-graphite">{i.qr}</span>
            </span>
            <span className="num text-[14px]">{kg(i.listedWeightG, 2)} kg</span>
            <span className="num w-24 text-right text-[14px] font-medium">{rupiah(i.estimate)}</span>
          </li>
        ))}
      </ul>
      {o.note ? (
        <p className="flex items-start gap-2 rounded-2xl bg-concrete px-3 py-2 text-[14px]">
          <MessageSquareText aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> {o.note}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-line pt-3">
        <p className="text-[15px]">
          Perkiraan <span className="num text-[20px] font-semibold">{rupiah(o.estimate)}</span>
        </p>
        <AcceptReject code={o.code} />
      </div>
    </article>
  );
}

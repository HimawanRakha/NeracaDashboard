"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipboardList, History, Navigation, Route, ScanLine } from "lucide-react";
import { OrderItems, PartyLine, PreorderNote } from "@/components/ship/order-bits";
import { OrderHistory } from "@/components/ship/order-history";
import { Ago, Empty } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { ReasonSheet } from "@/components/ui/reason-sheet";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { rupiah, tonOrKg } from "@/lib/format";
import type { Point } from "@/lib/geo";
import { ORDER_LABEL, STRATEGY_LABEL } from "@/lib/labels";
import type { OrderView } from "@/lib/orders";

const STEPS = ["MENUNGGU", "DISETUJUI", "DIKIRIM", "SELESAI"];
/** Empat ruas: dipesan, disetujui, di jalan, diterima. */
function Progress({ status }: { status: string }) {
  const at = STEPS.indexOf(status);
  return (
    <div className="w-full max-w-[340px]">
      <div className="flex gap-1" aria-hidden>{STEPS.map((s, i) => <span key={s} className={cn("h-2 flex-1 rounded-full", i <= at ? "bg-brand" : "bg-ghost")} />)}</div>
      <p className="pt-1.5 text-[14.5px] font-semibold">{ORDER_LABEL[status]}</p>
    </div>
  );
}

const maps = (from: Point, to: Point[]) => `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${from.lat},${from.lng}&destination=${to.length > 1 ? `${from.lat},${from.lng}` : `${to[0].lat},${to[0].lng}`}${to.length > 1 ? `&waypoints=${to.map((s) => `${s.lat},${s.lng}`).join("%7C")}` : ""}`;

/** Pesanan dari satu rekomendasi ditampilkan sebagai satu rute, sesuai urutan jemputnya. */
function grouped(orders: OrderView[]) {
  const out: { plan: OrderView["plan"]; orders: OrderView[] }[] = [];
  for (const o of orders) {
    const g = o.plan ? out.find((x) => x.plan?.code === o.plan!.code) : null;
    if (g) g.orders.push(o);
    else out.push({ plan: o.plan, orders: [o] });
  }
  for (const g of out) g.orders.sort((a, b) => (a.plan?.seq ?? 0) - (b.plan?.seq ?? 0));
  // Yang menunggu tindakan pembeli didahulukan: terima dulu, lalu ambil, lalu yang masih menunggu pemasok.
  const rank = (g: (typeof out)[number]) => Math.min(...g.orders.map((o) => ({ DIKIRIM: 0, DISETUJUI: 1 } as Record<string, number>)[o.status] ?? 2));
  return out.sort((a, b) => rank(a) - rank(b));
}

export function PurchaseList({ orders, done, origin }: { orders: OrderView[]; done?: boolean; origin: Point }) {
  const router = useRouter();
  const [cancel, setCancel] = useState<OrderView | null>(null);
  if (!orders.length) return done ? <Empty icon={History} title="Belum ada riwayat" /> : <Empty icon={ClipboardList} title="Tidak ada pesanan berjalan" action={<ButtonLink href="/beli/rekomendasi" icon={Route}>Cari pemasok</ButtonLink>} />;
  if (done) return <OrderHistory orders={orders} side="beli" />;
  return (
    <>
      <ul className="flex flex-col gap-4">
        {grouped(orders).map((g) => {
          const pickup = g.orders.filter((o) => o.status === "DISETUJUI");
          return (
            <li key={g.orders[0].id} className={cn(g.plan && g.orders.length > 1 && "rounded-[32px] bg-mist px-4 pt-4 pb-1 sm:px-7 sm:pt-6")}>
              {g.plan && g.orders.length > 1 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
                  <p className="flex items-center gap-3 font-semibold"><span className="grid size-11 place-items-center rounded-full bg-lime"><Route className="size-5" aria-hidden /></span>Rute {STRATEGY_LABEL[g.plan.strategy].toLowerCase()}, {tonOrKg(g.plan.needG)} dari {g.orders.length} pemasok</p>
                  {pickup.length > 1 ? <ButtonLink href={maps(origin, pickup.map((o) => o.seller))} target="_blank" rel="noreferrer" variant="putih" size="s" className="h-11" icon={Navigation}>Petunjuk jalan</ButtonLink> : null}
                </div>
              ) : null}
              <ul>
                {g.orders.map((o) => (
                  <li key={o.id} className="grid items-start gap-x-8 gap-y-5 border-b border-line py-7 last:border-0 lg:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="flex min-w-0 flex-col gap-4">
                      <PartyLine who={o.seller} from={o.buyer} />
                      <Progress status={o.status} />
                      <OrderItems items={o.items} />
                      <PreorderNote o={o} />
                    </div>
                    <div className="flex flex-col gap-4 lg:w-[270px] lg:items-end lg:text-right">
                      <div><p className="num text-[28px] leading-none font-bold tracking-[-0.045em]">{rupiah(o.goodsRp)}</p><p className="pt-1.5 text-[14.5px] text-slate"><span className="num">{o.code}</span>, <Ago at={o.createdAt} /></p></div>
                      {o.resi ? <div className="flex flex-wrap gap-2 lg:justify-end">
                        {o.status === "DIKIRIM" ? <ButtonLink href={`/beli/terima?resi=${o.resi.code}`} icon={ScanLine}>Terima barang</ButtonLink> : null}
                        {o.status === "DISETUJUI" && !(g.plan && pickup.length > 1) ? <ButtonLink href={maps(origin, [o.seller])} target="_blank" rel="noreferrer" icon={Navigation}>Petunjuk jalan</ButtonLink> : null}
                        <ButtonLink href={`/lacak/${o.resi.code}`} variant="garis" className="num">{o.resi.code}</ButtonLink>
                      </div> : null}
                      {o.status === "MENUNGGU" || o.status === "DISETUJUI" ? <button type="button" onClick={() => setCancel(o)} className="min-h-11 self-start text-[15px] font-semibold text-red underline-offset-4 hover:underline lg:self-end">Batalkan pesanan</button> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      <ReasonSheet open={Boolean(cancel)} onClose={() => setCancel(null)} title="Batalkan pesanan?" picks={["Kebutuhan berubah", "Sudah dapat dari tempat lain", "Jadwal tidak cocok"]} action="Batalkan pesanan" onSubmit={async (reason) => { try { await api(`/pesanan/${cancel!.id}/tutup`, { method: "POST", json: { reason } }); toast("Pesanan dibatalkan"); setCancel(null); router.refresh(); } catch (e) { toastError(e); } }}>
        <p className="pb-4 text-slate">{cancel?.seller.name} akan melihat alasannya.</p>
      </ReasonSheet>
    </>
  );
}

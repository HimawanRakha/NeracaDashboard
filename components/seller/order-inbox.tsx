"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Check, ClipboardList, Printer, ScanLine } from "lucide-react";
import { api } from "@/lib/api-client";
import type { OrderView } from "@/lib/orders";
import { rupiah } from "@/lib/format";
import { TabNav } from "@/components/app/tab-nav";
import { OrderItems, PartyLine, PreorderNote } from "@/components/ship/order-bits";
import { OrderHistory } from "@/components/ship/order-history";
import { Ago, Empty } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { ReasonSheet } from "@/components/ui/reason-sheet";
import { toast, toastError } from "@/components/ui/toast";

export type InboxTab = "baru" | "siap" | "jalan" | "selesai";
const TABS: { key: InboxTab; label: string; empty: string }[] = [
  { key: "baru", label: "Baru", empty: "Belum ada pesanan baru" },
  { key: "siap", label: "Siap diambil", empty: "Tidak ada yang menunggu diambil" },
  { key: "jalan", label: "Di jalan", empty: "Tidak ada kiriman di jalan" },
  { key: "selesai", label: "Riwayat", empty: "Belum ada riwayat" },
];

/** Pesanan masuk. Menyetujui satu pesanan langsung menerbitkan resi QR-nya. */
export function OrderInbox({ tab, counts, orders, qr, shipHref }: { tab: InboxTab; counts: Record<InboxTab, number>; orders: OrderView[]; qr: Record<string, string>; shipHref: string }) {
  const router = useRouter();
  const path = usePathname();
  const [busy, setBusy] = useState<string | null>(null);
  const [reject, setReject] = useState<OrderView | null>(null);
  const approve = async (o: OrderView) => {
    setBusy(o.id);
    try {
      const r = await api<{ code: string }>(`/pesanan/${o.id}/setujui`, { method: "POST", json: {} });
      toast(`Disetujui. Resi ${r.code} terbit.`, { href: `${path}?tab=siap`, link: "Buka" });
      router.refresh();
    } catch (e) { toastError(e); } finally { setBusy(null); }
  };
  return (
    <>
      <TabNav label="Status pesanan" current={tab} className="mb-2" items={TABS.map((t) => ({ key: t.key, href: `${path}?tab=${t.key}`, label: t.label, count: t.key === "selesai" ? undefined : counts[t.key], urgent: t.key === "baru" }))} />
      {orders.length && tab === "selesai" ? <div className="pt-4"><OrderHistory orders={orders} side="jual" /></div> : orders.length ? (
        <ul>
          {orders.map((o) => (
            <li key={o.id} className="grid items-start gap-x-8 gap-y-5 border-b border-line py-8 last:border-0 lg:grid-cols-[minmax(0,1fr)_auto]">
              <div className="flex min-w-0 flex-col gap-4">
                <PartyLine who={o.buyer} from={o.seller} />
                <OrderItems items={o.items} />
                <PreorderNote o={o} />
                {o.note ? <p className="max-w-[60ch] rounded-2xl bg-mist px-4 py-2.5 text-[15px]">{o.note}</p> : null}
              </div>
              <div className="flex flex-col gap-4 lg:w-[270px] lg:items-end lg:text-right">
                <div><p className="num text-[28px] leading-none font-bold tracking-[-0.045em]">{rupiah(o.goodsRp)}</p><p className="pt-1.5 text-[14.5px] text-slate"><span className="num">{o.code}</span>, <Ago at={o.createdAt} /></p></div>
                {o.status === "MENUNGGU" ? <div className="flex gap-2.5"><Button variant="halus" size="l" onClick={() => setReject(o)}>Tolak</Button><Button size="l" icon={Check} busy={busy === o.id} onClick={() => approve(o)}>Setujui</Button></div> : null}
                {o.status === "DISETUJUI" && o.resi ? (
                  <div className="flex items-center gap-4 lg:flex-row-reverse">
                    <span role="img" aria-label={`QR resi ${o.resi.code}`} className="size-24 shrink-0 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr[o.resi.code] ?? "" }} />
                    <div className="flex flex-col gap-2 lg:items-end"><p className="num font-bold">{o.resi.code}</p><ButtonLink size="s" className="h-11" icon={ScanLine} href={`${shipHref}?resi=${o.resi.code}`}>Kirim</ButtonLink><ButtonLink size="s" className="h-11" variant="garis" icon={Printer} href={`/resi/${o.resi.code}/label`}>Label</ButtonLink></div>
                  </div>
                ) : null}
                {o.status === "DISETUJUI" ? <button type="button" onClick={() => setReject(o)} className="min-h-11 text-[15px] font-semibold text-red underline-offset-4 hover:underline">Batalkan pesanan</button> : null}
                {o.status === "DIKIRIM" && o.resi ? <ButtonLink variant="garis" size="s" className="h-11 self-start lg:self-end" href={`/lacak/${o.resi.code}`}>{o.resi.code}</ButtonLink> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty icon={ClipboardList} title={TABS.find((t) => t.key === tab)!.empty} className="mt-6" />}
      <ReasonSheet open={Boolean(reject)} onClose={() => setReject(null)} title={reject?.status === "DISETUJUI" ? "Batalkan pesanan?" : "Tolak pesanan?"} picks={["Stok tidak cukup", "Harga berubah", "Jadwal penuh"]} action={reject?.status === "DISETUJUI" ? "Batalkan pesanan" : "Tolak pesanan"} onSubmit={async (reason) => { try { await api(`/pesanan/${reject!.id}/tutup`, { method: "POST", json: { reason } }); toast("Pesanan ditutup. Stoknya dilepas lagi."); setReject(null); router.refresh(); } catch (e) { toastError(e); } }}>
        <p className="pb-4 text-slate">Pembeli akan melihat alasannya.</p>
      </ReasonSheet>
    </>
  );
}

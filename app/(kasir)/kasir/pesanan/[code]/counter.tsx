"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Check, CircleCheck, Printer, Scale } from "lucide-react";
import { ScaleScreen, useLiveScale } from "@/components/kasir/live-scale";
import { OrderBadge, Photo, WeighDelta } from "@/components/market/bits";
import { OrderLines } from "@/components/market/order-parts";
import { Spinner } from "@/components/ui/button";
import { lineTotal, material } from "@/lib/market/catalog";
import type { OrderView } from "@/lib/market/queries";
import { dateTime, kg, rupiah } from "@/lib/format";
import { cn } from "@/lib/cn";
import { completeOrderAction, weighItemAction } from "../../actions";
import { AcceptReject } from "../order-actions";

/** Meja kasir saat pembeli mengambil pesanan: timbang ulang tiap karung, hitung, selesai. */
export function Counter({ order, tolerance, store, cashier }: { order: OrderView; tolerance: Record<string, number>; store: { name: string; address: string | null }; cashier: string }) {
  const router = useRouter();
  const [used, setUsed] = useState<Set<string>>(() => new Set());
  const scale = useLiveScale(used);
  const [finals, setFinals] = useState<Record<string, number>>(() => Object.fromEntries(order.items.filter((i) => i.finalWeightG !== null).map((i) => [i.qr, i.finalWeightG!])));
  const [selected, setSelected] = useState<string | null>(() => order.items.find((i) => i.finalWeightG === null)?.qr ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(order.status === "SELESAI");
  const [doneAt, setDoneAt] = useState(order.completedAt);

  const lines = useMemo(
    () =>
      order.items.map((i) => {
        const f = finals[i.qr] ?? null;
        return { ...i, finalWeightG: f, final: f === null ? null : lineTotal(f, i.pricePerKg) };
      }),
    [order.items, finals],
  );
  const allWeighed = lines.every((l) => l.finalWeightG !== null);
  const total = lines.reduce((s, l) => s + (l.final ?? 0), 0);
  const totalG = lines.reduce((s, l) => s + (l.finalWeightG ?? 0), 0);
  const reading = scale.reading;
  const active = order.status === "DISIAPKAN" && !done;

  const weigh = async () => {
    if (!reading || !selected) return;
    setBusy(true);
    setError(null);
    const r = await weighItemAction({ code: order.code, qr: selected, readingId: reading.id });
    setBusy(false);
    setUsed((u) => new Set(u).add(reading.id));
    if (!r.ok) {
      setError(r.error);
      return;
    }
    const next = { ...finals, [selected]: r.data.finalWeightG };
    setFinals(next);
    setSelected(order.items.find((i) => next[i.qr] === undefined)?.qr ?? null);
  };

  const complete = async () => {
    setBusy(true);
    setError(null);
    const r = await completeOrderAction(order.code);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setDone(true);
    setDoneAt(new Date().toISOString());
    router.refresh();
  };

  return (
    <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-4 p-3 md:p-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <section aria-labelledby="judul" className="flex min-w-0 flex-col gap-4 rounded-[28px] bg-paper p-4 md:p-5 print:hidden">
        <Link href="/kasir/pesanan" className="flex items-center gap-2 self-start text-[14px] text-graphite hover:text-ink">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Pesanan
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col">
            <h1 id="judul" className="text-[24px] leading-tight font-semibold md:text-[28px]">
              {order.buyer.name}
            </h1>
            <p className="text-[14px] text-graphite">
              Pesanan {order.code}, dipesan oleh {order.buyerUser}
            </p>
          </div>
          {order.status === "DISIAPKAN" || order.status === "SELESAI" ? (
            <p className="flex flex-col items-end rounded-2xl bg-concrete px-4 py-2">
              <span className="text-[12px] text-graphite">Kode ambil pembeli</span>
              <span className="num text-[22px] font-semibold tracking-[0.12em]">
                {order.pickupCode.slice(0, 3)} {order.pickupCode.slice(3)}
              </span>
            </p>
          ) : (
            <OrderBadge status={order.status} />
          )}
        </div>

        {order.status === "MENUNGGU" ? (
          <div className="flex flex-col gap-3 rounded-3xl bg-warn-bg p-4">
            <p className="text-[15px] text-warn">Pesanan ini belum Anda terima. Terima dulu sebelum menimbang.</p>
            <AcceptReject code={order.code} />
          </div>
        ) : null}

        {active ? (
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-3">
              <ScaleScreen scale={scale} compact hint={selected ? `Letakkan karung ${selected} di timbangan.` : "Semua karung sudah ditimbang."} />
              <button
                type="button"
                onClick={weigh}
                disabled={!reading || !selected || busy}
                className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-pill bg-ink px-6 text-[17px] font-semibold text-paper hover:bg-[#333] disabled:cursor-not-allowed disabled:bg-[#b7b7b3]"
              >
                {busy ? <Spinner className="h-5 w-5" /> : <Scale aria-hidden="true" className="h-5 w-5" />}
                {!selected ? "Semua sudah ditimbang" : !reading ? "Tunggu berat stabil" : `Catat ${kg(reading.weightG, 2)} kg`}
              </button>
              {error ? (
                <p role="alert" className="rounded-2xl bg-bad-bg px-3 py-2 text-[14px] text-bad">
                  {error}
                </p>
              ) : null}
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[15px] font-medium">Karung di pesanan ini</legend>
              {lines.map((l) => {
                const isSel = selected === l.qr;
                const weighed = l.finalWeightG !== null;
                return (
                  <button
                    key={l.qr}
                    type="button"
                    disabled={weighed}
                    aria-pressed={isSel}
                    onClick={() => setSelected(l.qr)}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl p-2.5 text-left transition-colors",
                      isSel ? "bg-paper ring-2 ring-ink" : weighed ? "bg-ok-bg/60" : "cursor-pointer bg-concrete hover:bg-concrete-2",
                    )}
                  >
                    <Photo src={l.photo} alt="" className="h-14 w-16 shrink-0 rounded-lg" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[15px] font-medium">{material(l.category).label}</span>
                      <span className="text-[12px] text-graphite">
                        {l.qr}, di toko {kg(l.listedWeightG, 2)} kg
                      </span>
                      {weighed ? (
                        <span className="flex flex-wrap items-center gap-2 text-[13px]">
                          <span className="num font-medium">Ditimbang {kg(l.finalWeightG, 2)} kg</span>
                          <WeighDelta listedG={l.listedWeightG} finalG={l.finalWeightG!} toleranceBp={tolerance[l.category] ?? 300} />
                        </span>
                      ) : (
                        <span className="text-[13px] text-graphite">{isSel ? "Sedang ditimbang" : "Belum ditimbang"}</span>
                      )}
                    </span>
                    {weighed ? <CircleCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-ok" /> : null}
                  </button>
                );
              })}
            </fieldset>
          </div>
        ) : null}
        {!active && order.status !== "MENUNGGU" ? (
          <OrderLines o={{ ...order, items: lines, finalWeightG: allWeighed ? totalG : null, final: allWeighed ? total : null }} tolerance={tolerance} />
        ) : null}
        {order.status === "DIBATALKAN" ? <p className="rounded-2xl bg-bad-bg px-4 py-3 text-bad">Dibatalkan {dateTime(order.cancelledAt)}. {order.cancelReason}</p> : null}
        {done ? (
          <p className="flex items-center gap-2 rounded-2xl bg-ok-bg px-4 py-3 text-ok">
            <Check aria-hidden="true" className="h-5 w-5" /> Selesai. Barang sudah diserahkan dan tercatat atas nama {order.buyer.name}.
          </p>
        ) : null}
      </section>

      <aside aria-labelledby="struk" className="flex flex-col gap-3 self-start rounded-[28px] bg-paper p-5 lg:sticky lg:top-[88px] print:max-w-[80mm] print:rounded-none print:p-0">
        <div className="flex flex-col items-center gap-0.5 border-b border-dashed border-line pb-3 text-center">
          <h2 id="struk" className="text-[17px] font-semibold">
            {store.name}
          </h2>
          {store.address ? <p className="text-[12px] text-graphite">{store.address}</p> : null}
          <p className="num text-[12px] text-graphite">
            {order.code}, {dateTime(doneAt ?? new Date().toISOString())}
          </p>
        </div>
        <ul className="flex flex-col gap-2.5">
          {lines.map((l) => (
            <li key={l.qr} className="flex flex-col text-[14px]">
              <span className="flex justify-between gap-2">
                <span className="font-medium">{material(l.category).short}</span>
                <span className="num font-medium">{l.final === null ? "…" : rupiah(l.final)}</span>
              </span>
              <span className="num text-[12px] text-graphite">
                {l.finalWeightG === null ? `belum ditimbang (di toko ${kg(l.listedWeightG, 2)} kg)` : `${kg(l.finalWeightG, 2)} kg × ${rupiah(l.pricePerKg)}`}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1 border-t border-dashed border-line pt-3">
          <p className="flex justify-between text-[14px]">
            <span>Berat</span>
            <span className="num">{kg(totalG, 2)} kg</span>
          </p>
          <p className="flex items-baseline justify-between">
            <span className="text-[15px] font-medium">Total bayar</span>
            <span className="num text-[28px] font-semibold">{rupiah(total)}</span>
          </p>
          <p className="text-[12px] text-graphite">
            Pembeli {order.buyer.name}. Kasir {cashier}. Berat dari timbangan, harga sesuai yang tertera di toko saat dipesan.
          </p>
        </div>
        {active ? (
          <button type="button" onClick={complete} disabled={!allWeighed || busy} className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-pill bg-ink text-[16px] font-semibold text-paper hover:bg-[#333] disabled:cursor-not-allowed disabled:bg-[#b7b7b3] print:hidden">
            {busy ? <Spinner className="h-5 w-5" /> : <Check aria-hidden="true" className="h-5 w-5" />}
            {allWeighed ? "Selesai, pembeli sudah bayar" : `Timbang ${lines.filter((l) => l.finalWeightG === null).length} karung lagi`}
          </button>
        ) : null}
        {done ? (
          <button type="button" onClick={() => window.print()} className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-pill ring-1 ring-ink hover:bg-concrete print:hidden">
            <Printer aria-hidden="true" className="h-4 w-4" /> Cetak struk
          </button>
        ) : null}
      </aside>
    </main>
  );
}

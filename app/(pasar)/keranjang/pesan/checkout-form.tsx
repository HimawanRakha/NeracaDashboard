"use client";

import { useActionState, useMemo } from "react";
import { HandCoins, Scale } from "lucide-react";
import { checkoutAction, type ActionState } from "@/app/(pasar)/actions";
import { MaterialTag, Photo } from "@/components/market/bits";
import { Spinner } from "@/components/ui/button";
import type { Listing } from "@/lib/market/queries";
import { kg, rupiah } from "@/lib/format";

type Item = Listing & { storeId: string };

export function CheckoutForm({ items, buyerName, defaultDate }: { items: Item[]; buyerName: string; defaultDate: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(checkoutAction, { ok: false, message: null, error: null });
  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) m.set(i.storeId, [...(m.get(i.storeId) ?? []), i]);
    return [...m.entries()];
  }, [items]);
  const total = items.reduce((s, i) => s + i.total, 0);
  const weight = items.reduce((s, i) => s + i.weightG, 0);

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
      <div className="flex flex-col gap-4">
        {groups.map(([storeId, g], idx) => (
          <fieldset key={storeId} className="flex flex-col gap-4 rounded-3xl p-5 ring-1 ring-line">
            <legend className={groups.length > 1 ? "px-1 text-[13px] text-graphite" : "sr-only"}>
              Pesanan {idx + 1} dari {groups.length}
            </legend>
            <h2 className="-mt-2 text-[20px] font-semibold">{g[0].store.name}</h2>
            <ul className="flex flex-col gap-2">
              {g.map((i) => (
                <li key={i.qr} className="flex items-center gap-3">
                  <input type="hidden" name="qr" value={i.qr} />
                  <Photo src={i.photo} alt="" className="h-12 w-16 rounded-lg" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <MaterialTag code={i.category} long className="text-[15px]" />
                    <span className="num text-[13px] text-graphite">
                      {kg(i.weightG, 2)} kg × {rupiah(i.pricePerKg)}
                    </span>
                  </span>
                  <span className="num font-medium">{rupiah(i.total)}</span>
                </li>
              ))}
            </ul>
            <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
              <label className="flex flex-col gap-1.5 text-[14px] font-medium">
                Rencana tanggal ambil
                <input type="date" name={`pickup_${storeId}`} defaultValue={defaultDate} min={defaultDate.slice(0, 10)} required className="h-12 rounded-xl bg-concrete px-3 text-[16px] font-normal outline-none focus:ring-2 focus:ring-ink" />
              </label>
              <label className="flex flex-col gap-1.5 text-[14px] font-medium">
                Catatan untuk TPS (opsional)
                <input type="text" name={`note_${storeId}`} maxLength={300} placeholder="Mis. datang jam 10 pagi pakai pikap" className="h-12 rounded-xl bg-concrete px-3 text-[16px] font-normal outline-none placeholder:text-mute focus:ring-2 focus:ring-ink" />
              </label>
            </div>
          </fieldset>
        ))}
      </div>

      <aside className="flex flex-col gap-4 rounded-3xl bg-concrete p-5 lg:sticky lg:top-24">
        <p className="text-[14px] text-graphite">Dipesan atas nama {buyerName}</p>
        <div className="flex flex-col gap-2 text-[15px]">
          <p className="flex justify-between">
            <span>Berat dari timbangan TPS</span>
            <span className="num">{kg(weight, 2)} kg</span>
          </p>
          <p className="flex items-baseline justify-between">
            <span className="font-medium">Perkiraan total</span>
            <span className="num text-[24px] font-semibold">{rupiah(total)}</span>
          </p>
        </div>
        <ul className="flex flex-col gap-2 text-[14px] text-graphite">
          <li className="flex gap-2">
            <Scale aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> Saat diambil, kasir menimbang ulang setiap karung. Harga akhir mengikuti berat itu.
          </li>
          <li className="flex gap-2">
            <HandCoins aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> Bayar di tempat, tunai atau transfer ke TPS. Tidak ada pembayaran di aplikasi.
          </li>
        </ul>
        {state.error ? (
          <p role="alert" className="rounded-xl bg-bad-bg px-3 py-2 text-[14px] text-bad">
            {state.error}
          </p>
        ) : null}
        <button type="submit" disabled={pending} className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-pill bg-ink text-[17px] font-semibold text-paper hover:bg-[#333] disabled:opacity-60">
          {pending ? <Spinner className="h-5 w-5" /> : null}
          {groups.length > 1 ? `Buat ${groups.length} pesanan` : "Buat pesanan"}
        </button>
      </aside>
    </form>
  );
}

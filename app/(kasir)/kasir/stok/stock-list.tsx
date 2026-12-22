"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { MaterialTag, Photo, VerifyChips } from "@/components/market/bits";
import { Spinner } from "@/components/ui/button";
import { gradeLabel, SALE_STATE_LABEL } from "@/lib/market/catalog";
import type { Listing } from "@/lib/market/queries";
import { dateOnly, kg, rupiah } from "@/lib/format";
import { cn } from "@/lib/cn";
import { updatePriceAction, withdrawAction } from "../actions";

const TABS = [
  { key: "TERSEDIA", label: "Dijual" },
  { key: "DIPESAN", label: "Dipesan" },
  { key: "TERJUAL", label: "Terjual" },
  { key: "DITARIK", label: "Ditarik" },
] as const;

/** Stok toko: ubah harga atau tarik barang yang belum dipesan. */
export function StockList({ items }: { items: Listing[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("TERSEDIA");
  const list = useMemo(() => items.filter((i) => i.saleState === tab), [items, tab]);
  const sum = list.reduce((s, i) => s + i.weightG, 0);
  return (
    <section aria-labelledby="stok" className="flex flex-col gap-4 rounded-[28px] bg-paper p-4 md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 id="stok" className="text-[24px] font-semibold md:text-[28px]">
          Stok toko
        </h1>
        <p className="num text-[14px] text-graphite">
          {list.length} karung, {kg(sum, 1)} kg
        </p>
      </div>
      <div role="tablist" aria-label="Status barang" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn("h-10 cursor-pointer rounded-pill px-4 text-[14px]", tab === t.key ? "bg-ink text-paper" : "bg-concrete hover:bg-concrete-2")}
          >
            {t.label} <span className="num opacity-70">{items.filter((i) => i.saleState === t.key).length}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="py-8 text-center text-[15px] text-graphite">Tidak ada barang {SALE_STATE_LABEL[tab].toLowerCase()}.</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((i) => (
            <StockRow key={i.qr} item={i} />
          ))}
        </ul>
      )}
    </section>
  );
}

function StockRow({ item }: { item: Listing }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(item.pricePerKg);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Gagal");
      else {
        setEditing(false);
        router.refresh();
      }
    });
  const canEdit = item.saleState === "TERSEDIA";

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
      <Link href={`/barang/${item.qr}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Photo src={item.photo} alt="" className="h-16 w-20 shrink-0 rounded-xl" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <MaterialTag code={item.category} long className="text-[15px] font-medium" />
          <span className="text-[13px] text-graphite">
            {item.qr}, {gradeLabel(item.grade).toLowerCase()}, dipasang {dateOnly(item.listedAt)}
          </span>
          <VerifyChips cvTop={item.cvTop} category={item.category} />
        </span>
      </Link>
      <span className="num shrink-0 text-[15px] font-medium sm:w-24 sm:text-right">{kg(item.weightG, 2)} kg</span>
      {editing ? (
        <form
          className="flex shrink-0 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updatePriceAction(item.qr, price));
          }}
        >
          <label className="sr-only" htmlFor={`p-${item.qr}`}>
            Harga per kg
          </label>
          <input id={`p-${item.qr}`} type="number" min={0} step={50} value={price} onChange={(e) => setPrice(Number(e.target.value) || 0)} className="num h-11 w-28 rounded-xl bg-concrete px-3 text-right outline-none focus:ring-2 focus:ring-ink" />
          <button type="submit" disabled={pending} className="flex h-11 cursor-pointer items-center gap-1 rounded-pill bg-ink px-4 text-[14px] font-medium text-paper">
            {pending ? <Spinner /> : null} Simpan
          </button>
          <button type="button" onClick={() => setEditing(false)} className="h-11 cursor-pointer rounded-pill px-3 text-[14px] ring-1 ring-line">
            Batal
          </button>
        </form>
      ) : (
        <span className="flex shrink-0 items-center gap-2 sm:w-[300px] sm:justify-end">
          <span className="num flex flex-col text-right">
            <span className="text-[15px] font-semibold">{rupiah(item.total)}</span>
            <span className="text-[12px] text-graphite">{rupiah(item.pricePerKg)} per kg</span>
          </span>
          {canEdit ? (
            <>
              <button type="button" onClick={() => setEditing(true)} className="flex h-10 cursor-pointer items-center gap-1 rounded-pill px-3 text-[13px] ring-1 ring-line hover:bg-concrete">
                <Pencil aria-hidden="true" className="h-3.5 w-3.5" /> Harga
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (confirm(`Tarik ${item.qr} dari toko? Barang tidak tampil lagi untuk pembeli.`)) run(() => withdrawAction(item.qr));
                }}
                className="h-10 cursor-pointer rounded-pill px-3 text-[13px] text-bad ring-1 ring-bad/30 hover:bg-bad-bg"
              >
                Tarik
              </button>
            </>
          ) : null}
        </span>
      )}
      {error ? <p className="text-[13px] text-bad sm:basis-full">{error}</p> : null}
    </li>
  );
}

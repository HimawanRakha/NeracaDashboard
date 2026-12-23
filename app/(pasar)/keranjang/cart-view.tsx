"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ShoppingBag, Store, Trash2 } from "lucide-react";
import { removeFromCartAction } from "@/app/(pasar)/actions";
import { MaterialTag, Photo } from "@/components/market/bits";
import { gradeLabel, km } from "@/lib/market/catalog";
import type { Listing } from "@/lib/market/queries";
import { kg, rupiah } from "@/lib/format";
import { cn } from "@/lib/cn";

type Item = Listing & { available: boolean; storeId: string };

/** Keranjang dikelompokkan per toko; pembeli mencentang barang yang ingin dipesan sekarang. */
export function CartView({ items }: { items: Item[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(() => new Set(items.filter((i) => i.available).map((i) => i.qr)));
  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) m.set(i.storeId, [...(m.get(i.storeId) ?? []), i]);
    return [...m.values()];
  }, [items]);
  const chosen = items.filter((i) => i.available && picked.has(i.qr));
  const total = chosen.reduce((s, i) => s + i.total, 0);
  const weight = chosen.reduce((s, i) => s + i.weightG, 0);
  const stores = new Set(chosen.map((i) => i.storeId)).size;

  const toggle = (qrs: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const q of qrs) (on ? next.add(q) : next.delete(q));
      return next;
    });

  if (items.length === 0) {
    return (
      <div className="wash-spring flex flex-col items-start gap-3 rounded-[28px] p-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-paper text-leaf ring-1 ring-line">
          <ShoppingBag aria-hidden="true" className="h-7 w-7" />
        </span>
        <h2 className="text-xl font-semibold text-forest">Keranjang masih kosong</h2>
        <p className="text-graphite">Cari barang di pasar, lalu tekan tombol tambah di kartu barang.</p>
        <div className="flex gap-2">
          <Link href="/pasar" className="rounded-pill bg-forest px-5 py-3 font-medium text-paper hover:bg-leaf">
            Buka pasar
          </Link>
          <Link href="/cari" className="rounded-pill bg-paper px-5 py-3 text-forest ring-1 ring-line hover:bg-mint-2">
            Lihat semua barang
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
      <div className="flex flex-col gap-4">
        {groups.map((g) => {
          const avail = g.filter((i) => i.available).map((i) => i.qr);
          const allOn = avail.length > 0 && avail.every((q) => picked.has(q));
          const s = g[0].store;
          return (
            <section key={g[0].storeId} className="overflow-hidden rounded-[26px] bg-paper ring-1 ring-line">
              <header className="flex items-center gap-3 border-b border-line bg-mint-2 px-4 py-3">
                <input type="checkbox" checked={allOn} disabled={!avail.length} onChange={(e) => toggle(avail, e.target.checked)} className="h-5 w-5 cursor-pointer accent-leaf" aria-label={`Pilih semua dari ${s.name}`} />
                <Store aria-hidden="true" className="h-4 w-4 text-leaf" />
                <Link href={`/toko/${s.code}`} className="min-w-0 flex-1 truncate font-medium text-forest hover:underline">
                  {s.name}
                </Link>
                <span className="shrink-0 text-[13px] text-graphite">
                  {s.region.replace(", Sidoarjo", "")}
                  {g[0].distanceKm !== null ? `, ${km(g[0].distanceKm)}` : ""}
                </span>
              </header>
              <ul className="divide-y divide-line">
                {g.map((i) => (
                  <li key={i.qr} className={cn("flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap", !i.available && "bg-concrete/40")}>
                    <input
                      type="checkbox"
                      checked={i.available && picked.has(i.qr)}
                      disabled={!i.available}
                      onChange={(e) => toggle([i.qr], e.target.checked)}
                      className="h-5 w-5 cursor-pointer accent-leaf"
                      aria-label={`Pilih ${i.qr}`}
                    />
                    <Link href={`/barang/${i.qr}`} className="shrink-0">
                      <Photo src={i.photo} alt="" className="h-16 w-16 rounded-2xl md:h-18 md:w-18" />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <MaterialTag code={i.category} long className="text-[15px] font-medium" />
                      <span className="text-[13px] text-graphite">
                        <span className="num">{kg(i.weightG, 2)} kg</span>, kualitas {gradeLabel(i.grade).toLowerCase()}, {rupiah(i.pricePerKg)} per kg
                      </span>
                      {!i.available ? <span className="text-[13px] font-medium text-bad">Sudah dipesan pembeli lain atau ditarik penjual</span> : null}
                    </div>
                    <span className={cn("num ml-auto shrink-0 text-[16px] font-semibold text-forest sm:ml-0", !i.available && "text-mute line-through")}>{rupiah(i.total)}</span>
                    <form action={removeFromCartAction}>
                      <input type="hidden" name="qr" value={i.qr} />
                      <button type="submit" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-pill text-graphite hover:bg-concrete hover:text-bad" aria-label={`Hapus ${i.qr} dari keranjang`}>
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <aside className="panel-forest sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] flex items-center gap-3 rounded-[26px] p-3 pl-5 shadow-[0_18px_40px_-16px_rgba(6,35,29,0.6)] lg:top-24 lg:bottom-auto lg:flex-col lg:items-stretch lg:gap-3 lg:p-6 lg:shadow-none">
        <p className="hidden text-[14px] text-[#b9d3c6] lg:block">
          {chosen.length} barang dari {stores} toko, <span className="num">{kg(weight, 1)} kg</span>
        </p>
        <p className="flex min-w-0 flex-1 flex-col leading-tight lg:flex-row lg:items-baseline lg:justify-between lg:gap-2">
          <span className="text-[12px] text-[#b9d3c6] lg:text-[15px] lg:text-paper">
            <span className="lg:hidden">{chosen.length} barang, </span>Perkiraan total
          </span>
          <span className="num truncate text-[19px] font-semibold lg:text-[26px]">{rupiah(total)}</span>
        </p>
        <p className="hidden text-[13px] text-[#b9d3c6] lg:block">Dibayar di TPS saat barang diambil, sesuai berat timbangan kasir.</p>
        <button
          type="button"
          disabled={!chosen.length}
          onClick={() => router.push(`/keranjang/pesan?pilih=${chosen.map((i) => i.qr).join(",")}`)}
          className="h-12 shrink-0 cursor-pointer rounded-pill bg-lime px-6 text-[15px] font-semibold text-forest hover:bg-[#eef56a] disabled:cursor-not-allowed disabled:opacity-50 lg:h-13 lg:text-[16px]"
        >
          Lanjut pesan{stores > 1 ? ` (${stores} pesanan)` : ""}
        </button>
      </aside>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Repeat2 } from "lucide-react";
import type { OrderView } from "@/lib/orders";
import { dateOnly, gapText, kg, rupiah } from "@/lib/format";
import { MaterialImage, Tag } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { OrderStatusTag } from "./order-bits";

const STEP = 12;

/** Riwayat dalam baris ringkas. Baris membuka jejak resinya; pesanan yang batal hanya menampilkan alasannya. */
export function OrderHistory({ orders, side }: { orders: OrderView[]; side: "beli" | "jual" }) {
  const [n, setN] = useState(STEP);
  return (
    <>
      <ul className="border-t border-line">
        {orders.slice(0, n).map((o) => {
          const who = side === "beli" ? o.seller : o.buyer;
          const done = o.status === "SELESAI";
          const worst = done ? [...o.items].sort((a, b) => Math.abs(b.gapBp ?? 0) - Math.abs(a.gapBp ?? 0))[0] : null;
          const total = o.items.reduce((a, i) => a + (i.receivedG ?? i.weightG), 0);
          const body = (
            <>
              <span className="h-13"><MaterialImage code={o.items[0].materialCode} sizes="84px" /></span>
              <span className="min-w-0"><span className="block truncate font-semibold">{who.name}</span><span className="block truncate text-[14.5px] text-slate"><span className="num">{dateOnly(o.closedAt ?? o.createdAt)}</span>, {o.items.map((i) => i.short).join(", ")}</span></span>
              <span className="hidden truncate text-[14.5px] text-slate lg:block">{done ? <span className="num">{o.resi?.code}</span> : o.closeReason}</span>
              <span className="hidden justify-end md:flex">{worst ? <Tag tone={worst.flagged ? "merah" : "hijau"} title={`Selisih ${worst.short}`}>{gapText(worst.gapBp ?? 0)}</Tag> : <OrderStatusTag status={o.status} />}</span>
              <span className="num text-right"><b className={done ? "block text-[17px]" : "block text-[17px] font-semibold text-slate line-through decoration-1"}>{kg(total, 0)} kg</b><span className="text-[14.5px] text-slate">{done ? rupiah(o.finalRp ?? o.goodsRp) : <span className="md:hidden">Batal</span>}</span></span>
            </>
          );
          const grid = "grid grow grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-x-4 rounded-[24px] px-3 py-3.5 md:grid-cols-[84px_minmax(0,1.4fr)_96px_120px] lg:grid-cols-[84px_minmax(0,1.4fr)_minmax(0,1fr)_96px_120px]";
          return (
            <li key={o.id} className="border-b border-line">
              <div className="-mx-3 flex items-center gap-1">
              {done && o.resi ? <Link href={`/lacak/${o.resi.code}`} aria-label={`Lacak resi ${o.resi.code}, ${who.name}`} className={`${grid} transition-colors hover:bg-mist`}>{body}</Link> : <div className={grid}>{body}</div>}
              {side === "beli" ? <Link href={`/pemasok/${o.seller.code}`} aria-label={`Pesan lagi ke ${o.seller.name}`} title="Pesan lagi" className="grid size-11 shrink-0 place-items-center rounded-full text-slate transition-colors hover:bg-mist hover:text-leaf"><Repeat2 className="size-5" aria-hidden /></Link> : null}
              </div>
            </li>
          );
        })}
      </ul>
      {orders.length > n ? <Button variant="halus" className="mt-5" onClick={() => setN(n + STEP)}>Tampilkan lagi ({orders.length - n})</Button> : null}
    </>
  );
}

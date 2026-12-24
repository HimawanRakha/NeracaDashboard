"use client";

import { useState } from "react";
import type { Offer } from "@/lib/market";
import { dateOnly, kg, rupiah, tonOrKg } from "@/lib/format";
import { itemColor, material } from "@/lib/materials";
import { MaterialImage, MoistureTag, Shares, TierTag } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { PhotoThumbs } from "@/components/quality/photo-thumbs";
import { AddToCart, type Viewer } from "./add-to-cart";

/** Stok satu pemasok, lengkap dengan profil kualitas dari sampel terakhir. */
export function SellerStock({ offers, viewer, photos = {} }: { offers: Offer[]; viewer: Viewer; photos?: Record<string, string> }) {
  const [pick, setPick] = useState<Offer | null>(null);
  return (
    <>
      <ul className="grid gap-x-12 sm:grid-cols-2">
        {offers.map((o) => (
          <li key={o.id} className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-5 border-b border-line py-7">
            <span className="h-24"><MaterialImage code={o.materialCode} sizes="120px" /></span>
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-[18px] font-semibold tracking-[-0.02em]">{material(o.materialCode).name}</p><p className="num text-[15px] text-slate">{o.freeG >= 1000 ? `${tonOrKg(o.freeG)} tersedia` : "Habis"}</p></div>
                <p className="num text-right"><b className="text-[19px] tracking-[-0.03em]">{rupiah(o.priceRp)}</b><span className="block text-[13.5px] text-slate">per kg</span></p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5"><TierTag tier={o.tier} cleanPct={o.cleanPct} /><MoistureTag pct={o.moisturePct} />{o.qualityAt && !photos[o.materialCode] ? <span className="text-[13.5px] text-slate">sampel {dateOnly(o.qualityAt)}</span> : null}</div>
              {photos[o.materialCode] ? <PhotoThumbs ids={[photos[o.materialCode]]} title={`Sampel ${material(o.materialCode).short}`} label={o.qualityAt ? `Foto sampel ${dateOnly(o.qualityAt)}` : "Foto sampel"} /> : null}
              {o.colors.length ? <Shares items={o.colors} colors={o.colors.map((c) => itemColor(c.name))} /> : o.brands.length ? <Shares items={o.brands} /> : null}
              <div className="flex items-center gap-3"><Button size="s" disabled={o.freeG < Math.max(1000, o.minOrderG) || o.sellerId === viewer.unitId} onClick={() => setPick(o)}>Pesan</Button><span className="num text-[14px] text-slate">min. {kg(o.minOrderG, 0)} kg</span></div>
            </div>
          </li>
        ))}
      </ul>
      <AddToCart offer={pick} viewer={viewer} onClose={() => setPick(null)} />
    </>
  );
}

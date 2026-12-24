import { Clock, MapPin, Phone } from "lucide-react";
import type { OrderView } from "@/lib/orders";
import { cn } from "@/lib/cn";
import { kg, kmText, rupiah } from "@/lib/format";
import { haversineKm } from "@/lib/geo";
import { ORDER_LABEL, UNIT_TYPE_LABEL } from "@/lib/labels";
import { MaterialImage, Tag, VerifiedMark } from "@/components/ui/bits";

type Party = OrderView["buyer"];
const TONE: Record<string, "kuning" | "limau" | "biru" | "hijau" | "abu"> = { MENUNGGU: "kuning", DISETUJUI: "limau", DIKIRIM: "biru", SELESAI: "hijau", DITOLAK: "abu", DIBATALKAN: "abu" };
export function OrderStatusTag({ status, className }: { status: string; className?: string }) {
  return <Tag tone={TONE[status] ?? "abu"} className={className}>{ORDER_LABEL[status]}</Tag>;
}

/** Lawan transaksi: nama, jenis lembaga, dan jarak garis lurus dikali faktor jalan. */
export function PartyLine({ who, from, className }: { who: Party; from?: Party; className?: string }) {
  const km = from ? haversineKm(from, who) * 1.3 : null;
  return (
    <div className={cn("min-w-0", className)}>
      <p className="flex items-center gap-1.5 text-[18px] font-semibold tracking-[-0.02em]"><span className="truncate">{who.name}</span><VerifiedMark verified={who.verified} /></p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[14.5px] text-slate">
        <span>{UNIT_TYPE_LABEL[who.type]}</span>
        <span className="flex items-center gap-1"><MapPin className="size-3.5" aria-hidden /><span className="num">{who.district}{km != null ? `, ${kmText(km)}` : ""}</span></span>
        {who.phone ? <span className="flex items-center gap-1"><Phone className="size-3.5" aria-hidden />{who.isSample ? <span className="num">{who.phone}</span> : <a className="num font-semibold text-leaf underline-offset-4 hover:underline" href={`tel:${who.phone.replace(/[^0-9+]/g, "")}`}>{who.phone}</a>}</span> : null}
      </p>
    </div>
  );
}

/** Isi pesanan: gambar, berat, dan harga per kilogram. */
export function OrderItems({ items, className }: { items: OrderView["items"]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-8 gap-y-4", className)}>
      {items.map((i) => (
        <li key={i.materialCode} className="flex items-center gap-3.5">
          <span className="h-16 w-20 shrink-0"><MaterialImage code={i.materialCode} sizes="90px" /></span>
          <span className="num"><b className="block text-[22px] leading-tight tracking-[-0.04em]">{kg(i.weightG, i.weightG % 1000 ? 1 : 0)} kg</b><span className="text-[14.5px] text-slate">{i.short}, {rupiah(i.priceRp)}/kg</span></span>
        </li>
      ))}
    </ul>
  );
}

export function PreorderNote({ o }: { o: OrderView }) {
  const lack = o.items.reduce((a, i) => a + (i.weightG - i.reservedG), 0);
  if (!lack || (o.status !== "MENUNGGU" && o.status !== "DISETUJUI")) return null;
  return <p className="num flex items-center gap-2 text-[14.5px] text-amber"><Clock className="size-4 shrink-0" aria-hidden />Kurang {kg(lack, 0)} kg, terisi sendiri saat setoran masuk{o.preorderFor ? `, perkiraan ${new Date(o.preorderFor).toLocaleDateString("id-ID", { day: "numeric", month: "long", timeZone: "Asia/Jakarta" })}` : ""}</p>;
}

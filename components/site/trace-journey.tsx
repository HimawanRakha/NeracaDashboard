import Link from "next/link";
import { Building2, Factory, Recycle, Truck, Warehouse } from "lucide-react";
import type { Party, Trace } from "@/lib/trace";
import { cn } from "@/lib/cn";
import { dateOnly, gapText, kg, tonOrKg } from "@/lib/format";
import { UNIT_TYPE_LABEL } from "@/lib/labels";
import { SourceTag, Tag } from "@/components/ui/bits";

export const UNIT_ICON: Record<string, typeof Truck> = { BANK_SAMPAH: Recycle, TPS3R: Building2, PENGEPUL: Warehouse, RECYCLER: Factory };

/** Perjalanan singkat satu resi: asal → pengirim → penerima, dengan berat di tiap titik. */
export function TraceJourney({ trace: t }: { trace: Trace }) {
  const it = t.items[0];
  const chained = t.origins.length > 0 && t.from.type === "PENGEPUL";
  const line = <span aria-hidden className="absolute top-12 bottom-0 left-[23px] w-0.5 bg-line-strong lg:top-[23px] lg:right-0 lg:bottom-auto lg:left-12 lg:h-0.5 lg:w-auto" />;
  const node = (u: Party, sub: string, key: string, more?: React.ReactNode) => {
    const Icon = UNIT_ICON[u.type] ?? Truck;
    return (
      <li key={key} className="relative flex min-w-0 gap-4 lg:flex-1 lg:flex-col">
        {key === "to" ? null : line}
        <span className="z-10 grid size-12 shrink-0 place-items-center rounded-full bg-ink text-white"><Icon className="size-5" aria-hidden /></span>
        <div className="min-w-0 pb-8 lg:pr-6 lg:pb-0">
          <p className="text-[14px] text-slate">{sub}</p>
          <p className="font-semibold">{u.name}</p>
          <p className="text-[14px] text-slate">{UNIT_TYPE_LABEL[u.type]}, {u.district}</p>
          {more}
        </div>
      </li>
    );
  };
  return (
    <div className="rounded-[32px] bg-white p-6 shadow-soft sm:p-9">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-8">
        <p className="num text-[22px] font-bold tracking-[-0.02em]">{t.code}</p>
        <div className="flex flex-wrap gap-2"><Tag>{t.items.map((x) => x.name).join(", ")}</Tag><Tag tone="hijau">{Math.round(t.scaleShare * 100)}% dari timbangan terhubung</Tag></div>
      </div>
      <ol className="relative flex flex-col lg:flex-row">
        {chained ? (
          <li className="relative flex min-w-0 gap-4 lg:flex-1 lg:flex-col">
            {line}
            <span className="z-10 grid size-12 shrink-0 place-items-center rounded-full bg-leaf text-white"><Recycle className="size-5" aria-hidden /></span>
            <div className="min-w-0 pb-8 lg:pr-6 lg:pb-0">
              <p className="text-[14px] text-slate">Asal setoran</p>
              <p className="font-semibold">{t.origins.length > 1 ? `${new Set(t.origins.map((o) => o.unit.code)).size} lembaga` : t.origins[0].unit.name}</p>
              <p className="text-[14px] text-slate">{[...new Set(t.origins.map((o) => o.unit.district))].slice(0, 3).join(", ")}</p>
              {t.totalG != null ? <p className="num pt-2 text-[20px] font-bold">{tonOrKg(t.totalG)}</p> : null}
            </div>
          </li>
        ) : null}
        {node(t.from, `Dikirim ${dateOnly(t.sentAt)}`, "from", it?.sentG != null ? <p className="flex items-center gap-2 pt-2"><span className="num text-[20px] font-bold">{kg(it.sentG, 1)} kg</span><SourceTag source={it.sentSource} compact /></p> : null)}
        {node(t.to, t.receivedAt ? `Diterima ${dateOnly(t.receivedAt)}` : "Belum diterima", "to", it?.receivedG != null ? <p className="flex flex-wrap items-center gap-2 pt-2"><span className="num text-[20px] font-bold">{kg(it.receivedG, 1)} kg</span><SourceTag source={it.receivedSource} compact /><Tag tone={it.flagged ? "merah" : "hijau"}>Selisih {gapText(it.gapBp ?? 0)}</Tag></p> : null)}
      </ol>
      <Link href={`/lacak/${t.code}`} className={cn("mt-8 inline-flex min-h-11 items-center font-semibold text-leaf underline-offset-4 hover:underline")}>Buka resi lengkap</Link>
    </div>
  );
}

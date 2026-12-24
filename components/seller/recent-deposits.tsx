import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { RecentDeposit } from "@/lib/deposits";
import { cn } from "@/lib/cn";
import { dateOnly, kg, rupiah, timeOnly } from "@/lib/format";
import { DEPOSIT_SOURCE_LABEL } from "@/lib/labels";
import { dayKey } from "@/lib/period";
import { material } from "@/lib/materials";
import { MaterialImage, SourceTag, Tag } from "@/components/ui/bits";

export function RecentDeposits({ items }: { items: RecentDeposit[] }) {
  const today = dayKey(new Date());
  return (
    <ul className="border-t border-line">
      {items.map((d) => (
        <li key={d.id} className="border-b border-line">
          <Link href={`/struk/${d.code}`} className="-mx-3 flex min-h-17 items-center gap-4 rounded-2xl px-3 py-2.5 transition-colors hover:bg-mist">
            <span className={cn("flex w-20 shrink-0 -space-x-5 sm:w-28", d.voided && "opacity-50 grayscale")} aria-hidden>{[...new Set(d.lines.map((l) => l.materialCode))].slice(0, 3).map((c) => <span key={c} className="h-10 w-13"><MaterialImage code={c} sizes="56px" /></span>)}</span>
            <span className="min-w-0 flex-1"><span className={cn("block truncate font-semibold", d.voided && "line-through")}>{d.customer?.name ?? (d.importCode ? `Impor ${d.importCode}` : null) ?? d.sourceLabel ?? (d.source === "NASABAH" ? "Tanpa nama" : DEPOSIT_SOURCE_LABEL[d.source])}</span><span className="block truncate text-[14px] text-slate">{dayKey(d.at) === today ? timeOnly(d.at).slice(0, 5) : dateOnly(d.at)}, {[...new Set(d.lines.map((l) => material(l.materialCode).short))].join(", ")}</span></span>
            {d.voided ? <Tag tone="merah">Batal</Tag> : <span className="num shrink-0 text-right"><b className="flex items-center justify-end gap-1.5">{kg(d.totalG)} kg<SourceTag source={d.lines.every((l) => l.weightSource === "TIMBANGAN") ? "TIMBANGAN" : "DIKETIK"} compact /></b>{d.totalRp ? <span className="block pr-7.5 text-[14px] text-slate">{rupiah(d.totalRp)}</span> : null}</span>}
            <ChevronRight className="size-4.5 shrink-0 text-slate max-sm:hidden" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

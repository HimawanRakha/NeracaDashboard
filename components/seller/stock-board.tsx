import Link from "next/link";
import { ChevronRight, Eye, EyeOff } from "lucide-react";
import { MaterialImage, MoistureTag, Tag, TierTag } from "@/components/ui/bits";
import { rupiah, tonOrKg } from "@/lib/format";
import { material } from "@/lib/materials";
import type { StockItem } from "@/lib/opname";

/** Satu baris per jenis: gambar, berat, mutu, dan status di pasar. */
export function StockBoardList({ items, base }: { items: StockItem[]; base: string }) {
  return (
    <ul className="grid gap-x-10 border-t border-line xl:grid-cols-2">
      {items.map((s) => {
        const m = material(s.code);
        const shown = s.listed && s.sellPriceRp;
        return (
          <li key={s.code} className="border-b border-line">
            <Link href={`${base}/stok/${m.slug}`} className="group -mx-3 grid grid-cols-[92px_minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 rounded-[28px] px-3 py-5 transition-colors hover:bg-mist sm:grid-cols-[132px_minmax(0,1fr)_auto] md:max-lg:grid-cols-[110px_minmax(0,1fr)_auto]">
              <span className="h-20 sm:h-24"><MaterialImage code={s.code} sizes="150px" className="transition-transform duration-300 group-hover:-translate-y-0.5" /></span>
              <span className="min-w-0">
                <span className="block text-[17px] font-semibold tracking-[-0.02em]">{m.name}</span>
                <span className="num block text-[clamp(1.6rem,3vw,2.1rem)] leading-tight font-bold tracking-[-0.045em]">{tonOrKg(s.stockG)}</span>
                {s.reservedG ? <span className="num block text-[14.5px] text-slate">{tonOrKg(s.reservedG)} sudah dipesan</span> : null}
                <span className="flex flex-wrap gap-1.5 pt-2.5"><TierTag tier={s.tier} cleanPct={s.cleanPct} /><MoistureTag pct={s.moisturePct} /><Tag tone={shown ? "hijau" : "abu"} icon={shown ? Eye : EyeOff}>{shown ? <span className="num">{rupiah(s.sellPriceRp!)}/kg</span> : "Tidak dijual"}</Tag></span>
              </span>
              <span className="grid size-11 place-items-center rounded-full bg-mist transition-colors group-hover:bg-white"><ChevronRight className="size-5" aria-hidden /></span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

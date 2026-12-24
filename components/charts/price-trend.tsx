import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { MaterialImage } from "@/components/ui/bits";
import { rupiah, tonOrKg } from "@/lib/format";
import { MATERIALS } from "@/lib/materials";
import { Sparkline } from "./sparkline";

/** Berat yang dipesan dan harga rata-rata per jenis, beserta arah geraknya selama periode ini. */
export function PriceTrend({ months, demand }: { months: string[]; demand: { month: string; code: string; grams: number; priceRp: number }[] }) {
  const rows = MATERIALS.map((m) => {
    const list = months.map((k) => demand.find((d) => d.month === k && d.code === m.code)).filter((d): d is NonNullable<typeof d> => Boolean(d && d.priceRp > 0));
    const first = list[0]?.priceRp ?? 0, last = list[list.length - 1]?.priceRp ?? 0;
    return { m, prices: list.map((r) => r.priceRp), last, change: first ? (last - first) / first : 0, soldG: list.reduce((a, r) => a + r.grams, 0) };
  }).filter((r) => r.last);
  return (
    <ul className="border-t border-line">
      {rows.map(({ m, prices, last, change, soldG }) => {
        const Icon = Math.abs(change) < 0.005 ? Minus : change > 0 ? TrendingUp : TrendingDown;
        return (
          <li key={m.code} className="grid grid-cols-[72px_1fr_auto] items-center gap-x-5 border-b border-line py-4 sm:grid-cols-[88px_1.4fr_140px_1fr_120px]">
            <span className="h-16"><MaterialImage code={m.code} sizes="96px" /></span>
            <span><b className="block text-[17px] font-semibold">{m.name}</b><span className="num text-[14.5px] text-slate">{tonOrKg(soldG)} dipesan</span></span>
            <span className="max-sm:hidden">{prices.length > 1 ? <Sparkline values={prices} label={`Harga ${m.short} dari ${rupiah(prices[0])} ke ${rupiah(last)}`} /> : null}</span>
            <span className="num flex items-center gap-1.5 text-[15px] text-slate max-sm:col-start-2 max-sm:row-start-2">{prices.length > 1 ? <><Icon className="size-4" aria-hidden />{Math.abs(change) < 0.005 ? "tetap" : `${change > 0 ? "naik" : "turun"} ${Math.abs(change * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`}</> : null}</span>
            <b className="num text-right text-[20px] tracking-[-0.03em] max-sm:col-start-3 max-sm:row-start-1">{rupiah(last)}</b>
          </li>
        );
      })}
    </ul>
  );
}

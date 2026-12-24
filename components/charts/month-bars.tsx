"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { tonOrKg } from "@/lib/format";

/** Kolom tipis satu seri: nilai bulan terakhir ditulis, sisanya muncul saat disentuh atau difokus. */
export function MonthBars({ data, height = 170, className }: { data: { label: string; full: string; value: number }[]; height?: number; className?: string }) {
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const show = on ?? data.length - 1;
  return (
    <div className={className}>
      <div className="flex items-end border-b border-line-strong" style={{ height }} onPointerLeave={() => setOn(null)}>
        {data.map((d, i) => (
          <button key={d.full} type="button" aria-label={`${d.full}: ${tonOrKg(d.value)}`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} className="relative flex h-full flex-1 cursor-default flex-col items-center justify-end rounded-t-lg">
            <span className={cn("num absolute -translate-y-1 text-[13.5px] font-semibold whitespace-nowrap transition-opacity", show === i ? "opacity-100" : "opacity-0")} style={{ bottom: `${(d.value / max) * 82}%` }}>{tonOrKg(d.value)}</span>
            <span className={cn("w-6 max-w-[60%] rounded-t-[4px] transition-colors", show === i ? "bg-leaf" : "bg-[#9fcfb6]")} style={{ height: `${(d.value / max) * 82}%` }} />
          </button>
        ))}
      </div>
      <div className="flex pt-2" aria-hidden>{data.map((d) => <span key={d.full} className="flex-1 text-center text-[13.5px] text-slate">{d.label}</span>)}</div>
    </div>
  );
}

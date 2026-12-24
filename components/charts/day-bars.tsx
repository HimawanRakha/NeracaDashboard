"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { kg } from "@/lib/format";

/** Tujuh kolom harian. Nilai hari yang disorot ditulis di atas kolomnya. */
export function DayBars({ data, height = 150, className }: { data: { label: string; full: string; value: number }[]; height?: number; className?: string }) {
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const show = on ?? data.length - 1;
  return (
    <div className={className}>
      <div className="flex items-end border-b border-line-strong" style={{ height }} onPointerLeave={() => setOn(null)}>
        {data.map((d, i) => (
          <button key={d.full} type="button" aria-label={`${d.full}: ${kg(d.value, 1)} kg`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} className="relative flex h-full flex-1 cursor-default flex-col items-center justify-end rounded-t-lg">
            <span className={cn("num absolute -translate-y-1 text-[13.5px] font-semibold whitespace-nowrap transition-opacity", show === i ? "opacity-100" : "opacity-0")} style={{ bottom: `${(d.value / max) * 80}%` }}>{kg(d.value, d.value >= 100_000 ? 0 : 1)} kg</span>
            <span className={cn("w-6 max-w-[62%] rounded-t-[4px] transition-colors", show === i ? "bg-leaf" : "bg-[#9fcfb6]")} style={{ height: `${Math.max(d.value > 0 ? 3 : 0, (d.value / max) * 80)}%` }} />
          </button>
        ))}
      </div>
      <div className="flex pt-2" aria-hidden>{data.map((d, i) => <span key={d.full} className={cn("flex-1 text-center text-[13.5px]", show === i ? "font-semibold text-ink" : "text-slate")}>{d.label}</span>)}</div>
    </div>
  );
}

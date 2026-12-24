"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { dateOnly, gapText, kg } from "@/lib/format";
import { MATERIALS } from "@/lib/materials";

export type GapPoint = { resi: string; at: Date; code: string; gapBp: number; sentG: number; receivedG: number; flagged: boolean; seller: string; buyer: string };

/** Geser naik turun yang tetap untuk resi yang sama, supaya titik tidak saling menutupi. */
const jitter = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 997; return (h / 997 - 0.5) * 2; };

/** Sebaran selisih berat per jenis. Pita terang adalah batas wajarnya; titik merah melewati batas. */
export function GapStrip({ points, tolerance }: { points: GapPoint[]; tolerance: Record<string, number> }) {
  const [on, setOn] = useState<GapPoint | null>(null);
  const rows = MATERIALS.map((m) => ({ m, list: points.filter((p) => p.code === m.code) })).filter((r) => r.list.length);
  const top = Math.max(500, ...points.map((p) => Math.abs(p.gapBp)));
  const max = Math.min(1500, Math.ceil(top / 100) * 100);
  const at = (bp: number) => 50 + (Math.max(-max, Math.min(max, bp)) / max) * 48;
  const step = max > 1000 ? 500 : max > 500 ? 250 : 200;
  const ticks = Array.from({ length: Math.floor(max / step) * 2 + 1 }, (_, i) => (i - Math.floor(max / step)) * step);
  return (
    <figure>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 pb-5 text-[14px] text-slate">
        <li className="flex items-center gap-2"><span className="h-3.5 w-6 rounded-[4px] bg-mint" aria-hidden />Batas wajar</li>
        <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-brand" aria-hidden />Dalam batas</li>
        <li className="flex items-center gap-2"><span className="size-2.5 rotate-45 rounded-[2px] bg-red" aria-hidden />Ditandai</li>
      </ul>
      <div onPointerLeave={() => setOn(null)}>
        {rows.map(({ m, list }) => {
          const tol = tolerance[m.code] ?? m.toleranceBp, bad = list.filter((p) => p.flagged).length;
          return (
            <div key={m.code} className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3 border-b border-line md:grid-cols-[150px_minmax(0,1fr)_110px]">
              <span className="text-[14.5px] leading-tight font-semibold">{m.short}<span className="num block text-[13.5px] font-normal text-slate">batas {gapText(tol).replace("+", "")}</span></span>
              <div className="relative h-16">
                <span aria-hidden className="absolute inset-y-1.5 rounded-lg bg-mint" style={{ left: `${at(-tol)}%`, width: `${at(tol) - at(-tol)}%` }} />
                <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
                {list.map((p) => (
                  <a key={p.resi + p.code} href={`/lacak/${p.resi}`} tabIndex={p.flagged ? 0 : -1} aria-label={`${p.resi}: selisih ${gapText(p.gapBp)}`} onPointerEnter={() => setOn(p)} onFocus={() => setOn(p)}
                    className={cn("absolute size-2.5 -translate-x-1/2 -translate-y-1/2 transition-transform hover:z-10 hover:scale-150", p.flagged ? "rotate-45 rounded-[2px] bg-red" : "rounded-full bg-brand/45", on === p && "z-10 scale-150 ring-2 ring-white")} style={{ left: `${at(p.gapBp)}%`, top: `${50 + jitter(p.resi) * 34}%` }} />
                ))}
              </div>
              <span className="num hidden text-right text-[14.5px] text-slate md:block">{bad ? <><b className="text-red">{bad}</b> dari {list.length}</> : `${list.length} resi`}</span>
            </div>
          );
        })}
        <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 md:grid-cols-[150px_minmax(0,1fr)_110px]"><span /><div className="num relative h-7 text-[13px] text-slate">{ticks.map((t, i) => <span key={t} className={cn("absolute top-2 -translate-x-1/2", i % 2 && "max-md:hidden")} style={{ left: `${at(t)}%` }}>{gapText(t)}</span>)}</div></div>
      </div>
      <p className="num min-h-7 pt-2 text-[15px] text-slate" aria-live="polite">{on ? <><b className={on.flagged ? "text-red" : "text-ink"}>{gapText(on.gapBp)}</b> {on.resi}, {dateOnly(on.at)}: {on.seller} mengirim {kg(on.sentG, 1)} kg, {on.buyer} menerima {kg(on.receivedG, 1)} kg</> : null}</p>
    </figure>
  );
}

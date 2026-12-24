"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { monthName, share, tonOrKg } from "@/lib/format";
import { MATERIALS } from "@/lib/materials";

export type StackRow = { month: string; code: string; grams: number };

/** Batang bertumpuk mendatar per bulan. Warna mengikuti jenis dan tidak berubah saat disaring. */
export function StackedMonths({ rows, months, className }: { rows: StackRow[]; months: string[]; className?: string }) {
  const [tip, setTip] = useState<{ m: string; code: string } | null>(null);
  const [table, setTable] = useState(false);
  const used = MATERIALS.filter((m) => rows.some((r) => r.code === m.code && r.grams > 0));
  const cell = (m: string, c: string) => rows.filter((r) => r.month === m && r.code === c).reduce((a, r) => a + r.grams, 0);
  const data = months.map((m) => { const parts = used.map((x) => ({ ...x, g: cell(m, x.code) })); return { m, parts, total: parts.reduce((a, p) => a + p.g, 0) }; });
  const max = Math.max(1, ...data.map((d) => d.total));
  const now = tip ? data.find((d) => d.m === tip.m)?.parts.find((p) => p.code === tip.code) : null;
  const nowTotal = tip ? data.find((d) => d.m === tip.m)!.total : 0;
  return (
    <figure className={className}>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px]">{used.map((m) => <li key={m.code} className={cn("flex items-center gap-1.5 transition-opacity", tip && tip.code !== m.code && "opacity-40")}><span className="size-3 rounded-[3px]" style={{ background: m.color }} aria-hidden />{m.short}</li>)}</ul>
        <button type="button" onClick={() => setTable((t) => !t)} aria-pressed={table} className="h-9 rounded-full bg-mist px-3.5 text-[13.5px] font-semibold hover:bg-ghost">{table ? "Grafik" : "Tabel"}</button>
      </div>
      {table ? (
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[560px] text-[14.5px]"><thead><tr className="border-b border-line-strong text-left text-slate"><th className="py-2 font-medium">Bulan</th>{used.map((m) => <th key={m.code} className="py-2 text-right font-medium">{m.short}</th>)}<th className="py-2 text-right font-medium">Total</th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.m} className="border-b border-line"><th scope="row" className="py-2 text-left font-medium">{monthName(d.m)}</th>{d.parts.map((p) => <td key={p.code} className="py-2 text-right">{tonOrKg(p.g)}</td>)}<td className="py-2 text-right font-bold">{tonOrKg(d.total)}</td></tr>)}</tbody></table>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3.5" onPointerLeave={() => setTip(null)}>
            {data.map((d) => (
              <li key={d.m} className="grid grid-cols-[42px_minmax(0,1fr)_76px] items-center gap-3">
                <span className="text-[14px] text-slate">{monthName(d.m, "short")}</span>
                <span className="flex h-6 gap-0.5">
                  {d.parts.filter((p) => p.g > 0).map((p) => <button key={p.code} type="button" aria-label={`${monthName(d.m)}, ${p.short}: ${tonOrKg(p.g)}`} onPointerEnter={() => setTip({ m: d.m, code: p.code })} onFocus={() => setTip({ m: d.m, code: p.code })} onBlur={() => setTip(null)} className={cn("h-full cursor-default transition-opacity last:rounded-r-[4px]", tip && (tip.m !== d.m || tip.code !== p.code) && "opacity-45")} style={{ width: `${(p.g / max) * 100}%`, background: p.color }} />)}
                </span>
                <span className="num text-right text-[14.5px] font-semibold">{tonOrKg(d.total)}</span>
              </li>
            ))}
          </ul>
          <p className="num min-h-6 pt-3 text-[14.5px] text-slate" aria-live="polite">{now ? <><b className="text-ink">{tonOrKg(now.g)}</b> {now.short}, {share(now.g / nowTotal)} dari {monthName(tip!.m)}</> : null}</p>
        </>
      )}
    </figure>
  );
}

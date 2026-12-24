"use client";

import { useState } from "react";
import { Recycle } from "lucide-react";
import { CityBase } from "@/components/map/route-map";
import { UNIT_ICON } from "@/components/site/trace-journey";
import { project } from "@/lib/city";
import { cn } from "@/lib/cn";
import { share, tonOrKg } from "@/lib/format";
import type { Point } from "@/lib/geo";
import { UNIT_TYPE_LABEL } from "@/lib/labels";
import type { OriginReport } from "@/lib/origins";

/** Dari mana bahan bakunya datang: tebal garis dan luas lingkaran sebanding dengan beratnya. */
export function OriginMap({ origins, to, totalG }: { origins: OriginReport["origins"]; to: Point & { label: string }; totalG: number }) {
  const [on, setOn] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const max = Math.max(1, ...origins.map((o) => o.grams));
  const [tx, ty] = project(to);
  const lit = origins.find((o) => o.key === on);
  const list = all ? origins : origins.slice(0, 8);
  return (
    <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[1.35fr_1fr]">
      <div>
        <CityBase label={`Peta asal material menuju ${to.label}`}>
          {[...origins].reverse().map((o) => {
            const [x, y] = project(o.unit), dx = tx - x, dy = ty - y;
            const d = `M${x.toFixed(1)} ${y.toFixed(1)}Q${((x + tx) / 2 - dy * 0.16).toFixed(1)} ${((y + ty) / 2 + dx * 0.16).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`;
            return <path key={o.key} d={d} fill="none" stroke={on === o.key ? "#08804c" : "#04b46c"} strokeOpacity={on ? (on === o.key ? 1 : 0.12) : 0.34} strokeWidth={2 + (o.grams / max) * 11} strokeLinecap="round" className="transition-all duration-200" />;
          })}
          {[...origins].reverse().map((o) => {
            const [x, y] = project(o.unit);
            return <circle key={o.key} cx={x} cy={y} r={7 + Math.sqrt(o.grams / max) * 15} fill="#08804c" fillOpacity={on && on !== o.key ? 0.3 : 1} stroke="#fff" strokeWidth="3" tabIndex={0} role="img" aria-label={`${o.unit.name}: ${tonOrKg(o.grams)}`} onPointerEnter={() => setOn(o.key)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(o.key)} onBlur={() => setOn(null)} className="outline-none transition-all duration-200" />;
          })}
          <g transform={`translate(${tx} ${ty})`}><circle r="27" fill="#fff" /><circle r="22" fill="#0d2b29" /><path d="M-10 9V-2l5 3.6V-2l5 3.6V-2l5 3.6V-10h5V9Z" fill="#b5dc2f" /><title>{to.label}</title></g>
        </CityBase>
        <p className="num min-h-7 pt-2 text-[15px] text-slate" aria-live="polite">{lit ? <><b className="text-ink">{lit.unit.name}</b>, {tonOrKg(lit.grams)}, {share(lit.scaleShare)} dari timbangan terhubung</> : null}</p>
      </div>
      <div>
        <ul className="border-t border-line">
          {list.map((o) => {
            const Icon = UNIT_ICON[o.unit.type] ?? Recycle;
            return (
              <li key={o.key} onPointerEnter={() => setOn(o.key)} onPointerLeave={() => setOn(null)} className={cn("flex items-center gap-3.5 border-b border-line px-2 py-2.5 transition-colors", on === o.key && "bg-mist")}>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mint text-leaf"><Icon className="size-4.5" aria-hidden /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{o.unit.name}</span><span className="block truncate text-[14px] text-slate">{o.outside ? `Beli luar: ${o.label}` : `${UNIT_TYPE_LABEL[o.unit.type]}, ${o.unit.district}`}</span></span>
                <span className="num shrink-0 text-right"><b className="block">{tonOrKg(o.grams)}</b><span className="text-[13.5px] text-slate">{share(o.grams / (totalG || 1))}</span></span>
              </li>
            );
          })}
        </ul>
        {origins.length > 8 ? <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 h-11 rounded-full bg-mist px-5 text-[15px] font-semibold hover:bg-ghost">{all ? "Ringkas" : `Lihat semua (${origins.length})`}</button> : null}
      </div>
    </div>
  );
}

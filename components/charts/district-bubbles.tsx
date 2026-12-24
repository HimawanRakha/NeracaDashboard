"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { project } from "@/lib/city";
import { district } from "@/lib/geo";
import { share, tonOrKg } from "@/lib/format";
import { CityBase } from "@/components/map/route-map";

export type DistrictRow = { district: string; grams: number; scaleShare: number; units: number };

/** Lingkaran per kecamatan: luasnya sebanding dengan berat setoran. Daftarnya di samping adalah tampilan tabelnya. */
export function DistrictBubbles({ rows, className, onPick, active }: { rows: DistrictRow[]; className?: string; onPick?: (d: string | null) => void; active?: string | null }) {
  const [hover, setHover] = useState<string | null>(null);
  const on = hover ?? active ?? null;
  const max = Math.max(1, ...rows.map((r) => r.grams));
  const total = rows.reduce((a, r) => a + r.grams, 0) || 1;
  const list = [...rows].sort((a, b) => b.grams - a.grams);
  // Label ditaruh di dalam, di atas, atau di bawah lingkaran; yang tetap bertabrakan hanya muncul saat disorot.
  const boxes: [number, number, number, number][] = [];
  const spots = new Map<string, { x: number; y: number }>();
  for (const r of list) {
    const d = district(r.district);
    if (!d) continue;
    const [x, y] = project(d), rad = 10 + Math.sqrt(r.grams / max) * 46, half = r.district.length * 5.6 + 4;
    const at = [y, y - rad - 13, y + rad + 13].find((cy) => !boxes.some((b) => x - half < b[1] && x + half > b[0] && cy - 12 < b[3] && cy + 12 > b[2]));
    if (at == null || (at === y && half > rad * 1.5 && list.indexOf(r) > 9)) continue;
    boxes.push([x - half, x + half, at - 12, at + 12]);
    spots.set(r.district, { x, y: at });
  }
  return (
    <div className={cn("grid items-center gap-8 lg:grid-cols-[1.5fr_1fr]", className)}>
      <CityBase label="Peta setoran per kecamatan">
        {list.map((r) => {
          const d = district(r.district);
          if (!d) return null;
          const [x, y] = project(d);
          const rad = 10 + Math.sqrt(r.grams / max) * 46;
          const lit = on === r.district;
          return (
            <g key={r.district} tabIndex={0} role="button" aria-label={`${r.district}: ${tonOrKg(r.grams)}, ${r.units} pemasok`} onPointerEnter={() => setHover(r.district)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(r.district)} onBlur={() => setHover(null)} onClick={() => onPick?.(active === r.district ? null : r.district)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onPick?.(active === r.district ? null : r.district)} className={cn("outline-none", onPick && "cursor-pointer")}>
              <circle cx={x} cy={y} r={rad} fill="#04b46c" fillOpacity={lit ? 0.6 : 0.3} stroke={lit ? "#0d2b29" : "#fff"} strokeWidth={lit ? 3 : 2} className="transition-all duration-200" />
            </g>
          );
        })}
        {/* Label digambar terakhir supaya tidak tertimpa lingkaran sebelahnya. */}
        {list.map((r) => {
          const d = district(r.district), lit = on === r.district;
          if (!d || (!lit && !spots.has(r.district))) return null;
          const [x, y] = project(d);
          return <text key={r.district} aria-hidden x={x} y={(spots.get(r.district)?.y ?? y) + 6} textAnchor="middle" fontSize="20" fontWeight="700" fill="#0d2b29" stroke="#eaf1ec" strokeWidth={4} paintOrder="stroke" className="pointer-events-none">{r.district}</text>;
        })}
      </CityBase>
      <ul className="flex flex-col">
        {list.slice(0, 10).map((r) => (
          <li key={r.district} onPointerEnter={() => setHover(r.district)} onPointerLeave={() => setHover(null)} className={cn("grid grid-cols-[1fr_auto_44px] items-center gap-3 border-b border-line px-2 py-2.5 transition-colors", on === r.district && "bg-mist")}>
            <span className="truncate font-medium">{r.district}</span><b className="num">{tonOrKg(r.grams)}</b><span className="num text-right text-[14px] text-slate">{share(r.grams / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

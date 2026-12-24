import { CITY_PATH, CITY_VIEW, project, RIVER_PATH } from "@/lib/city";
import type { Point } from "@/lib/geo";
import { cn } from "@/lib/cn";

export type RoutePoint = Point & { id: string; label: string };

/** Alas peta kota tanpa ubin internet, jadi tetap tampil saat jaringan mati. */
export function CityBase({ children, className, label, view }: { children?: React.ReactNode; className?: string; label: string; view?: string }) {
  return (
    <svg viewBox={view ?? `0 0 ${CITY_VIEW.w} ${CITY_VIEW.h}`} role="img" aria-label={label} className={cn("h-auto w-full", className)}>
      <path d={CITY_PATH} fill="#eaf1ec" stroke="#d6e2da" strokeWidth="2" />
      <path d={RIVER_PATH} fill="none" stroke="#cfe3ea" strokeWidth="7" strokeLinecap="round" />
      {children}
    </svg>
  );
}

/** Rute jemput: gudang → pemasok berurutan → gudang. */
export function RouteMap({ origin, stops, others = [], className, animateKey }: { origin: RoutePoint; stops: RoutePoint[]; others?: RoutePoint[]; className?: string; animateKey?: string }) {
  const o = project(origin);
  const pts = stops.map((s) => project(s));
  const path = [o, ...pts, o].map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
  return (
    <CityBase label={`Peta skematik rute dari ${origin.label} ke ${stops.map((s) => s.label).join(", ")}`} className={className}>
      {others.map((p) => { const [x, y] = project(p); return <circle key={p.id} cx={x} cy={y} r="7" fill="#b9cbc1"><title>{p.label}</title></circle>; })}
      <g key={animateKey}>
        <path d={path} fill="none" stroke="#ffffff" strokeWidth="13" strokeLinejoin="round" strokeLinecap="round" />
        <path d={path} fill="none" stroke="#04b46c" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" pathLength={1} strokeDasharray="1" className="motion-safe:animate-jalan" />
        {pts.map(([x, y], i) => (
          <g key={stops[i].id} className="motion-safe:animate-muncul" style={{ animationDelay: `${0.25 + (i * 0.9) / Math.max(1, pts.length)}s` }}>
            <g className="penanda"><circle cx={x} cy={y} r="22" fill="#ffffff" />
            <circle cx={x} cy={y} r="18" fill="#08804c" />
            <text x={x} y={y + 7} textAnchor="middle" fontSize="20" fontWeight="700" fill="#ffffff">{i + 1}</text></g>
            <title>{stops[i].label}</title>
          </g>
        ))}
        <g transform={`translate(${o[0]} ${o[1]})`}>
          <g className="penanda"><circle r="27" fill="#ffffff" />
          <circle r="22" fill="#0d2b29" />
          <path d="M-10 9V-2l5 3.6V-2l5 3.6V-2l5 3.6V-10h5V9Z" fill="#b5dc2f" /></g>
          <title>{origin.label}</title>
        </g>
      </g>
    </CityBase>
  );
}

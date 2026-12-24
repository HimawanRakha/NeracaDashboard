import { cn } from "@/lib/cn";

/** Garis kecil tanpa sumbu; nilai awal dan akhirnya ditulis di sampingnya oleh pemanggil. */
export function Sparkline({ values, label, className, w = 120, h = 36 }: { values: number[]; label: string; className?: string; w?: number; h?: number }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const p = values.map((v, i) => [4 + (i / (values.length - 1)) * (w - 8), h - 6 - ((v - lo) / span) * (h - 12)] as const);
  const [x, y] = p[p.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className={cn("h-9 w-[120px]", className)}>
      <polyline points={p.map((a) => a.map((v) => v.toFixed(1)).join(",")).join(" ")} fill="none" stroke="#08804c" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x} cy={y} r="4.5" fill="#08804c" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

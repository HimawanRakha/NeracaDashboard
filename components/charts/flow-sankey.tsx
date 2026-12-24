"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { tonOrKg } from "@/lib/format";

export type FlowNode = { id: string; name: string; col: 0 | 1 | 2; sub: string };
export type FlowLink = { from: string; to: string; grams: number; shipments: number };
const COLS = ["Pemasok", "Pengepul", "Pabrik daur ulang"];
const BAR = 14, HEAD = 34;

type Placed = FlowNode & { x: number; y: number; h: number; inG: number; outG: number };
type Ribbon = FlowLink & { key: string; d: string; w: number };

/** Menyusun kotak dan pita dalam piksel nyata, supaya tulisannya tidak ikut mengecil di layar sempit. */
function layout(nodes: FlowNode[], links: FlowLink[], width: number) {
  const sum = (f: (l: FlowLink) => boolean) => links.filter(f).reduce((a, l) => a + l.grams, 0);
  const sized = nodes.map((n) => ({ ...n, inG: sum((l) => l.to === n.id), outG: sum((l) => l.from === n.id) })).filter((n) => n.inG + n.outG > 0);
  const cols = [0, 1, 2].map((c) => sized.filter((n) => n.col === c).sort((a, b) => Math.max(b.inG, b.outG) - Math.max(a.inG, a.outG)));
  const val = (n: { inG: number; outG: number }) => Math.max(n.inG, n.outG);
  const gap = 15, most = Math.max(...cols.map((c) => c.length), 1);
  const height = Math.max(380, most * 34 + 40);
  const scale = Math.min(...cols.filter((c) => c.length).map((c) => (height - gap * (c.length - 1)) / Math.max(1, c.reduce((a, n) => a + val(n), 0))));
  const left = Math.min(210, width * 0.24), right = Math.min(190, width * 0.22);
  const x = [left, left + (width - left - right - BAR) * 0.52, width - right - BAR];
  const placed = new Map<string, Placed>();
  for (const c of cols) {
    const hs = c.map((n) => Math.max(5, val(n) * scale));
    const free = height - hs.reduce((a, h) => a + h, 0);
    const g = c.length > 1 ? Math.min(46, free / (c.length - 1)) : 0;
    let y = HEAD + (height - hs.reduce((a, h) => a + h, 0) - g * (c.length - 1)) / 2;
    c.forEach((n, i) => { placed.set(n.id, { ...n, x: x[n.col], y, h: hs[i] }); y += hs[i] + g; });
  }
  const outAt = new Map<string, number>(), inAt = new Map<string, number>();
  const ok = links.filter((l) => placed.has(l.from) && placed.has(l.to) && placed.get(l.from)!.col < placed.get(l.to)!.col);
  const y0 = new Map<FlowLink, number>(), y1 = new Map<FlowLink, number>();
  const wOf = (l: FlowLink) => Math.max(1.5, l.grams * scale);
  for (const l of [...ok].sort((a, b) => placed.get(a.to)!.y - placed.get(b.to)!.y)) { const n = placed.get(l.from)!, o = outAt.get(l.from) ?? 0; y0.set(l, n.y + o + wOf(l) / 2); outAt.set(l.from, o + wOf(l)); }
  for (const l of [...ok].sort((a, b) => placed.get(a.from)!.y - placed.get(b.from)!.y)) { const n = placed.get(l.to)!, o = inAt.get(l.to) ?? 0; y1.set(l, n.y + o + wOf(l) / 2); inAt.set(l.to, o + wOf(l)); }
  const ribbons: Ribbon[] = ok.map((l) => {
    const a = placed.get(l.from)!, b = placed.get(l.to)!, xa = a.x + BAR + 2, xb = b.x - 2, m = (xa + xb) / 2;
    return { ...l, key: `${l.from}|${l.to}`, w: wOf(l), d: `M${xa.toFixed(1)} ${y0.get(l)!.toFixed(1)}C${m.toFixed(1)} ${y0.get(l)!.toFixed(1)} ${m.toFixed(1)} ${y1.get(l)!.toFixed(1)} ${xb.toFixed(1)} ${y1.get(l)!.toFixed(1)}` };
  });
  return { nodes: [...placed.values()], ribbons, height: height + HEAD + 12, x };
}

/** Diagram aliran: tebal pita sebanding dengan beratnya. Di HP tampil sebagai daftar. */
export function FlowSankey({ nodes, links }: { nodes: FlowNode[]; links: FlowLink[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1080);
  const [on, setOn] = useState<string | null>(null);
  const [table, setTable] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width > 100) setWidth(Math.round(e.contentRect.width)); });
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const g = useMemo(() => layout(nodes, links, width), [nodes, links, width]);
  const name = new Map(nodes.map((n) => [n.id, n.name]));
  const rows = [...links].sort((a, b) => b.grams - a.grams);
  const node = g.nodes.find((n) => n.id === on), rib = g.ribbons.find((r) => r.key === on);
  const lit = (r: Ribbon) => !on || r.key === on || r.from === on || r.to === on;
  const near = new Set(g.ribbons.filter((r) => on && lit(r)).flatMap((r) => [r.from, r.to]));
  const cut = (s: string, w: number) => { const n = Math.floor(w / 7.6); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
  return (
    <figure>
      <div className="hidden justify-end pb-1 md:flex"><button type="button" aria-pressed={table} onClick={() => setTable((t) => !t)} className="h-9 rounded-full bg-mist px-3.5 text-[13.5px] font-semibold hover:bg-ghost">{table ? "Diagram" : "Tabel"}</button></div>
      <div ref={box} className={cn("max-md:hidden", table && "hidden")} onPointerLeave={() => setOn(null)}>
        <svg width={width} height={g.height} viewBox={`0 0 ${width} ${g.height}`} role="img" aria-label="Aliran material dari pemasok ke pengepul dan pabrik daur ulang. Rinciannya ada di tampilan tabel." className="block max-w-full">
          {COLS.map((c, i) => (g.nodes.some((n) => n.col === i) ? <text key={c} x={i === 0 ? g.x[0] + BAR : g.x[i]} y={16} textAnchor={i === 0 ? "end" : "start"} className="fill-slate text-[14px]">{c}</text> : null))}
          {[...g.ribbons].sort((a, b) => b.w - a.w).map((r) => <path key={r.key} d={r.d} fill="none" stroke={on && lit(r) ? "#08804c" : "#04b46c"} strokeWidth={r.w} strokeOpacity={on ? (lit(r) ? 0.55 : 0.07) : 0.26} onPointerEnter={() => setOn(r.key)} className="transition-[stroke-opacity] duration-200" />)}
          {g.nodes.map((n) => {
            const dim = on && !near.has(n.id) && n.id !== on;
            const tx = n.col === 0 ? n.x - 10 : n.x + BAR + 10;
            const room = n.col === 0 ? g.x[0] - 14 : n.col === 1 ? 190 : width - g.x[2] - BAR - 12;
            return (
              <g key={n.id} tabIndex={0} role="img" aria-label={`${n.name}: ${tonOrKg(Math.max(n.inG, n.outG))}`} onPointerEnter={() => setOn(n.id)} onFocus={() => setOn(n.id)} onBlur={() => setOn(null)} opacity={dim ? 0.35 : 1} className="outline-none transition-opacity duration-200">
                <rect x={n.x - 6} y={n.y - 6} width={BAR + 12} height={n.h + 12} fill="transparent" />
                <rect x={n.x} y={n.y} width={BAR} height={n.h} rx={Math.min(4, n.h / 2)} fill={n.col === 2 ? "#0d2b29" : n.col === 1 ? "#0f4d4c" : "#08804c"} />
                <text x={tx} y={n.y + n.h / 2 + (n.h > 34 ? -3 : 5)} textAnchor={n.col === 0 ? "end" : "start"} stroke="#fff" strokeWidth={4} paintOrder="stroke" className="pointer-events-none fill-ink text-[14px] font-semibold">{cut(n.name, room)}</text>
                {n.h > 34 ? <text x={tx} y={n.y + n.h / 2 + 15} textAnchor={n.col === 0 ? "end" : "start"} stroke="#fff" strokeWidth={4} paintOrder="stroke" className="num pointer-events-none fill-slate text-[13.5px]">{tonOrKg(Math.max(n.inG, n.outG))}</text> : null}
              </g>
            );
          })}
        </svg>
        <p className="num min-h-7 pt-2 text-[15px] text-slate" aria-live="polite">
          {node ? <><b className="text-ink">{node.name}</b>{node.inG ? `, menerima ${tonOrKg(node.inG)}` : ""}{node.outG ? `, mengirim ${tonOrKg(node.outG)}` : ""}</> : rib ? <><b className="text-ink">{tonOrKg(rib.grams)}</b> dari {name.get(rib.from)} ke {name.get(rib.to)}{rib.shipments ? `, ${rib.shipments} resi` : ""}</> : null}
        </p>
      </div>
      <div className={cn(!table && "md:hidden")}>
        <ul className="border-t border-line">
          {rows.slice(0, all ? undefined : 10).map((l) => (
            <li key={`${l.from}|${l.to}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line py-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_90px_100px]">
              <span className="truncate font-semibold">{name.get(l.from)}</span><span className="truncate text-[15px] text-slate max-md:row-start-2">ke {name.get(l.to)}</span>
              <span className="num text-right text-[14.5px] text-slate max-md:row-start-2">{l.shipments ? `${l.shipments} resi` : ""}</span><b className="num text-right max-md:col-start-2 max-md:row-start-1">{tonOrKg(l.grams)}</b>
            </li>
          ))}
        </ul>
        {rows.length > 10 ? <button type="button" onClick={() => setAll((v) => !v)} className="mt-4 h-11 rounded-full bg-mist px-5 text-[15px] font-semibold hover:bg-ghost">{all ? "Ringkas" : `Lihat semua (${rows.length})`}</button> : null}
      </div>
    </figure>
  );
}

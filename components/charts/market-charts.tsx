"use client";

import { useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Camera, CircleCheck, TriangleAlert, UserRound } from "lucide-react";
import { MATERIALS, material } from "@/lib/market/catalog";
import { hours, kg, rpShort, rupiah } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { BuyerRow, DeltaBin, PriceSeries, WeekPoint } from "@/lib/market/stats";

const GRID = "var(--color-grid)";
const AXIS = "var(--color-axis)";
const TICK = { fill: "#4a5b53", fontSize: 12 };
const OK = "var(--color-ok)";
const OFF = "var(--color-bad)";
const NEUTRAL = "#d3d3ce";
const CODES = MATERIALS.map((m) => m.code);

const kgShort = (g: number) => `${Math.round(g / 1000).toLocaleString("id-ID")} kg`;

// ── Bingkai bersama ──────────────────────────────────────────────────────

function TableToggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => set(!on)} aria-pressed={on} className="cursor-pointer text-[13px] whitespace-nowrap text-graphite underline underline-offset-4 hover:text-ink">
      {on ? "Tampilkan grafik" : "Tampilkan tabel"}
    </button>
  );
}

function Swatch({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-3 w-3 shrink-0 rounded-[3px]", className)} style={{ background: color }} />;
}

function TipBox({ title, rows, foot }: { title: string; rows: { color?: string; label: string; value: string }[]; foot?: string }) {
  return (
    <div className="min-w-[180px] rounded-xl bg-paper px-3.5 py-2.5 text-[13px] shadow-[0_2px_10px_rgba(12,52,44,0.12)] ring-1 ring-line">
      <p className="pb-1 font-medium">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2">
          {r.color ? <Swatch color={r.color} className="h-2.5 w-2.5" /> : null}
          <span className="flex-1">{r.label}</span>
          <span className="num pl-3">{r.value}</span>
        </p>
      ))}
      {foot ? <p className="mt-1 border-t border-line pt-1 text-graphite">{foot}</p> : null}
    </div>
  );
}

/**
 * Tooltip untuk grafik HTML: elemen dengan data-tip (baris dipisah "\n", baris pertama judul)
 * memunculkan kotak di dekat penunjuk. Tabel tetap tersedia untuk pembaca layar dan papan ketik.
 */
function TipLayer({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[]; flip: boolean } | null>(null);
  return (
    <div
      ref={ref}
      className={cn("relative", className)}
      onPointerMove={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
        const box = ref.current?.getBoundingClientRect();
        if (!el || !box) return setTip(null);
        const x = e.clientX - box.left;
        setTip({ x, y: e.clientY - box.top, lines: el.dataset.tip!.split("\n"), flip: x > box.width - 220 });
      }}
      onPointerLeave={() => setTip(null)}
    >
      {children}
      {tip ? (
        <div className="pointer-events-none absolute z-20" style={{ left: tip.flip ? undefined : tip.x + 14, right: tip.flip ? (ref.current?.clientWidth ?? 0) - tip.x + 14 : undefined, top: tip.y + 14 }}>
          <div className="rounded-xl bg-paper px-3.5 py-2.5 text-[13px] whitespace-nowrap shadow-[0_2px_10px_rgba(12,52,44,0.12)] ring-1 ring-line">
            <p className="font-medium">{tip.lines[0]}</p>
            {tip.lines.slice(1).map((l) => (
              <p key={l} className="text-graphite">
                {l}
              </p>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function MaterialLegend({ codes = CODES, values }: { codes?: string[]; values?: Record<string, string> }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px]" aria-label="Keterangan warna">
      {codes.map((c) => (
        <li key={c} className="flex items-center gap-2">
          <Swatch color={material(c).color} />
          {material(c).short}
          {values?.[c] ? <span className="num text-graphite">{values[c]}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Segmen batang tumpuk: celah 2px dengan segmen di bawahnya, ujung atas membulat 4px hanya pada segmen teratas. */
function stackShape(key: string, keys: string[]) {
  function Shape(props: unknown) {
    const { x = 0, y = 0, width = 0, height = 0, fill, payload } = props as { x?: number; y?: number; width?: number; height?: number; fill?: string; payload?: Record<string, number> };
    const present = keys.filter((k) => (payload?.[k] ?? 0) > 0);
    const gap = present[0] !== key ? 2 : 0;
    const h = height - gap;
    if (!(h > 0.5)) return <g />;
    const r = present[present.length - 1] === key ? Math.min(4, width / 2, h) : 0;
    const d = `M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + width - r},${y} Q${x + width},${y} ${x + width},${y + r} L${x + width},${y + h} Z`;
    return <path d={d} fill={fill} />;
  }
  return Shape;
}

// ── Terjual per minggu, per jenis (kolom tumpuk) ─────────────────────────

export function SoldChart({ weekly }: { weekly: WeekPoint[] }) {
  const [measure, setMeasure] = useState<"kg" | "rp">("kg");
  const [table, setTable] = useState(false);
  const pick = (w: WeekPoint) => (measure === "kg" ? w.byCat : w.byCatRp);
  const data = weekly.map((w) => ({ label: w.label, range: w.range, orders: w.orders, total: measure === "kg" ? w.totalG : w.valueRp, ...pick(w) }));
  const totals = Object.fromEntries(CODES.map((c) => [c, weekly.reduce((a, w) => a + pick(w)[c], 0)]));
  const fmt = (v: number) => (measure === "kg" ? `${kg(v, 1)} kg` : rupiah(v));
  const shown = CODES.filter((c) => totals[c] > 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-pill bg-concrete p-1" role="group" aria-label="Ukuran">
          {(
            [
              ["kg", "Berat"],
              ["rp", "Nilai"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setMeasure(k)} aria-pressed={measure === k} className={cn("cursor-pointer rounded-pill px-3.5 py-1.5 text-sm", measure === k ? "bg-ink text-paper" : "text-graphite hover:text-ink")}>
              {label}
            </button>
          ))}
        </div>
        <TableToggle on={table} set={setTable} />
      </div>
      <MaterialLegend codes={shown} values={Object.fromEntries(shown.map((c) => [c, measure === "kg" ? kgShort(totals[c]) : rpShort(totals[c])]))} />
      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2 pr-4 font-normal">Minggu</th>
                {shown.map((c) => (
                  <th key={c} className="py-2 pr-4 text-right font-normal">
                    {material(c).short}
                  </th>
                ))}
                <th className="py-2 pr-4 text-right font-normal">Jumlah</th>
                <th className="py-2 text-right font-normal">Pesanan</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.label} className="border-b border-line">
                  <td className="py-2 pr-4 whitespace-nowrap">{d.range}</td>
                  {shown.map((c) => (
                    <td key={c} className="num py-2 pr-4 text-right">
                      {fmt((d as unknown as Record<string, number>)[c])}
                    </td>
                  ))}
                  <td className="num py-2 pr-4 text-right font-medium">{fmt(d.total)}</td>
                  <td className="num py-2 text-right">{d.orders}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-[300px] w-full" role="img" aria-label={`Grafik kolom tumpuk ${measure === "kg" ? "berat" : "nilai"} terjual per minggu menurut jenis`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barCategoryGap="30%" margin={{ top: 16, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: AXIS }} tick={TICK} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tick={TICK}
                tickFormatter={(v: number) => (measure === "kg" ? Math.round(v / 1000).toLocaleString("id-ID") : rpShort(v).replace("Rp", ""))}
                label={{ value: measure === "kg" ? "kg" : "Rp", position: "insideTopLeft", offset: 0, dy: -14, fill: "#4a5b53", fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: "rgba(12,52,44,0.05)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as (typeof data)[number] & Record<string, number>;
                  const rows = [...shown].reverse().filter((c) => p[c] > 0).map((c) => ({ color: material(c).color, label: material(c).short, value: fmt(p[c]) }));
                  return <TipBox title={p.range} rows={rows.length ? rows : [{ label: "Belum ada yang terjual", value: "" }]} foot={`Jumlah ${fmt(p.total)}, ${p.orders} pesanan`} />;
                }}
              />
              {shown.map((c) => (
                <Bar key={c} dataKey={c} stackId="s" name={material(c).short} fill={material(c).color} maxBarSize={24} isAnimationActive={false} shape={stackShape(c, shown)} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ── Harga per kg: grafik kecil per jenis ─────────────────────────────────

function Trend({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-graphite">belum cukup data</span>;
  const Icon = Math.abs(pct) < 1 ? ArrowRight : pct > 0 ? ArrowUpRight : ArrowDownRight;
  const word = Math.abs(pct) < 1 ? "stabil" : pct > 0 ? "naik" : "turun";
  return (
    <span className="flex items-center gap-1 text-graphite">
      <Icon aria-hidden="true" className="h-4 w-4" />
      {word} {Math.abs(pct) >= 1 ? `${Math.abs(pct).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : null}
    </span>
  );
}

export function PriceGrid({ prices }: { prices: PriceSeries[] }) {
  const [table, setTable] = useState(false);
  const weeks = prices[0]?.points.map((p) => p.label) ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <TableToggle on={table} set={setTable} />
      </div>
      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2 pr-4 font-normal">Jenis (Rp/kg)</th>
                {weeks.map((w) => (
                  <th key={w} className="py-2 pr-3 text-right font-normal whitespace-nowrap">
                    {w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {prices.map((s) => (
                <tr key={s.code} className="border-b border-line">
                  <td className="py-2 pr-4 whitespace-nowrap">{material(s.code).short}</td>
                  {s.points.map((p) => (
                    <td key={p.label} className="num py-2 pr-3 text-right">
                      {p.avg === null ? "–" : p.avg.toLocaleString("id-ID")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line sm:grid-cols-3">
          {prices.map((s) => {
            const m = material(s.code);
            const vals = s.points.map((p) => p.avg).filter((v): v is number => v !== null);
            const lo = Math.min(...vals);
            const hi = Math.max(...vals);
            const pad = Math.max(50, (hi - lo) * 0.25);
            return (
              <li key={s.code} className="flex flex-col gap-1 bg-paper p-4">
                <span className="flex items-center gap-2 text-[13px]">
                  <Swatch color={m.color} /> {m.short}
                </span>
                <span className="text-[22px] leading-tight font-semibold">{s.last === null ? "–" : rupiah(s.last)}</span>
                <span className="flex flex-wrap items-center gap-x-1 text-[13px]">
                  <span className="text-graphite">per kg,</span> <Trend pct={s.changePct} />
                </span>
                <div className="mt-1 h-[52px] w-full" role="img" aria-label={`Garis harga ${m.short} per minggu`}>
                  {vals.length > 1 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={s.points} margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
                        <YAxis hide domain={[lo - pad, hi + pad]} />
                        <XAxis dataKey="label" hide />
                        <Tooltip
                          cursor={{ stroke: AXIS }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const p = payload[0].payload as PriceSeries["points"][number];
                            return <TipBox title={`Minggu ${p.label}`} rows={[{ color: m.color, label: m.short, value: p.avg === null ? "tidak ada" : `${rupiah(p.avg)}/kg` }]} />;
                          }}
                        />
                        <Line type="monotone" dataKey="avg" stroke={m.color} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} connectNulls isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ── Stok di toko sekarang (batang mendatar) ──────────────────────────────

export type StockRow = { code: string; weightG: number; count: number; valueRp: number; minPrice: number; maxPrice: number };

export function StockBars({ rows }: { rows: StockRow[] }) {
  const [table, setTable] = useState(false);
  const sorted = [...rows].filter((r) => r.count > 0).sort((a, b) => b.weightG - a.weightG);
  const max = Math.max(1, ...sorted.map((r) => r.weightG));
  const range = (r: StockRow) => (r.minPrice === r.maxPrice ? rupiah(r.minPrice) : `${rupiah(r.minPrice)}–${r.maxPrice.toLocaleString("id-ID")}`);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <TableToggle on={table} set={setTable} />
      </div>
      {table ? (
        <table className="w-full text-[14px]">
          <thead>
            <tr className="border-b border-line text-left text-graphite">
              <th className="py-2 pr-3 font-normal">Jenis</th>
              <th className="py-2 pr-3 text-right font-normal">Berat</th>
              <th className="py-2 pr-3 text-right font-normal">Karung</th>
              <th className="py-2 pr-3 text-right font-normal">Harga/kg</th>
              <th className="py-2 text-right font-normal">Nilai</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.code} className="border-b border-line">
                <td className="py-2 pr-3">{material(r.code).short}</td>
                <td className="num py-2 pr-3 text-right">{kg(r.weightG, 1)} kg</td>
                <td className="num py-2 pr-3 text-right">{r.count}</td>
                <td className="num py-2 pr-3 text-right whitespace-nowrap">{range(r)}</td>
                <td className="num py-2 text-right">{rupiah(r.valueRp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <TipLayer>
          <ul className="flex flex-col gap-4">
            {sorted.map((r) => {
              const m = material(r.code);
              return (
                <li key={r.code} className="flex flex-col gap-1.5" data-tip={`${m.label}\n${kg(r.weightG, 1)} kg dalam ${r.count} karung\nHarga ${range(r)} per kg\nNilai ${rupiah(r.valueRp)}`}>
                  <div className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="flex items-center gap-2">
                      <Swatch color={m.color} /> {m.short}
                    </span>
                    <span>
                      <span className="font-medium">{kgShort(r.weightG)}</span> <span className="text-graphite">dari {r.count} karung</span>
                    </span>
                  </div>
                  <div className="h-[18px] w-full">
                    <div className="h-full rounded-r-[4px]" style={{ width: `${Math.max(1.5, (r.weightG / max) * 100)}%`, background: m.color }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </TipLayer>
      )}
    </div>
  );
}

// ── Selisih timbang ulang (histogram) ────────────────────────────────────

export function DeltaHistogram({ bins }: { bins: DeltaBin[] }) {
  const [table, setTable] = useState(false);
  const data = bins.map((b) => ({ ...b, range: `${b.label} sampai ${b.from + 1 < 0 ? "−" : b.from + 1 > 0 ? "+" : ""}${Math.abs(b.from + 1)}%` }));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px]" aria-label="Keterangan warna">
          <li className="flex items-center gap-2">
            <Swatch color={OK} />
            <CircleCheck aria-hidden="true" className="h-4 w-4 text-ok" /> Sesuai, dalam batas toleransi
          </li>
          <li className="flex items-center gap-2">
            <Swatch color={OFF} />
            <TriangleAlert aria-hidden="true" className="h-4 w-4 text-bad" /> Berbeda, di luar batas
          </li>
        </ul>
        <TableToggle on={table} set={setTable} />
      </div>
      {table ? (
        <table className="w-full text-[14px]">
          <thead>
            <tr className="border-b border-line text-left text-graphite">
              <th className="py-2 pr-4 font-normal">Selisih berat</th>
              <th className="py-2 pr-4 text-right font-normal">Sesuai</th>
              <th className="py-2 text-right font-normal">Berbeda</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.label} className="border-b border-line">
                <td className="py-2 pr-4">{d.range}</td>
                <td className="num py-2 pr-4 text-right">{d.ok}</td>
                <td className="num py-2 text-right">{d.off}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-[240px] w-full" role="img" aria-label="Histogram selisih berat timbang ulang terhadap berat saat dipasang">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barCategoryGap="12%" margin={{ top: 16, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: AXIS }} tick={TICK} interval={0} />
              <YAxis tickLine={false} axisLine={false} width={40} tick={TICK} allowDecimals={false} label={{ value: "karung", position: "insideTopLeft", offset: 0, dy: -14, fill: "#4a5b53", fontSize: 12 }} />
              <Tooltip
                cursor={{ fill: "rgba(12,52,44,0.05)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as (typeof data)[number];
                  return (
                    <TipBox
                      title={`Selisih ${p.range}`}
                      rows={[
                        { color: OK, label: "Sesuai", value: `${p.ok} karung` },
                        { color: OFF, label: "Berbeda", value: `${p.off} karung` },
                      ]}
                    />
                  );
                }}
              />
              <Bar dataKey="ok" stackId="d" fill={OK} maxBarSize={24} isAnimationActive={false} shape={stackShape("ok", ["ok", "off"])} />
              <Bar dataKey="off" stackId="d" fill={OFF} maxBarSize={24} isAnimationActive={false} shape={stackShape("off", ["ok", "off"])} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ── Perjalanan pesanan ───────────────────────────────────────────────────

export type Funnel = { created: number; accepted: number; completed: number; open: number; rejected: number; cancelledByBuyer: number };

export function OrderFunnel({ f, confirmH }: { f: Funnel; confirmH: number | null }) {
  const steps = [
    { label: "Dipesan pembeli", n: f.created, note: "" },
    { label: "Dikonfirmasi toko", n: f.accepted, note: confirmH === null ? "" : `umumnya ${hours(confirmH)} setelah dipesan` },
    { label: "Selesai diambil", n: f.completed, note: "" },
  ];
  const exits = [
    { label: "Masih berjalan", n: f.open },
    { label: "Ditolak toko", n: f.rejected },
    { label: "Dibatalkan pembeli", n: f.cancelledByBuyer },
  ];
  const max = Math.max(1, f.created);
  const pctOf = (n: number) => (f.created ? `${Math.round((n / f.created) * 100)}%` : "–");
  return (
    <div className="flex flex-col gap-5">
      <TipLayer>
        <ol className="flex flex-col gap-4">
          {steps.map((s, i) => (
            <li key={s.label} className="flex flex-col gap-1.5" data-tip={`${s.label}\n${s.n} pesanan, ${pctOf(s.n)} dari yang dipesan`}>
              <div className="flex items-baseline justify-between gap-3 text-[14px]">
                <span>{s.label}</span>
                <span>
                  <span className="font-medium">{s.n}</span> {i > 0 ? <span className="text-graphite">({pctOf(s.n)})</span> : null}
                </span>
              </div>
              <div className="h-[22px] w-full rounded-r-[4px] bg-concrete">
                <div className="h-full rounded-r-[4px] bg-ink" style={{ width: `${(s.n / max) * 100}%` }} />
              </div>
              {s.note ? <span className="text-[13px] text-graphite">{s.note}</span> : null}
            </li>
          ))}
        </ol>
      </TipLayer>
      <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line">
        {exits.map((e) => (
          <div key={e.label} className="flex flex-col gap-0.5 bg-paper p-3">
            <dt className="text-[13px] text-graphite">{e.label}</dt>
            <dd className="text-[20px] font-semibold">{e.n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ── Pembeli: berat yang dibeli per jenis (batang tersegmen) ──────────────

export function BuyerBars({ buyers }: { buyers: BuyerRow[] }) {
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...buyers.map((b) => b.totalG));
  const used = CODES.filter((c) => buyers.some((b) => b.byCat[c] > 0));
  if (!buyers.length) return <p className="text-graphite">Belum ada pembelian dalam rentang ini.</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MaterialLegend codes={used} />
        <TableToggle on={table} set={setTable} />
      </div>
      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2 pr-3 font-normal">Pembeli</th>
                {used.map((c) => (
                  <th key={c} className="py-2 pr-3 text-right font-normal">
                    {material(c).short}
                  </th>
                ))}
                <th className="py-2 pr-3 text-right font-normal">Jumlah</th>
                <th className="py-2 text-right font-normal">Nilai</th>
              </tr>
            </thead>
            <tbody>
              {buyers.map((b) => (
                <tr key={b.name} className="border-b border-line">
                  <td className="py-2 pr-3">{b.name}</td>
                  {used.map((c) => (
                    <td key={c} className="num py-2 pr-3 text-right">
                      {b.byCat[c] ? kg(b.byCat[c], 1) : "–"}
                    </td>
                  ))}
                  <td className="num py-2 pr-3 text-right font-medium">{kg(b.totalG, 1)} kg</td>
                  <td className="num py-2 text-right">{rupiah(b.totalRp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <TipLayer>
          <ul className="flex flex-col gap-4">
            {buyers.map((b) => (
              <li key={b.name} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="min-w-0 truncate">{b.name}</span>
                  <span className="shrink-0">
                    <span className="font-medium">{kgShort(b.totalG)}</span> <span className="text-graphite">{rpShort(b.totalRp)}</span>
                  </span>
                </div>
                <div className="flex h-[18px] gap-[2px]" style={{ width: `${(b.totalG / max) * 100}%` }}>
                  {used
                    .filter((c) => b.byCat[c] > 0)
                    .map((c, i, arr) => (
                      <div
                        key={c}
                        data-tip={`${b.name}\n${material(c).short} ${kg(b.byCat[c], 1)} kg (${Math.round((b.byCat[c] / b.totalG) * 100)}%)`}
                        className={cn("h-full min-w-[3px]", i === arr.length - 1 && "rounded-r-[4px]")}
                        style={{ flexGrow: b.byCat[c], flexBasis: 0, background: material(c).color }}
                      />
                    ))}
                </div>
              </li>
            ))}
          </ul>
        </TipLayer>
      )}
    </div>
  );
}

// ── Cek kamera per jenis (100%) ─────────────────────────────────────────

export function CameraBars({ rows }: { rows: { code: string; agree: number; operator: number }[] }) {
  const [table, setTable] = useState(false);
  const shown = rows.filter((r) => r.agree + r.operator > 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px]" aria-label="Keterangan warna">
          <li className="flex items-center gap-2">
            <Swatch color="#0c342c" />
            <Camera aria-hidden="true" className="h-4 w-4" /> Kamera yakin dan cocok
          </li>
          <li className="flex items-center gap-2">
            <Swatch color={NEUTRAL} />
            <UserRound aria-hidden="true" className="h-4 w-4" /> Dipilih operator
          </li>
        </ul>
        <TableToggle on={table} set={setTable} />
      </div>
      {table ? (
        <table className="w-full text-[14px]">
          <thead>
            <tr className="border-b border-line text-left text-graphite">
              <th className="py-2 pr-3 font-normal">Jenis</th>
              <th className="py-2 pr-3 text-right font-normal">Kamera cocok</th>
              <th className="py-2 pr-3 text-right font-normal">Dipilih operator</th>
              <th className="py-2 text-right font-normal">Persen kamera</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.code} className="border-b border-line">
                <td className="py-2 pr-3">{material(r.code).short}</td>
                <td className="num py-2 pr-3 text-right">{r.agree}</td>
                <td className="num py-2 pr-3 text-right">{r.operator}</td>
                <td className="num py-2 text-right">{Math.round((r.agree / (r.agree + r.operator)) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <TipLayer>
          <ul className="flex flex-col gap-3.5">
            {shown.map((r) => {
              const n = r.agree + r.operator;
              const p = Math.round((r.agree / n) * 100);
              const m = material(r.code);
              return (
                <li key={r.code} className="grid grid-cols-[minmax(96px,30%)_1fr_44px] items-center gap-3 text-[14px]" data-tip={`${m.label}\nKamera cocok ${r.agree} dari ${n} barang\nDipilih operator ${r.operator}`}>
                  <span className="flex min-w-0 items-center gap-2">
                    <Swatch color={m.color} /> <span className="truncate">{m.short}</span>
                  </span>
                  <div className="flex h-[16px] gap-[2px]">
                    <div className={cn("h-full bg-ink", r.operator === 0 && "rounded-r-[4px]")} style={{ flexGrow: r.agree, flexBasis: 0 }} />
                    {r.operator > 0 ? <div className="h-full rounded-r-[4px]" style={{ flexGrow: r.operator, flexBasis: 0, background: NEUTRAL }} /> : null}
                  </div>
                  <span className="num text-right">{p}%</span>
                </li>
              );
            })}
          </ul>
        </TipLayer>
      )}
    </div>
  );
}

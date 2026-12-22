"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { kg } from "@/lib/format";

export type FlowPoint = { label: string; range: string; inG: number; outG: number };

const IN = "var(--color-series-in)";
const OUT = "var(--color-series-out)";

export type FlowLabels = { inLegend: string; outLegend: string; inShort: string; outShort: string; period: string; aria: string };
const DEFAULT_LABELS: FlowLabels = {
  inLegend: "Masuk: setoran tercatat",
  outLegend: "Keluar: diterima recycler",
  inShort: "Masuk",
  outShort: "Keluar ke recycler",
  period: "Minggu",
  aria: "Grafik batang tonase masuk dan keluar per minggu",
};

function TooltipBox({ active, payload, labels = DEFAULT_LABELS }: { active?: boolean; payload?: { payload: FlowPoint }[]; labels?: FlowLabels }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl bg-paper px-3.5 py-2.5 text-[13px] shadow-[0_2px_10px_rgba(12,52,44,0.12)] ring-1 ring-line">
      <p className="pb-1 font-medium">{p.range}</p>
      <p className="num flex items-center gap-2">
        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: IN }} aria-hidden="true" /> {labels.inShort} {kg(p.inG)} kg
      </p>
      <p className="num flex items-center gap-2">
        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: OUT }} aria-hidden="true" /> {labels.outShort} {kg(p.outG)} kg
      </p>
    </div>
  );
}

/** Tonase masuk (setoran tercatat) dan keluar (diterima recycler) per minggu, dengan tampilan tabel. */
export function FlowChart({ data, labels = DEFAULT_LABELS }: { data: FlowPoint[]; labels?: FlowLabels }) {
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...data.flatMap((d) => [d.inG, d.outG]));
  const unit = max >= 1_000_000 ? 1_000_000 : 1000;
  const unitLabel = unit === 1000 ? "kg" : "ton";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-5 text-[13px]" aria-label="Keterangan">
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: IN }} aria-hidden="true" /> {labels.inLegend}
          </li>
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: OUT }} aria-hidden="true" /> {labels.outLegend}
          </li>
        </ul>
        <button type="button" onClick={() => setTable((v) => !v)} className="cursor-pointer text-[13px] text-graphite underline underline-offset-4 hover:text-ink" aria-pressed={table}>
          {table ? "Tampilkan grafik" : "Tampilkan tabel"}
        </button>
      </div>
      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2 pr-4 font-normal">{labels.period}</th>
                <th className="py-2 pr-4 text-right font-normal">{labels.inShort} (kg)</th>
                <th className="py-2 text-right font-normal">{labels.outShort} (kg)</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.label} className="border-b border-line">
                  <td className="py-2 pr-4">{d.range}</td>
                  <td className="num py-2 pr-4 text-right">{kg(d.inG)}</td>
                  <td className="num py-2 text-right">{kg(d.outG)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-[280px] w-full" role="img" aria-label={labels.aria}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-grid)" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--color-axis)" }} tick={{ fill: "#4a5b53", fontSize: 12 }} />
              <YAxis tickLine={false} axisLine={false} width={48} tick={{ fill: "#4a5b53", fontSize: 12 }} tickFormatter={(v: number) => (v / unit).toLocaleString("id-ID", { maximumFractionDigits: unit === 1000 ? 0 : 1 })} label={{ value: unitLabel, position: "insideTopLeft", offset: 0, dy: -6, fill: "#4a5b53", fontSize: 12 }} />
              <Tooltip cursor={{ fill: "rgba(12,52,44,0.05)" }} content={<TooltipBox labels={labels} />} />
              <Bar dataKey="inG" name="Masuk" fill={IN} radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Bar dataKey="outG" name="Keluar" fill={OUT} radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

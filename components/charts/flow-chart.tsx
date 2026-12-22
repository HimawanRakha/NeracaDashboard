"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { kg } from "@/lib/format";

export type FlowPoint = { label: string; range: string; inG: number; outG: number };

const IN = "var(--color-series-in)";
const OUT = "var(--color-series-out)";

function TooltipBox({ active, payload }: { active?: boolean; payload?: { payload: FlowPoint }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl bg-paper px-3.5 py-2.5 text-[13px] shadow-[0_2px_10px_rgba(24,24,24,0.12)] ring-1 ring-line">
      <p className="pb-1 font-medium">{p.range}</p>
      <p className="num flex items-center gap-2">
        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: IN }} aria-hidden="true" /> Masuk {kg(p.inG)} kg
      </p>
      <p className="num flex items-center gap-2">
        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: OUT }} aria-hidden="true" /> Keluar ke recycler {kg(p.outG)} kg
      </p>
    </div>
  );
}

/** Tonase masuk (setoran tercatat) dan keluar (diterima recycler) per minggu, dengan tampilan tabel. */
export function FlowChart({ data }: { data: FlowPoint[] }) {
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...data.flatMap((d) => [d.inG, d.outG]));
  const unit = max >= 1_000_000 ? 1_000_000 : 1000;
  const unitLabel = unit === 1000 ? "kg" : "ton";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-5 text-[13px]" aria-label="Keterangan">
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: IN }} aria-hidden="true" /> Masuk: setoran tercatat
          </li>
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: OUT }} aria-hidden="true" /> Keluar: diterima recycler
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
                <th className="py-2 pr-4 font-normal">Minggu</th>
                <th className="py-2 pr-4 text-right font-normal">Masuk (kg)</th>
                <th className="py-2 text-right font-normal">Keluar ke recycler (kg)</th>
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
        <div className="h-[280px] w-full" role="img" aria-label="Grafik batang tonase masuk dan keluar per minggu">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="#ececea" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#d6d6d2" }} tick={{ fill: "#5e5e5a", fontSize: 12 }} />
              <YAxis tickLine={false} axisLine={false} width={48} tick={{ fill: "#5e5e5a", fontSize: 12 }} tickFormatter={(v: number) => `${Math.round(v / unit).toLocaleString("id-ID")}`} label={{ value: unitLabel, position: "insideTopLeft", offset: 0, dy: -6, fill: "#5e5e5a", fontSize: 12 }} />
              <Tooltip cursor={{ fill: "rgba(24,24,24,0.05)" }} content={<TooltipBox />} />
              <Bar dataKey="inG" name="Masuk" fill={IN} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar dataKey="outG" name="Keluar" fill={OUT} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import type { PriceRange } from "@/lib/market";
import { material, type MaterialCode } from "@/lib/materials";
import { rupiah } from "@/lib/format";
import { MaterialImage } from "@/components/ui/bits";
import { MaterialPicker } from "./material-picker";

const MARKS = [20, 50, 100, 250, 500, 1000];

/** Kalkulator harga stok: rentang dari transaksi di daerah, bukan tebakan. */
export function PriceCalculator({ prices, className }: { prices: PriceRange[]; className?: string }) {
  const [code, setCode] = useState<MaterialCode>("PET_BENING");
  const [kg, setKg] = useState(100);
  const p = prices.find((x) => x.code === code)!;
  const pos = Math.log(kg / 10) / Math.log(200);
  return (
    <div className={className}>
      <MaterialPicker value={code} onChange={setCode} name="kalkulator" />
      <div className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-[200px_1fr] sm:items-center">
        <div className="relative mx-auto h-[170px] w-[200px]"><div key={code} className="h-full animate-naik"><MaterialImage code={code} sizes="220px" /></div></div>
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="kal-kg" className="font-semibold">Berat {material(code).short}</label>
            <output htmlFor="kal-kg" className="num text-[20px] font-bold">{kg.toLocaleString("id-ID")} kg</output>
          </div>
          <input id="kal-kg" type="range" min={0} max={1000} value={Math.round(pos * 1000)} onChange={(e) => { const v = 10 * Math.pow(200, Number(e.target.value) / 1000); setKg(v < 100 ? Math.round(v / 5) * 5 : v < 500 ? Math.round(v / 10) * 10 : Math.round(v / 50) * 50); }} aria-valuetext={`${kg} kilogram`} className="h-11 w-full accent-leaf" />
          <div className="flex flex-wrap gap-1.5">{MARKS.map((m) => <button key={m} type="button" onClick={() => setKg(m)} aria-pressed={kg === m} className="num h-9 rounded-full bg-mist px-3 text-[14px] font-semibold transition-colors hover:bg-ghost aria-pressed:bg-ink aria-pressed:text-white">{m.toLocaleString("id-ID")} kg</button>)}</div>
        </div>
      </div>
      <div className="mt-7 border-t border-line pt-6" aria-live="polite">
        <p className="text-[15px] text-slate">Perkiraan hasil jual</p>
        <p className="num text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.04em] text-pine">{rupiah(Math.round((p.lowRp * kg) / 1000) * 1000)} <span className="font-medium text-slate">sampai</span> {rupiah(Math.round((p.highRp * kg) / 1000) * 1000)}</p>
        <p className="pt-1 text-[15px] text-slate">{rupiah(p.lowRp)} sampai {rupiah(p.highRp)} per kg, {p.basis === "transaksi" ? `dari ${p.deals.toLocaleString("id-ID")} transaksi 90 hari terakhir` : "dari harga acuan"}</p>
      </div>
    </div>
  );
}

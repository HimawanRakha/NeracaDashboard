"use client";

import { useState } from "react";
import { Droplets, Keyboard, X } from "lucide-react";
import type { ScaleView } from "@/components/scale/use-scale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export type Moisture = { pct: number; readingId?: string };
export const moistureBody = (m: Moisture | null) => (m ? (m.readingId ? { readingId: m.readingId } : { pct: m.pct }) : null);
const show = (pct: number) => pct.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Kadar air kardus dan kertas: dari sensor bila tersambung, atau diketik dari alat ukur sendiri. */
export function MoistureBox({ scale, value, onChange, max }: { scale: ScaleView | null | undefined; value: Moisture | null; onChange: (m: Moisture | null) => void; max: number }) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const sensor = Boolean(scale?.online && scale.hasMoisture) && !typing;
  const live = scale?.moisture;
  const typed = Number(text.replace(",", "."));
  const high = value && value.pct > max;
  return (
    <section className="rounded-[28px] bg-blue-soft px-5 py-4">
      <div className="flex items-center justify-between gap-3"><h3 className="flex items-center gap-2.5 text-[17px] font-semibold"><Droplets className="size-5 text-blue" aria-hidden />Kadar air</h3>{!value && scale?.online && scale.hasMoisture ? <button type="button" onClick={() => setTyping((t) => !t)} className="flex h-11 items-center gap-2 rounded-full px-3.5 text-[14.5px] font-semibold hover:bg-white/70">{typing ? "Pakai sensor" : <><Keyboard className="size-4.5" aria-hidden />Ketik saja</>}</button> : null}</div>
      {value ? (
        <div className="flex items-center gap-3 pt-2"><p className="num text-[34px] leading-tight font-bold tracking-[-0.04em]">{show(value.pct)}%</p><p className={cn("flex-1 text-[14.5px]", high ? "font-semibold text-red" : "text-slate")}>{high ? `Di atas ${max}%, jemur dulu sebelum dijual` : value.readingId ? "Dari sensor" : "Diketik"}</p><button type="button" aria-label="Ulangi kadar air" onClick={() => onChange(null)} className="grid size-11 place-items-center rounded-full bg-white transition-colors hover:bg-mist"><X className="size-4.5" aria-hidden /></button></div>
      ) : sensor ? (
        <div className="flex items-center justify-between gap-3 pt-2"><p className={cn("num text-[34px] leading-tight font-bold tracking-[-0.04em]", !live && "text-ink/25")} aria-live="polite">{live ? show(live.value / 100) : "0,0"}%</p><Button type="button" variant="gelap" disabled={!live} onClick={() => live && onChange({ pct: Math.round(live.value / 10) / 10, readingId: live.id })}>{live ? "Pakai angka ini" : "Tempelkan sensor"}</Button></div>
      ) : (
        <div className="flex items-center gap-2.5 pt-3"><span className="min-w-0 flex-1"><Input aria-label="Kadar air dalam persen" unit="%" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 5))} onKeyDown={(e) => { if (e.key === "Enter" && typed >= 1 && typed <= 60) { e.preventDefault(); onChange({ pct: Math.round(typed * 10) / 10 }); } }} className="bg-white" /></span><Button type="button" variant="gelap" className="h-13" disabled={!(typed >= 1 && typed <= 60)} onClick={() => { onChange({ pct: Math.round(typed * 10) / 10 }); setText(""); }}>Pakai</Button></div>
      )}
    </section>
  );
}

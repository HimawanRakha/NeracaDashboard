"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Keyboard, Scale } from "lucide-react";
import { cn } from "@/lib/cn";
import { kg } from "@/lib/format";
import { toGrams, type ScaleView, type Weight } from "./use-scale";

/** Angka panjang dikecilkan supaya tetap muat di layar timbangan. */
const size = (len: number) => (len > 7 ? "text-[2.7rem]" : len > 5 ? "text-[3.5rem]" : "text-[clamp(3.4rem,10vw,4.6rem)]");

/**
 * Layar timbangan. Angka dari timbangan terhubung muncul sendiri; bila tidak ada, petugas mengetik.
 * Asal angkanya ikut tercatat, jadi petugas tidak perlu memilih label apa pun.
 */
export function WeightBox({ scale, onSet, action, usedIds = [], disabled, disabledText, className, allowZero }: { scale: ScaleView | null | undefined; onSet: (w: Weight) => void; action: string; usedIds?: string[]; disabled?: boolean; disabledText?: string; className?: string; allowZero?: boolean }) {
  const id = useId();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const live = Boolean(scale?.online);
  const manual = typing || !live;
  const w = scale?.weight && !usedIds.includes(scale.weight.id) ? scale.weight : null;
  const g = manual ? toGrams(text) : (w?.value ?? 0);
  const ok = !disabled && (g > 0 || (Boolean(allowZero) && manual && text.trim() === "0"));
  // Saat timbangan tersambung lagi, layar kembali ke angka otomatis selama belum ada yang diketik.
  useEffect(() => { if (live && !text) setTyping(false); }, [live, text]);
  const set = () => {
    if (!ok) return;
    if (manual) { onSet({ weightG: g }); setText(""); } else if (w) onSet({ weightG: w.value, readingId: w.id });
    navigator.vibrate?.(40);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); set(); }} className={cn("flex flex-col gap-4 rounded-[28px] bg-pine-deep p-4 text-white sm:p-5", className)}>
      <div className="flex min-h-11 items-center justify-between gap-3 pl-1.5">
        <p className="flex min-w-0 items-center gap-2.5 text-[15px] font-semibold">
          <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", live ? "animate-denyut bg-lime" : "bg-white/35")} />
          <span className="truncate">{scale === undefined ? "Mencari timbangan" : live ? "Timbangan terhubung" : scale ? "Timbangan tidak tersambung" : "Ketik beratnya"}</span>
        </p>
        {live ? (
          <button type="button" onClick={() => { setTyping((t) => !t); setText(""); setTimeout(() => input.current?.focus(), 30); }} className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-white/10 px-4 text-[14.5px] font-semibold transition-colors hover:bg-white/20">
            {manual ? <><Scale className="size-4.5 max-sm:hidden" aria-hidden />Pakai timbangan</> : <><Keyboard className="size-4.5 max-sm:hidden" aria-hidden />Ketik saja</>}
          </button>
        ) : null}
      </div>
      {manual ? (
        <label htmlFor={id} className="flex cursor-text items-baseline justify-center gap-3 rounded-[20px] bg-white/8 px-5 py-4 ring-2 ring-transparent ring-inset focus-within:ring-lime">
          <span className="sr-only">Berat dalam kilogram</span>
          <input ref={input} id={id} value={text} onChange={(e) => setText(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 9))} inputMode="decimal" autoComplete="off" placeholder="0" style={{ width: `${Math.max(1, text.length) + 0.35}ch` }} className={cn("num max-w-[80%] min-w-0 bg-transparent text-center leading-none font-bold tracking-[-0.05em] text-white outline-none placeholder:text-white/25", size(text.length))} />
          <span className="text-[26px] font-semibold text-white/60">kg</span>
        </label>
      ) : (
        <p className="flex items-baseline justify-center gap-3 rounded-[20px] bg-white/8 px-5 py-4" aria-live="polite">
          <span className={cn("num leading-none font-bold tracking-[-0.05em] transition-colors", size(kg(w?.value ?? 0).length), w ? "text-lime" : "text-white/25")}>{kg(w?.value ?? 0)}</span>
          <span className="text-[26px] font-semibold text-white/60">kg</span>
        </p>
      )}
      <button type="submit" disabled={!ok} className="flex h-14 items-center justify-center rounded-full bg-lime px-6 text-[17px] font-bold text-ink transition-[background-color,transform] hover:bg-white active:scale-[0.99] disabled:bg-white/10 disabled:text-white/60">
        {disabled ? (disabledText ?? action) : !manual && !w ? "Taruh barang di timbangan" : action}
      </button>
    </form>
  );
}

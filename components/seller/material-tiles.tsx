"use client";

import { cn } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import { MATERIALS, type MaterialCode } from "@/lib/materials";
import { MaterialImage } from "@/components/ui/bits";

/** Pilihan jenis dengan gambar besar, supaya bisa dipakai tanpa banyak membaca. */
export function MaterialTiles({ value, onChange, prices, className }: { value: MaterialCode | null; onChange: (c: MaterialCode) => void; prices?: Partial<Record<string, number | null>>; className?: string }) {
  return (
    <fieldset className={className}>
      <legend className="sr-only">Jenis sampah</legend>
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        {MATERIALS.map((m) => {
          const on = value === m.code;
          return (
            <label key={m.code} className={cn("relative flex min-w-0 flex-col items-center gap-1.5 rounded-[24px] px-1.5 pt-3 pb-3 text-center transition-colors has-focus-visible:outline-3 has-focus-visible:outline-brand/50 sm:pt-4", on ? "bg-lime" : "bg-mist hover:bg-ghost")}>
              <input type="radio" name="jenis" className="sr-only" checked={on} onChange={() => onChange(m.code)} />
              <span className="h-16 w-full sm:h-22"><MaterialImage code={m.code} sizes="180px" className={cn("transition-transform duration-300", on && "scale-108")} /></span>
              <span className="text-[14px] leading-tight font-semibold sm:text-[15.5px]">{m.short}</span>
              {prices ? <span className={cn("num text-[13px] sm:text-[14px]", on ? "text-ink/75" : "text-slate")}>{prices[m.code] ? `${rupiah(prices[m.code]!)}/kg` : "Belum ada harga"}</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

"use client";

import { cn } from "@/lib/cn";
import { MATERIALS, type MaterialCode } from "@/lib/materials";
import { MaterialImage } from "@/components/ui/bits";

/** Memilih jenis lewat gambar. Bisa digulir di HP, dan tetap tombol radio untuk papan ketik. */
export function MaterialPicker({ value, onChange, name = "jenis", codes, className, size = "m" }: { value: MaterialCode | null; onChange: (c: MaterialCode) => void; name?: string; codes?: MaterialCode[]; className?: string; size?: "m" | "l" }) {
  const list = codes ? MATERIALS.filter((m) => codes.includes(m.code)) : MATERIALS;
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="sr-only">Pilih jenis</legend>
      <div className={cn("tanpa-bilah -mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 py-1 sm:grid", size === "l" ? "sm:grid-cols-3 lg:grid-cols-6" : "sm:grid-cols-6")}>
        {list.map((m) => (
          <label key={m.code} className={cn("group relative flex w-[104px] shrink-0 snap-start flex-col items-center gap-1.5 rounded-[22px] px-2 pt-2 pb-3 text-center transition-colors duration-200 sm:w-auto", value === m.code ? "bg-lime-soft ring-2 ring-lime ring-inset" : "hover:bg-mist")}>
            <input type="radio" name={name} value={m.code} checked={value === m.code} onChange={() => onChange(m.code)} className="peer sr-only" />
            <span className={cn("transition-transform duration-300 group-hover:-translate-y-0.5", size === "l" ? "h-24" : "h-16")}><MaterialImage code={m.code} sizes="130px" /></span>
            <span className="text-[13.5px] leading-tight font-semibold peer-focus-visible:underline">{m.short}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { COUNT_KEYS, COUNT_LABEL, totalOf, type Counts } from "@/lib/quality/counts";

const COLOR: Record<keyof Counts, string> = { bersih: "bg-brand", sedang: "bg-lime-deep", kotor: "bg-amber", salah: "bg-red" };

export function CountBar({ counts, className }: { counts: Counts; className?: string }) {
  const n = totalOf(counts);
  return (
    <div role="img" aria-label={COUNT_KEYS.map((k) => `${COUNT_LABEL[k]} ${counts[k]}`).join(", ")} className={cn("flex h-4 gap-0.5 overflow-hidden rounded-full bg-ghost", className)}>
      {n ? COUNT_KEYS.filter((k) => counts[k]).map((k) => <span key={k} className={cn("transition-[flex-grow] duration-500", COLOR[k])} style={{ flexGrow: counts[k], flexBasis: 0 }} />) : null}
    </div>
  );
}

/** Empat kelompok barang di baki. Saat diperbaiki, tiap baris punya tombol tambah dan kurang. */
export function CountRows({ counts, onChange, editing, others = [] }: { counts: Counts; onChange: (c: Counts) => void; editing: boolean; others?: string[] }) {
  const set = (k: keyof Counts, v: number) => onChange({ ...counts, [k]: Math.max(0, Math.min(5000, v || 0)) });
  return (
    <ul>
      {COUNT_KEYS.map((k) => (
        <li key={k} className="flex min-h-14 items-center gap-3.5 border-b border-line py-1 last:border-0">
          <span aria-hidden className={cn("size-3.5 shrink-0 rounded-full", COLOR[k])} />
          <span className="min-w-0 flex-1"><span className="block text-[17px] font-medium">{COUNT_LABEL[k]}</span>{k === "salah" && counts.salah && others.length ? <span className="block truncate text-[14.5px] text-slate">{others.join(", ")}</span> : null}</span>
          {editing ? (
            <span className="flex items-center gap-1.5">
              <button type="button" aria-label={`Kurangi ${COUNT_LABEL[k]}`} disabled={!counts[k]} onClick={() => set(k, counts[k] - 1)} className="grid size-11 place-items-center rounded-full bg-mist transition-colors hover:bg-mint disabled:opacity-40"><Minus className="size-4.5" aria-hidden /></button>
              <input aria-label={`Jumlah ${COUNT_LABEL[k]}`} inputMode="numeric" value={counts[k]} onFocus={(e) => e.target.select()} onChange={(e) => set(k, Number(e.target.value.replace(/\D/g, "").slice(0, 4)))} className="num h-11 w-14 rounded-xl bg-transparent text-center text-[22px] font-bold outline-none focus:bg-mist focus:ring-2 focus:ring-leaf" />
              <button type="button" aria-label={`Tambah ${COUNT_LABEL[k]}`} onClick={() => set(k, counts[k] + 1)} className="grid size-11 place-items-center rounded-full bg-mist transition-colors hover:bg-mint"><Plus className="size-4.5" aria-hidden /></button>
            </span>
          ) : <span className={cn("num text-[22px] font-bold", !counts[k] && "text-slate/60")}>{counts[k]}</span>}
        </li>
      ))}
    </ul>
  );
}

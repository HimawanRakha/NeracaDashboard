"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";

/** Foto sampel kecil yang bisa dibesarkan. Hanya untuk pengguna yang sudah masuk. */
export function PhotoThumbs({ ids, title, label, className }: { ids: string[]; title: string; label?: string; className?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!ids.length) return null;
  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-2", className)}>
        {ids.map((id, i) => (
          <button key={id} type="button" onClick={() => setOpen(id)} aria-label={`Lihat foto sampel ${ids.length > 1 ? i + 1 : ""}`.trim()} className={cn("group flex min-h-11 items-center gap-2.5 rounded-2xl text-left text-[14px] font-semibold text-leaf")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/v1/foto/${id}`} alt="" loading="lazy" className="h-12 w-16 rounded-xl object-cover ring-1 ring-line transition-transform group-hover:scale-105" />{label ? <span className="underline-offset-4 group-hover:underline">{label}</span> : null}
          </button>
        ))}
      </div>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={title} wide>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {open ? <img src={`/api/v1/foto/${open}`} alt={title} className="max-h-[70dvh] w-full rounded-[24px] bg-mist object-contain" /> : null}
      </Sheet>
    </>
  );
}

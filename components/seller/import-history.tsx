"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { kg } from "@/lib/format";
import type { RecentImport } from "@/lib/import/save";
import { Ago, Tag } from "@/components/ui/bits";
import { ReasonSheet } from "@/components/ui/reason-sheet";
import { toast, toastError } from "@/components/ui/toast";

/** Impor yang sudah masuk. Yang keliru bisa dibatalkan selama barangnya masih utuh. */
export function ImportHistory({ items }: { items: RecentImport[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<RecentImport | null>(null);
  const submit = async (reason: string) => {
    try {
      await api(`/setoran/impor/${open!.id}/batal`, { method: "POST", json: { reason } });
      toast("Impor dibatalkan. Stoknya ikut disesuaikan.");
      setOpen(null);
      router.refresh();
    } catch (e) { toastError(e); }
  };
  return (
    <>
      <ul className="border-t border-line">
        {items.map((b) => (
          <li key={b.id} className="flex min-h-17 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-3">
            <span className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-mist", b.voided ? "text-slate" : "text-leaf")}><FileSpreadsheet className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1"><span className={cn("block truncate font-semibold", b.voided && "line-through")} title={b.label}>{b.label}</span><span className="num block truncate text-[14px] text-slate">{b.code}, <Ago at={b.at} /></span></span>
            {b.voided ? <Tag tone="merah">Batal</Tag> : <span className="num text-right"><b className="block">{kg(b.totalG)} kg</b><span className="text-[14px] text-slate">{b.rows.toLocaleString("id-ID")} baris</span></span>}
            {b.canVoid ? <button type="button" onClick={() => setOpen(b)} aria-label={`Batalkan impor ${b.label}`} className="-mr-2 min-h-11 px-3 font-semibold text-red underline-offset-4 hover:underline">Batalkan</button> : null}
          </li>
        ))}
      </ul>
      <ReasonSheet open={Boolean(open)} onClose={() => setOpen(null)} title="Batalkan impor?" picks={["Salah berkas", "Salah jenis", "Salah satuan"]} action="Batalkan impor" onSubmit={submit}>
        <p className="pb-4 text-slate">{open ? `${kg(open.totalG)} kg dari ${open.label} dikeluarkan dari stok. Berkasnya boleh dimasukkan lagi setelah diperbaiki.` : null}</p>
      </ReasonSheet>
    </>
  );
}

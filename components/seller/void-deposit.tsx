"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { ReasonSheet } from "@/components/ui/reason-sheet";
import { toast, toastError } from "@/components/ui/toast";

/** Membatalkan setoran nasabah, atau pembelian dari luar bila `purchase`. */
export function VoidDeposit({ id, purchase = false }: { id: string; purchase?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const what = purchase ? "pembelian" : "setoran";
  const submit = async (reason: string) => {
    try {
      await api(`/setoran/${id}/batal`, { method: "POST", json: { reason } });
      toast(purchase ? "Pembelian dibatalkan. Stoknya ikut disesuaikan." : "Setoran dibatalkan. Stok dan tabungan ikut disesuaikan.");
      setOpen(false);
      router.refresh();
    } catch (e) { toastError(e); }
  };
  return (
    <div className="tanpa-cetak">
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 px-4 font-semibold text-red underline-offset-4 hover:underline">Batalkan {what} ini</button>
      <ReasonSheet open={open} onClose={() => setOpen(false)} title={`Batalkan ${what}?`} picks={[purchase ? "Salah asal" : "Salah nasabah", "Salah jenis", "Salah berat"]} action={`Batalkan ${what}`} onSubmit={submit}>
        <p className="pb-4 text-slate">Catatannya tetap tersimpan dengan tanda dibatalkan.</p>
      </ReasonSheet>
    </div>
  );
}

"use client";

import { useActionState, useState } from "react";
import { cancelOrderByBuyerAction, type ActionState } from "@/app/(pasar)/actions";
import { Spinner } from "@/components/ui/button";

export function CancelOrder({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(cancelOrderByBuyerAction, { ok: false, message: null, error: null });
  if (state.ok) return <p className="rounded-2xl bg-concrete px-4 py-3 text-[15px]">{state.message}</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start rounded-pill px-5 py-3 text-[15px] text-bad ring-1 ring-bad/40 hover:bg-bad-bg">
        Batalkan pesanan
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3 rounded-3xl bg-bad-bg/60 p-5">
      <input type="hidden" name="code" value={code} />
      <label className="flex flex-col gap-1.5 text-[15px] font-medium">
        Alasan membatalkan
        <input name="reason" required maxLength={200} placeholder="Mis. kendaraan belum tersedia" className="h-12 rounded-xl bg-paper px-3 text-[16px] font-normal outline-none focus:ring-2 focus:ring-ink" />
      </label>
      {state.error ? <p className="text-[14px] text-bad">{state.error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="flex items-center gap-2 rounded-pill bg-bad px-5 py-3 font-medium text-paper disabled:opacity-60">
          {pending ? <Spinner /> : null} Ya, batalkan
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-pill px-5 py-3 ring-1 ring-ink">
          Tidak jadi
        </button>
      </div>
    </form>
  );
}

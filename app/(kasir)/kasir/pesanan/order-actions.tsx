"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, X } from "lucide-react";
import { Spinner } from "@/components/ui/button";
import { acceptOrderAction, openByPickupCodeAction, rejectOrderAction } from "../actions";

export function AcceptReject({ code }: { code: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Gagal");
      else router.refresh();
    });

  if (rejecting) {
    return (
      <form
        className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => rejectOrderAction(code, reason));
        }}
      >
        <label className="sr-only" htmlFor={`alasan-${code}`}>
          Alasan menolak
        </label>
        <input id={`alasan-${code}`} value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={200} placeholder="Alasan, mis. barang rusak kena hujan" className="h-12 min-w-0 rounded-2xl bg-concrete px-3 text-[15px] outline-none focus:ring-2 focus:ring-ink sm:w-72" />
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className="flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-pill bg-bad px-5 font-medium text-paper disabled:opacity-60">
            {pending ? <Spinner /> : null} Tolak pesanan
          </button>
          <button type="button" onClick={() => setRejecting(false)} className="h-12 cursor-pointer rounded-pill px-4 ring-1 ring-ink">
            Batal
          </button>
        </div>
        {error ? <p className="text-[13px] text-bad">{error}</p> : null}
      </form>
    );
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button type="button" onClick={() => setRejecting(true)} className="flex h-12 cursor-pointer items-center gap-2 rounded-pill px-5 text-[15px] ring-1 ring-line hover:bg-concrete">
          <X aria-hidden="true" className="h-4 w-4" /> Tolak
        </button>
        <button type="button" disabled={pending} onClick={() => act(() => acceptOrderAction(code))} className="flex h-12 cursor-pointer items-center gap-2 rounded-pill bg-ink px-6 text-[15px] font-semibold text-paper hover:bg-[#333] disabled:opacity-60">
          {pending ? <Spinner /> : <Check aria-hidden="true" className="h-4 w-4" />} Terima, siapkan barang
        </button>
      </div>
      {error ? <p className="text-[13px] text-bad">{error}</p> : null}
    </div>
  );
}

/** Pembeli datang: kasir mengetik 6 angka kode ambil dari ponsel pembeli. */
export function PickupCodeForm() {
  const [state, action, pending] = useActionState(openByPickupCodeAction, { error: null });
  return (
    <form action={action} className="flex flex-col gap-3 rounded-[28px] bg-ink p-5 text-paper">
      <label htmlFor="pin" className="flex items-center gap-2 text-[16px] font-medium">
        <KeyRound aria-hidden="true" className="h-4 w-4" /> Pembeli datang? Ketik kode ambil
      </label>
      <input
        id="pin"
        name="pin"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        required
        placeholder="000 000"
        className="num h-16 rounded-2xl bg-paper px-4 text-center text-[32px] font-semibold tracking-[0.2em] text-ink outline-none placeholder:text-mute focus:ring-4 focus:ring-paper/40"
      />
      {state.error ? (
        <p role="alert" className="text-[14px] text-[#f5b4ab]">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-pill bg-paper font-semibold text-ink hover:bg-concrete disabled:opacity-60">
        {pending ? <Spinner /> : null} Buka pesanan
      </button>
    </form>
  );
}

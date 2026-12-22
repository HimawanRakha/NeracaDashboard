"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Check, ShoppingCart } from "lucide-react";
import { addToCartAction, type ActionState } from "@/app/(pasar)/actions";
import { Spinner } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const initial: ActionState = { ok: false, message: null, error: null };

/** Tombol bulat "tambah ke keranjang" di samping harga kartu barang (hanya untuk pembeli). */
export function QuickAdd({ qr, label, inCart, className }: { qr: string; label: string; inCart: boolean; className?: string }) {
  const [state, action, pending] = useActionState(addToCartAction, initial);
  const base = "flex h-11 w-11 items-center justify-center rounded-[14px] transition-colors";
  if (inCart || state.ok) {
    return (
      <Link href="/keranjang" className={cn(base, "bg-mint text-forest ring-1 ring-leaf/30", className)} aria-label={`${label} sudah di keranjang, buka keranjang`}>
        <Check aria-hidden="true" className="h-5 w-5" />
      </Link>
    );
  }
  return (
    <form action={action} className={className}>
      <input type="hidden" name="qr" value={qr} />
      <button type="submit" disabled={pending} aria-busy={pending || undefined} className={cn(base, "cursor-pointer bg-forest text-lime hover:bg-leaf disabled:cursor-wait")} aria-label={`Masukkan ${label} ke keranjang`} title={state.error ?? undefined}>
        {pending ? <Spinner className="h-5 w-5" /> : <ShoppingCart aria-hidden="true" className="h-5 w-5" />}
      </button>
    </form>
  );
}

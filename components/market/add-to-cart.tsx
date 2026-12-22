"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Check, ShoppingCart } from "lucide-react";
import { addToCartAction, type ActionState } from "@/app/(pasar)/actions";
import { Spinner } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const initial: ActionState = { ok: false, message: null, error: null };

/**
 * Tombol keranjang. Tamu diarahkan ke halaman masuk; selain pembeli melihat penjelasan singkat.
 * `qrs` lebih dari satu = "masukkan semua".
 */
export function AddToCart({
  qrs,
  label = "Masukkan keranjang",
  role,
  inCart = false,
  returnTo,
  size = "lg",
  variant = "primary",
  compact = false,
}: {
  qrs: string[];
  label?: string;
  role: string | null;
  inCart?: boolean;
  returnTo: string;
  size?: "lg" | "md";
  variant?: "primary" | "secondary" | "lime";
  /** Teks pendek untuk bilah sempit di ponsel. */
  compact?: boolean;
}) {
  const [state, action, pending] = useActionState(addToCartAction, initial);
  const cls = cn(
    "flex cursor-pointer items-center justify-center gap-2 rounded-pill font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed",
    size === "lg" ? "h-14 px-8 text-[17px]" : "h-11 px-5 text-[15px]",
    variant === "primary"
      ? "bg-ink text-paper hover:bg-leaf disabled:bg-[#a9b6ae]"
      : variant === "lime"
        ? "bg-lime text-forest hover:bg-[#eef56a] disabled:bg-[#d6dcc0]"
        : "bg-paper text-ink ring-1 ring-ink hover:bg-concrete",
  );

  if (!role) {
    return (
      <Link href={`/login?callbackUrl=${encodeURIComponent(returnTo)}`} className={cls}>
        <ShoppingCart aria-hidden="true" className="h-5 w-5" /> {compact ? "Masuk untuk beli" : "Masuk untuk membeli"}
      </Link>
    );
  }
  if (role !== "BUYER") {
    return <p className="rounded-2xl bg-concrete px-4 py-3 text-[14px] text-graphite">Pembelian hanya untuk akun pengepul atau recycler.</p>;
  }
  const done = inCart || state.ok;
  return (
    <div className="flex flex-col gap-2">
      <form action={action} className="flex flex-wrap items-center gap-3">
        {qrs.map((q) => (
          <input key={q} type="hidden" name="qr" value={q} />
        ))}
        {done ? (
          <Link href="/keranjang" className={cn(cls, "bg-ok text-paper hover:bg-[#17603a]")}>
            <Check aria-hidden="true" className="h-5 w-5" /> {compact ? "Lihat keranjang" : `${state.message ?? "Ada di keranjang"}, lihat keranjang`}
          </Link>
        ) : (
          <button type="submit" disabled={pending} className={cls} aria-busy={pending || undefined}>
            {pending ? <Spinner className="h-5 w-5" /> : <ShoppingCart aria-hidden="true" className="h-5 w-5" />}
            {label}
          </button>
        )}
      </form>
      <p role="status" aria-live="polite" className="text-[14px] text-bad">
        {state.error}
      </p>
    </div>
  );
}

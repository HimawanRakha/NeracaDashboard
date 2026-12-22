"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Factory, HandCoins, Landmark, Recycle, ShieldCheck, ShoppingBag, Warehouse, type LucideIcon } from "lucide-react";
import { Spinner } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import type { QuickGroup, QuickIcon } from "@/lib/quick-login";
import { cn } from "@/lib/cn";
import { quickLoginAction } from "./actions";

const ICONS: Record<QuickIcon, LucideIcon> = {
  admin: ShieldCheck,
  bank: HandCoins,
  tps: Recycle,
  collector: Warehouse,
  recycler: Factory,
  gov: Landmark,
};

/** Tiga pintu peran utama. Urutan = urutan tampil. */
const DOORS: { group: QuickGroup; title: string; desc: string; icon: LucideIcon }[] = [
  { group: "TPS", title: "Petugas TPS & bank sampah", desc: "Timbang karung, pasang di toko, dan layani pesanan di kasir.", icon: Recycle },
  { group: "Pembeli", title: "Calon pembeli", desc: "Pengepul dan recycler: cari di peta, pesan, lalu ambil di TPS.", icon: ShoppingBag },
  { group: "Pemerintah", title: "Pemerintah daerah (DLH)", desc: "Pantau capaian pengurangan sampah dan unduh rekap SIPSN.", icon: Landmark },
];

export type QuickAccountView = { email: string; title: string; icon: QuickIcon; group: QuickGroup; subtitle: string; available: boolean };

/** Satu klik per peran. Tombol mengirim email akun saja; kata sandi tidak pernah ada di peramban. */
export function QuickLogin({ accounts, callbackUrl }: { accounts: QuickAccountView[]; callbackUrl?: string }) {
  const [state, action, pending] = useActionState(quickLoginAction, { error: null });
  const [chosen, setChosen] = useState<string | null>(null);
  const admin = accounts.find((a) => a.group === "Pengelola");

  const accountButton = (a: QuickAccountView, compact = false) => {
    const Icon = ICONS[a.icon];
    const busy = pending && chosen === a.email;
    return (
      <button
        key={a.email}
        type="submit"
        name="email"
        value={a.email}
        disabled={pending || !a.available}
        aria-busy={busy || undefined}
        onClick={() => setChosen(a.email)}
        className={cn(
          "group flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl bg-concrete px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-mint disabled:cursor-not-allowed disabled:opacity-60",
          compact && "min-h-0 bg-transparent px-2 py-1.5 hover:bg-concrete",
        )}
      >
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper text-leaf ring-1 ring-line transition-colors group-hover:bg-leaf group-hover:text-lime group-hover:ring-leaf", compact && "h-7 w-7 rounded-lg")}>
          {busy ? <Spinner className="h-4 w-4" /> : <Icon aria-hidden="true" className={compact ? "h-3.5 w-3.5" : "h-[18px] w-[18px]"} />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-snug">
          <span className={cn("font-medium", compact ? "text-[14px]" : "text-[15px]")}>{a.title}</span>
          {compact ? null : <span className="truncate text-[13px] text-graphite">{a.subtitle}</span>}
        </span>
        {compact ? null : <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-mute transition-transform group-hover:translate-x-0.5 group-hover:text-leaf" />}
      </button>
    );
  };

  return (
    <section aria-labelledby="quick-login-title" className="flex w-full max-w-xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="quick-login-title" className="text-lg font-semibold">
          Masuk sebagai
        </h2>
        <p className="text-[15px] text-graphite">Pilih peran Anda. Masuk cepat tanpa kata sandi hanya tersedia di lingkungan lab.</p>
      </div>
      {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
      <form action={action} className="flex flex-col gap-3">
        {callbackUrl ? <input type="hidden" name="callbackUrl" value={callbackUrl} /> : null}
        {DOORS.map((d) => {
          const list = accounts.filter((a) => a.group === d.group);
          if (!list.length) return null;
          return (
            <fieldset key={d.group} className="card flex flex-col gap-3 p-4 sm:p-5">
              <legend className="sr-only">{d.title}</legend>
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-leaf text-lime">
                  <d.icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-[16px] font-semibold">{d.title}</p>
                  <p className="text-[14px] leading-snug text-graphite">{d.desc}</p>
                </div>
              </div>
              <div className={cn("grid gap-2", list.length > 1 && "sm:grid-cols-2")}>{list.map((a) => accountButton(a))}</div>
            </fieldset>
          );
        })}
        {admin ? (
          <div className="flex items-center gap-2 pl-1 text-[13px] text-graphite">
            <span>Pengelola sistem:</span>
            {accountButton(admin, true)}
          </div>
        ) : null}
      </form>
    </section>
  );
}

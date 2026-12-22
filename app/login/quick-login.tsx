"use client";

import { useActionState, useState } from "react";
import { Factory, HandCoins, Recycle, ShieldCheck, Warehouse, type LucideIcon } from "lucide-react";
import { Spinner } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import type { QuickIcon } from "@/lib/quick-login";
import { quickLoginAction } from "./actions";

const ICONS: Record<QuickIcon, LucideIcon> = {
  admin: ShieldCheck,
  bank: HandCoins,
  tps: Recycle,
  collector: Warehouse,
  recycler: Factory,
};

const GROUPS = [
  { key: "Pembeli", label: "Pembeli: cari dan pesan barang" },
  { key: "Penjual", label: "Penjual: timbang dan layani di kasir" },
  { key: "Pengelola", label: "Pengelola" },
];

export type QuickAccountView = { email: string; title: string; icon: QuickIcon; group: string; subtitle: string; available: boolean };

/** Satu klik per peran. Tombol mengirim email akun saja; kata sandi tidak pernah ada di peramban. */
export function QuickLogin({ accounts, callbackUrl }: { accounts: QuickAccountView[]; callbackUrl?: string }) {
  const [state, action, pending] = useActionState(quickLoginAction, { error: null });
  const [chosen, setChosen] = useState<string | null>(null);

  return (
    <section aria-labelledby="quick-login-title" className="flex max-w-xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="quick-login-title" className="text-lg font-semibold">
          Masuk cepat
        </h2>
        <p className="text-[15px] text-graphite">Pilih peran untuk mencoba. Hanya tersedia di lingkungan lab.</p>
      </div>
      {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
      <form action={action} className="flex flex-col gap-4">
        {callbackUrl ? <input type="hidden" name="callbackUrl" value={callbackUrl} /> : null}
        {GROUPS.map((g) => {
          const list = accounts.filter((a) => a.group === g.key);
          if (!list.length) return null;
          return (
            <fieldset key={g.key} className="flex flex-col gap-2">
              <legend className="mb-2 text-[14px] text-graphite">{g.label}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {list.map((a) => {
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
                      className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl bg-concrete px-4 py-3 text-left transition-colors duration-150 hover:bg-concrete-2 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-paper">
                        {busy ? <Spinner className="h-5 w-5" /> : <Icon aria-hidden="true" className="h-5 w-5" />}
                      </span>
                      <span className="flex min-w-0 flex-col leading-snug">
                        <span className="text-[15px] font-medium">{a.title}</span>
                        <span className="truncate text-[13px] text-graphite">{a.subtitle}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </form>
    </section>
  );
}

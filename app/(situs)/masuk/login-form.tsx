"use client";

import { useActionState, useState } from "react";
import { Building2, Eye, EyeOff, Factory, Landmark, Recycle, ShieldCheck, Warehouse } from "lucide-react";
import type { QuickAccount } from "@/lib/quick-login";
import { Note } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { loginAction, quickLoginAction } from "./actions";

const ICONS = [Recycle, Building2, Warehouse, Factory, Landmark, ShieldCheck];

export function LoginForm({ to, quick }: { to: string; quick: QuickAccount[] }) {
  const [state, action, busy] = useActionState(loginAction, { error: null });
  const [q, quickAction, quickBusy] = useActionState(quickLoginAction, { error: null });
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-9">
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="ke" value={to} />
        {state.error ? <Note kind="galat">{state.error}</Note> : null}
        <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="username" inputMode="email" required />}</Field>
        <Field label="Kata sandi">
          {(p) => (
            <span className="relative block">
              <Input {...p} name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="pr-13" />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Sembunyikan kata sandi" : "Lihat kata sandi"} className="absolute top-1 right-1 grid size-11 place-items-center rounded-full text-slate hover:text-ink">{show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}</button>
            </span>
          )}
        </Field>
        <Button type="submit" size="l" busy={busy} arrow className="mt-1">Masuk</Button>
      </form>
      {quick.length ? (
        <form action={quickAction}>
          <input type="hidden" name="ke" value={to} />
          <p className="pb-3 text-[15px] font-semibold">Coba dengan akun contoh</p>
          {q.error ? <Note kind="galat" className="mb-3">{q.error}</Note> : null}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {quick.map((a, i) => {
              const Icon = ICONS[i] ?? Recycle;
              return (
                <button key={a.email} type="submit" name="email" value={a.email} disabled={quickBusy} className="flex flex-col items-start gap-2.5 rounded-[22px] bg-mist p-4 text-left transition-colors hover:bg-lime-soft disabled:opacity-50">
                  <span className="grid size-10 place-items-center rounded-full bg-white text-leaf shadow-soft"><Icon className="size-5" aria-hidden /></span>
                  <span><b className="block text-[15px] leading-tight font-semibold">{a.title}</b><span className="text-[13.5px] text-slate">{a.hint}</span></span>
                </button>
              );
            })}
          </div>
        </form>
      ) : null}
    </div>
  );
}

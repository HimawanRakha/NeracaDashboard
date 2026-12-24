"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { QrCode } from "lucide-react";
import { normalizeResi } from "@/lib/resi";
import { Button } from "@/components/ui/button";

export function TraceBox({ autoFocus, example }: { autoFocus?: boolean; example?: string }) {
  const router = useRouter();
  const [v, setV] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="w-full max-w-[480px]"
      onSubmit={(e) => {
        e.preventDefault();
        const code = normalizeResi(v);
        if (!code) return setErr("Kode resi berisi CS- lalu 8 huruf atau angka.");
        router.push(`/lacak/${code}`);
      }}
    >
      <div className="flex items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-lift ring-1 ring-line focus-within:ring-2 focus-within:ring-leaf">
        <QrCode className="size-5 shrink-0 text-slate" aria-hidden />
        <input value={v} onChange={(e) => { setV(e.target.value.toUpperCase()); setErr(null); }} autoFocus={autoFocus} aria-label="Kode resi" aria-invalid={err ? true : undefined} placeholder="CS-" autoComplete="off" spellCheck={false} className="num h-11 min-w-0 flex-1 bg-transparent text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-slate/70" />
        <Button type="submit" arrow>Lacak</Button>
      </div>
      {err ? <p role="alert" className="pt-2 pl-5 text-[14px] text-red">{err}</p> : example ? <p className="flex items-center pl-5 text-[14px] text-slate">Contoh<button type="button" className="num min-h-11 px-2 font-semibold text-leaf underline underline-offset-4" onClick={() => router.push(`/lacak/${example}`)}>{example}</button></p> : null}
    </form>
  );
}

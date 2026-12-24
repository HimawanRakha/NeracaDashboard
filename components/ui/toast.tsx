"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { cn } from "@/lib/cn";

type Toast = { id: number; text: string; kind: "ok" | "galat"; href?: string; link?: string };
const EVENT = "cs-toast";

export function toast(text: string, opts: Partial<Pick<Toast, "kind" | "href" | "link">> = {}) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { id: Date.now() + Math.random(), text, kind: "ok", ...opts } }));
}
export const toastError = (e: unknown) => toast(e instanceof Error ? e.message : "Ada yang gagal. Coba lagi.", { kind: "galat" });

export function Toaster() {
  const [list, setList] = useState<Toast[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const t = (e as CustomEvent<Toast>).detail;
      setList((l) => [...l.slice(-2), t]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.kind === "galat" ? 8000 : 5000);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[max(5.5rem,env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-8">
      {list.map((t) => (
        <div key={t.id} role={t.kind === "galat" ? "alert" : "status"} className="pointer-events-auto flex max-w-[520px] animate-lembar items-center gap-3 rounded-3xl bg-ink py-2.5 pr-2.5 pl-4 text-[15px] text-white shadow-lift">
          {t.kind === "ok" ? <CircleCheck className="size-5 shrink-0 text-lime" aria-hidden /> : <CircleAlert className="size-5 shrink-0 text-[#ffb4a8]" aria-hidden />}
          <span className="min-w-0 flex-1 py-1">{t.text}</span>
          {t.href ? <Link href={t.href} className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 font-semibold hover:bg-white/25">{t.link ?? "Lihat"}</Link> : null}
          <button type="button" aria-label="Tutup pesan" onClick={() => setList((l) => l.filter((x) => x.id !== t.id))} className={cn("grid size-9 shrink-0 place-items-center rounded-full hover:bg-white/10")}><X className="size-4" aria-hidden /></button>
        </div>
      ))}
    </div>
  );
}

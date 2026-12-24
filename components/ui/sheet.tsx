"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/** Dialog bawaan peramban: fokus terkunci, Esc menutup. Di HP tampil sebagai lembar dari bawah. */
export function Sheet({ open, onClose, title, children, footer, wide, bare }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean; bare?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} className={cn("m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-[28px] bg-white p-0 text-ink shadow-lift open:flex open:animate-lembar open:flex-col sm:m-auto sm:rounded-[28px]", wide ? "sm:max-w-[760px]" : "sm:max-w-[520px]")}>
      {open ? (
        <>
          <div className={cn("flex items-center justify-between gap-4 px-5 pt-5 pb-3 sm:px-7 sm:pt-6", bare && "sr-only")}>
            <h2 id={id} className="judul-3">{title}</h2>
            <button type="button" aria-label="Tutup" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full bg-mist hover:bg-ghost"><X className="size-5" aria-hidden /></button>
          </div>
          <div className={cn("min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-7", bare && "px-0 pb-0 sm:px-0")}>{children}</div>
          {footer ? <div className="flex gap-3 border-t border-line px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-7">{footer}</div> : null}
        </>
      ) : null}
    </dialog>
  );
}

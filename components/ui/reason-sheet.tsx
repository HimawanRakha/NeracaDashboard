"use client";

import { useEffect, useState } from "react";
import { Button } from "./button";
import { Field, Textarea } from "./field";
import { Sheet } from "./sheet";

/** Meminta alasan singkat sebelum tindakan yang membatalkan sesuatu. */
export function ReasonSheet({ open, onClose, title, picks, action, onSubmit, children }: { open: boolean; onClose: () => void; title: string; picks: string[]; action: string; onSubmit: (reason: string) => Promise<void>; children?: React.ReactNode }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setText(""); }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title={title} footer={<Button size="l" variant="bahaya" className="flex-1" busy={busy} disabled={text.trim().length < 3} onClick={async () => { setBusy(true); try { await onSubmit(text.trim()); } finally { setBusy(false); } }}>{action}</Button>}>
      {children}
      <div className="flex flex-wrap gap-2 pb-5">{picks.map((p) => <button key={p} type="button" aria-pressed={text === p} onClick={() => setText(p)} className="h-11 rounded-full bg-mist px-4.5 text-[15px] font-semibold hover:bg-ghost aria-pressed:bg-ink aria-pressed:text-white">{p}</button>)}</div>
      <Field label="Alasan">{(p) => <Textarea {...p} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} rows={2} />}</Field>
    </Sheet>
  );
}

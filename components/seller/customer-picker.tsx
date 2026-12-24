"use client";

import { useEffect, useRef, useState } from "react";
import { Search, UserPlus, UserX, X } from "lucide-react";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { rupiah } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";

export type PickedCustomer = { id: string; number: number; name: string; savingsRp: number };
type Row = PickedCustomer & { phone: string | null };
export const initialsOf = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export function Avatar({ name, className }: { name: string; className?: string }) {
  return <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-lime text-[14.5px] font-bold text-ink", className)}>{initialsOf(name)}</span>;
}

/** Mencari nasabah lewat nama atau nomor buku. Tanpa nama juga boleh, dibayar tunai. */
export function CustomerPicker({ value, onChange }: { value: PickedCustomer | "TANPA_NAMA" | null; onChange: (v: PickedCustomer | "TANPA_NAMA" | null) => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [adding, setAdding] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    if (value) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      try { const r = await api<{ items: Row[] }>(`/nasabah?q=${encodeURIComponent(q)}`); if (n === seq.current) setRows(r.items); } catch (e) { if (n === seq.current) { setRows([]); toastError(e); } }
    }, q ? 180 : 0);
    return () => clearTimeout(t);
  }, [q, value]);

  if (value) {
    const anon = value === "TANPA_NAMA";
    return (
      <div className="flex items-center gap-3.5 rounded-[24px] bg-mist p-3 pr-3.5">
        {anon ? <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-slate"><UserX className="size-5" aria-hidden /></span> : <Avatar name={value.name} />}
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{anon ? "Tanpa nama" : value.name}</p><p className="num truncate text-[14px] text-slate">{anon ? "Dibayar tunai" : `No. ${value.number}, tabungan ${rupiah(value.savingsRp)}`}</p></div>
        <Button size="s" variant="putih" className="h-11" onClick={() => { onChange(null); setQ(""); }}>Ganti</Button>
      </div>
    );
  }
  const list = (rows ?? []).slice(0, 6);
  return (
    <div>
      <div className="flex items-center gap-2 rounded-full bg-mist pr-1.5 pl-5 ring-2 ring-transparent ring-inset focus-within:bg-white focus-within:ring-leaf">
        <Search className="size-5 shrink-0 text-slate" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari nasabah" placeholder="Nama atau nomor nasabah" autoComplete="off" enterKeyHint="search" onKeyDown={(e) => { if (e.key === "Enter" && list[0]) { e.preventDefault(); onChange(list[0]); } }} className="h-14 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-slate/80" />
        {q ? <button type="button" aria-label="Hapus pencarian" onClick={() => setQ("")} className="grid size-11 place-items-center rounded-full hover:bg-ghost"><X className="size-4.5" aria-hidden /></button> : null}
      </div>
      <ul className="tanpa-bilah -mx-5 flex gap-2 overflow-x-auto px-5 pt-3 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Nasabah">
        {list.map((c) => <li key={c.id}><button type="button" onClick={() => onChange({ id: c.id, number: c.number, name: c.name, savingsRp: c.savingsRp })} className="flex h-12 items-center gap-2.5 rounded-full bg-white pr-4.5 pl-1.5 text-[15px] font-semibold whitespace-nowrap ring-1 ring-line-strong transition-colors ring-inset hover:bg-lime-soft"><Avatar name={c.name} className="size-9 bg-lime-soft text-[12.5px]" />{c.name}<span className="num font-medium text-slate">{c.number}</span></button></li>)}
        {rows && !list.length ? <li className="flex h-12 items-center pr-2 text-[15px] text-slate">Tidak ketemu.</li> : null}
        <li><button type="button" onClick={() => setAdding(true)} className="flex h-12 items-center gap-2 rounded-full bg-mint px-4.5 text-[15px] font-semibold whitespace-nowrap text-leaf-deep hover:bg-lime-soft"><UserPlus className="size-4.5" aria-hidden />Nasabah baru</button></li>
        <li><button type="button" onClick={() => onChange("TANPA_NAMA")} className="h-12 rounded-full bg-mist px-4.5 text-[15px] font-semibold whitespace-nowrap hover:bg-ghost">Tanpa nama</button></li>
      </ul>
      <NewCustomer open={adding} initial={/^\d+$/.test(q) ? "" : q} onClose={() => setAdding(false)} onDone={(c) => { setAdding(false); onChange(c); }} />
    </div>
  );
}

export function NewCustomer({ open, initial = "", onClose, onDone }: { open: boolean; initial?: string; onClose: () => void; onDone: (c: PickedCustomer) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setName(initial); setPhone(""); } }, [open, initial]);
  const save = async () => {
    setBusy(true);
    try { const c = await api<PickedCustomer>("/nasabah", { method: "POST", json: { name, phone } }); toast(`${c.name} jadi nasabah nomor ${c.number}`); onDone(c); } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Nasabah baru" footer={<Button size="l" className="flex-1" busy={busy} disabled={name.trim().length < 2} onClick={save}>Simpan nasabah</Button>}>
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) void save(); }} className="flex flex-col gap-5">
        <Field label="Nama">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="off" maxLength={80} />}</Field>
        <Field label="Nomor HP" optional hint="Hanya dilihat lembaga Anda.">{(p) => <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="off" maxLength={20} />}</Field>
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}

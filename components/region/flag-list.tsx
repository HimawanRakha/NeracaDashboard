"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, CircleCheck, Eye, MessageSquareWarning, PackageMinus, Scale, type LucideIcon } from "lucide-react";
import { Ago, Empty, Tag } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Field, Segments, Textarea } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { gapText } from "@/lib/format";
import { FLAG_LABEL } from "@/lib/labels";
import { material } from "@/lib/materials";

export type FlagRow = { id: string; kind: string; status: string; message: string; valueBp: number | null; limitBp: number | null; note: string | null; createdAt: Date; handledAt: Date | null; unit: { name: string; code: string; district: string }; resi: string | null; code: string | null };
const ICON: Record<string, LucideIcon> = { SELISIH_BERAT: Scale, OPNAME_BESAR: PackageMinus, KELUHAN_MUTU: MessageSquareWarning };
type Tab = "BARU" | "DITINJAU" | "SELESAI";

/** Peringatan yang perlu dicek dinas. Setiap tindak lanjut tersimpan dengan nama dan waktunya. */
export function FlagList({ flags }: { flags: FlagRow[] }) {
  const router = useRouter();
  const count = (s: Tab) => flags.filter((f) => f.status === s).length;
  const [tab, setTab] = useState<Tab>(count("BARU") ? "BARU" : count("DITINJAU") ? "DITINJAU" : "SELESAI");
  const [open, setOpen] = useState<FlagRow | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [n, setN] = useState(12);
  const list = flags.filter((f) => f.status === tab);
  const send = async (status: "DITINJAU" | "SELESAI") => {
    setBusy(status);
    try {
      await api(`/peringatan/${open!.id}`, { method: "POST", json: { status, note: note.trim() || null } });
      toast(status === "SELESAI" ? "Peringatan selesai" : "Ditandai sedang ditinjau");
      setOpen(null);
      router.refresh();
    } catch (e) { toastError(e); } finally { setBusy(null); }
  };
  return (
    <>
      <Segments label="Status peringatan" value={tab} onChange={(t) => { setTab(t); setN(12); }} options={([["BARU", "Baru"], ["DITINJAU", "Ditinjau"], ["SELESAI", "Selesai"]] as const).map(([value, l]) => ({ value, label: `${l} (${count(value)})` }))} className="pb-5" />
      {list.length ? (
        <ul className="border-t border-line">
          {list.slice(0, n).map((f) => {
            const Icon = ICON[f.kind] ?? Scale;
            return (
              <li key={f.id} className="border-b border-line">
                <button type="button" onClick={() => { setOpen(f); setNote(f.note ?? ""); }} className="group -mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-[24px] px-3 py-3.5 text-left transition-colors hover:bg-mist md:grid-cols-[44px_minmax(0,1.2fr)_minmax(0,1fr)_100px_120px]">
                  <span className={`grid size-11 place-items-center rounded-full ${f.status === "SELESAI" ? "bg-mist text-slate" : f.status === "BARU" ? "bg-red-soft text-red" : "bg-amber-soft text-amber"}`}><Icon className="size-5" aria-hidden /></span>
                  <span className="min-w-0"><span className="block truncate font-semibold">{f.unit.name}</span><span className="block truncate text-[14.5px] text-slate">{FLAG_LABEL[f.kind]}{f.code ? `, ${material(f.code).short}` : ""}</span></span>
                  <span className="hidden truncate text-[14.5px] text-slate md:block">{f.status === "SELESAI" ? f.note : f.resi ? <span className="num">{f.resi}</span> : f.message}</span>
                  <span className="num text-right">{f.valueBp != null ? <b className={f.status === "SELESAI" ? "text-slate" : "text-red"}>{gapText(f.valueBp)}</b> : <span className="text-[14.5px] text-slate">{f.kind === "KELUHAN_MUTU" ? "Mutu" : ""}</span>}</span>
                  <span className="hidden text-right text-[14.5px] text-slate md:block"><Ago at={f.createdAt} /></span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <Empty icon={CircleCheck} title={tab === "BARU" ? "Tidak ada peringatan baru" : "Kosong"} />}
      {list.length > n ? <Button variant="halus" className="mt-5" onClick={() => setN(n + 20)}>Tampilkan lagi ({list.length - n})</Button> : null}

      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} title={open ? FLAG_LABEL[open.kind] : ""} footer={open && open.status !== "SELESAI" ? <>{open.status === "BARU" ? <Button variant="garis" size="l" className="flex-1" icon={Eye} busy={busy === "DITINJAU"} onClick={() => send("DITINJAU")}>Tinjau</Button> : null}<Button size="l" className="flex-1" icon={Check} busy={busy === "SELESAI"} disabled={note.trim().length < 3} onClick={() => send("SELESAI")}>Selesai</Button></> : null}>
        {open ? (
          <div className="flex flex-col gap-5">
            <div><p className="text-[19px] font-semibold tracking-[-0.02em]">{open.unit.name}</p><p className="text-slate">{open.unit.district}, <Ago at={open.createdAt} /></p></div>
            <p className="rounded-[20px] bg-mist px-5 py-4">{open.message}{open.limitBp != null ? <span className="num block pt-1 text-[14.5px] text-slate">Batas wajar {gapText(open.limitBp).replace("+", "")}</span> : null}</p>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold text-leaf">{open.resi ? <Link href={`/lacak/${open.resi}`} className="flex min-h-11 items-center underline-offset-4 hover:underline">Buka resi {open.resi}</Link> : null}<Link href={`/pemasok/${open.unit.code}`} className="flex min-h-11 items-center underline-offset-4 hover:underline">Profil pemasok</Link></div>
            {open.status === "SELESAI" ? <p className="flex items-start gap-2.5"><Tag tone="hijau" icon={CircleCheck}>Selesai</Tag><span>{open.note}</span></p> : (
              <div>
                <div className="flex flex-wrap gap-2 pb-4">{["Sudah dikonfirmasi ke pemasok", "Timbangan dikalibrasi ulang", "Salah catat, sudah dikoreksi"].map((p) => <button key={p} type="button" aria-pressed={note === p} onClick={() => setNote(p)} className="h-11 rounded-full bg-mist px-4.5 text-[15px] font-semibold hover:bg-ghost aria-pressed:bg-ink aria-pressed:text-white">{p}</button>)}</div>
                <Field label="Hasil tindak lanjut">{(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} />}</Field>
              </div>
            )}
          </div>
        ) : null}
      </Sheet>
    </>
  );
}

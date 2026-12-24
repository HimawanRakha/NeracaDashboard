"use client";

import { useState } from "react";
import { ChevronDown, Link2Off, ShieldCheck } from "lucide-react";
import { Note } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import type { AuditRow } from "@/lib/audit-list";
import { dateTime } from "@/lib/format";

/** Menghitung ulang seluruh rantai; satu baris yang diubah diam-diam akan membuatnya putus. */
export function ChainCheck() {
  const [r, setR] = useState<{ ok: boolean; count: number; brokenAtId?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3 pb-8">
      <Button icon={ShieldCheck} busy={busy} onClick={async () => { setBusy(true); try { setR(await api("/audit", { method: "POST" })); } catch (e) { toastError(e); } finally { setBusy(false); } }}>Periksa keutuhan</Button>
      {r ? <Note kind={r.ok ? "ok" : "galat"} className="items-center">{r.ok ? <span className="num"><b>{r.count.toLocaleString("id-ID")} jejak utuh.</b> Tidak ada yang diubah atau dihapus.</span> : <span className="flex items-center gap-2"><Link2Off className="size-4.5" aria-hidden />Rantai putus di jejak {r.brokenAtId}</span>}</Note> : <span className="text-[15px] text-slate">Setiap jejak terkunci pada jejak sebelumnya</span>}
    </div>
  );
}

const text = (v: unknown): string => (v === null || v === undefined || v === "" ? "–" : typeof v === "object" ? (Array.isArray(v) ? v.map(text).join("; ") : Object.entries(v as object).map(([k, x]) => `${k} ${text(x)}`).join(", ")) : typeof v === "number" ? v.toLocaleString("id-ID") : String(v));

export function AuditRows({ rows }: { rows: AuditRow[] }) {
  return (
    <ul className="border-t border-line">
      {rows.map((r) => {
        const keys = [...new Set([...Object.keys(r.before ?? {}), ...Object.keys(r.after ?? {})])];
        return (
          <li key={r.id} className="border-b border-line">
            <details className="group">
              <summary className="-mx-3 grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_20px] items-center gap-x-4 rounded-[20px] px-3 py-3 transition-colors hover:bg-mist md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_170px_20px] [&::-webkit-details-marker]:hidden">
                <span className="font-semibold">{r.label}</span>
                <span className="truncate text-[15px] text-slate max-md:row-start-2">{r.by}{r.unit && !r.by.includes(r.unit) ? `, ${r.unit}` : ""}</span>
                <span className="num text-[14.5px] text-slate max-md:row-start-3 md:text-right">{dateTime(r.at)}</span>
                <ChevronDown className="size-5 text-slate transition-transform group-open:rotate-180 max-md:col-start-2 max-md:row-start-1" aria-hidden />
              </summary>
              <div className="overflow-x-auto pt-1 pb-5">
                {keys.length ? <table className="num w-full min-w-[480px] text-[14.5px]"><thead><tr className="text-left text-slate"><th className="py-1.5 pr-4 font-normal">Data</th><th className="py-1.5 pr-4 font-normal">Sebelum</th><th className="py-1.5 font-normal">Sesudah</th></tr></thead><tbody>{keys.map((k) => <tr key={k} className="align-top"><td className="border-t border-line py-1.5 pr-4 font-medium">{k}</td><td className="border-t border-line py-1.5 pr-4 break-words text-slate">{text(r.before?.[k])}</td><td className="border-t border-line py-1.5 break-words">{text(r.after?.[k])}</td></tr>)}</tbody></table> : null}
                <p className="num pt-2.5 text-[13.5px] text-slate">Jejak {r.id}, sidik {r.hash}, objek {r.objectId}</p>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

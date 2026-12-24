"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, MapPin, QrCode, Search } from "lucide-react";
import { api } from "@/lib/api-client";
import { MATERIALS } from "@/lib/materials";
import { UNIT_TYPE_LABEL } from "@/lib/labels";
import { MaterialImage } from "@/components/ui/bits";
import { Sheet } from "@/components/ui/sheet";

type Hits = { materials: { code: string; slug: string; name: string }[]; units: { code: string; name: string; district: string; type: string }[]; resi: { code: string } | null };

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hits | null>(null);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setQ(""); setHits(null); setTimeout(() => input.current?.focus(), 30); } }, [open]);
  useEffect(() => {
    if (!q.trim()) return setHits(null);
    let alive = true;
    const t = setTimeout(() => api<Hits>(`/cari?q=${encodeURIComponent(q.trim())}`).then((h) => alive && setHits(h)).catch(() => alive && setHits({ materials: [], units: [], resi: null })), 180);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  const first = hits?.resi ? `/lacak/${hits.resi.code}` : hits?.materials[0] ? `/pasar?jenis=${hits.materials[0].slug}` : hits?.units[0] ? `/pemasok/${hits.units[0].code}` : null;
  const row = "flex min-h-14 items-center gap-4 rounded-2xl px-3 py-2 transition-colors hover:bg-mist";
  const list = hits ? hits.materials : q.trim() ? [] : MATERIALS;
  return (
    <Sheet open={open} onClose={onClose} title="Cari" bare>
      <form className="flex items-center gap-3 border-b border-line px-5" onSubmit={(e) => { e.preventDefault(); if (first) { router.push(first); onClose(); } }}>
        <Search className="size-5 text-slate" aria-hidden />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari jenis, pemasok, atau kode resi" placeholder="Jenis, pemasok, atau kode resi" className="h-16 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-slate/70" />
        <button type="button" onClick={onClose} className="h-9 rounded-full bg-mist px-3 text-[13px] font-semibold">Tutup</button>
      </form>
      <div className="max-h-[60dvh] overflow-y-auto p-3" onClick={(e) => (e.target as HTMLElement).closest("a") && onClose()}>
        {hits?.resi ? <Link href={`/lacak/${hits.resi.code}`} className={row}><span className="grid size-11 place-items-center rounded-full bg-mint text-leaf"><QrCode className="size-5" aria-hidden /></span><span className="flex-1 font-semibold">Resi {hits.resi.code}</span><ArrowRight className="size-4" aria-hidden /></Link> : null}
        {list.map((m) => <Link key={m.code} href={`/pasar?jenis=${m.slug}`} className={row}><span className="size-11"><MaterialImage code={m.code} sizes="44px" /></span><span className="flex-1 font-semibold">{m.name}</span><ArrowRight className="size-4 text-slate" aria-hidden /></Link>)}
        {hits?.units.map((u) => <Link key={u.code} href={`/pemasok/${u.code}`} className={row}><span className="grid size-11 place-items-center rounded-full bg-mist text-pine"><MapPin className="size-5" aria-hidden /></span><span className="flex-1"><b className="block font-semibold">{u.name}</b><span className="text-[14px] text-slate">{UNIT_TYPE_LABEL[u.type]}, {u.district}</span></span></Link>)}
        {hits && !hits.resi && !hits.materials.length && !hits.units.length ? <p className="px-3 py-8 text-center text-slate">Tidak ada yang cocok. Coba “botol”, “Rungkut”, atau kode di stiker resi.</p> : null}
      </div>
    </Sheet>
  );
}

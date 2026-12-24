"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { ChevronDown, MapPin, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { MATERIALS } from "@/lib/materials";
import { PERIODS, REGION_COOKIE, regionSearch, type RegionQuery } from "@/lib/region-query";
import { MaterialImage } from "@/components/ui/bits";
import { Segments } from "@/components/ui/field";

/** Memindahkan saringan ke alamat halaman dan mengingatnya untuk menu lain. */
export function useRegionNav(q: RegionQuery) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const go = (p: Partial<RegionQuery>) => {
    const s = regionSearch({ ...q, ...p });
    document.cookie = `${REGION_COOKIE}=${encodeURIComponent(s)}; path=/; max-age=2592000; samesite=lax`;
    start(() => router.push(`${path}?${s}`, { scroll: false }));
  };
  return { go, pending };
}

/** Satu baris saringan untuk semua halaman daerah: periode, kecamatan, jenis. */
export function FilterBar({ q, options, hidePeriod }: { q: RegionQuery; options: string[]; hidePeriod?: boolean }) {
  const { go, pending } = useRegionNav(q);
  return (
    <div className="tanpa-cetak flex flex-wrap items-center gap-2.5 pb-9" aria-busy={pending}>
      {pending ? <span aria-hidden className="fixed inset-x-0 top-0 z-50 h-1 animate-pulse bg-lime" /> : null}
      {hidePeriod ? null : <Segments label="Periode" value={q.bulan} onChange={(bulan) => go({ bulan })} options={PERIODS.map(([value, label]) => ({ value, label }))} className="[&_label]:h-11" />}
      <span className={cn("relative inline-flex h-13 items-center rounded-full transition-colors has-focus-visible:outline-3 has-focus-visible:outline-brand/50", q.kecamatan ? "bg-ink text-white" : "bg-mist hover:bg-ghost")}>
        <MapPin className="pointer-events-none absolute left-4.5 size-4.5" aria-hidden />
        <select aria-label="Kecamatan" value={q.kecamatan} onChange={(e) => go({ kecamatan: e.target.value })} className="h-full cursor-pointer appearance-none rounded-full bg-transparent pr-11 pl-11 text-[15px] font-semibold outline-none [&>option]:text-ink">
          <option value="">Semua kecamatan</option>
          {[...new Set([...options, ...(q.kecamatan ? [q.kecamatan] : [])])].sort().map((d) => <option key={d}>{d}</option>)}
        </select>
        {q.kecamatan ? <button type="button" aria-label="Semua kecamatan" onClick={() => go({ kecamatan: "" })} className="absolute right-1.5 grid size-10 place-items-center rounded-full hover:bg-white/15"><X className="size-4.5" aria-hidden /></button> : <ChevronDown className="pointer-events-none absolute right-4 size-4.5 text-slate" aria-hidden />}
      </span>
      <fieldset className="min-w-0 max-md:-mx-5 max-md:w-[calc(100%+2.5rem)] md:max-w-full">
        <legend className="sr-only">Jenis material</legend>
        <div className="tanpa-bilah flex gap-1.5 overflow-x-auto px-5 py-0.5 md:px-0">
          <label className={cn("flex h-13 shrink-0 items-center rounded-full px-5 text-[15px] font-semibold has-focus-visible:outline-3 has-focus-visible:outline-brand/50", !q.jenis ? "bg-ink text-white" : "bg-mist hover:bg-ghost")}><input type="radio" name="jenis-daerah" className="sr-only" checked={!q.jenis} onChange={() => go({ jenis: "" })} />Semua</label>
          {MATERIALS.map((m) => (
            <label key={m.code} title={m.name} className={cn("grid h-13 w-16 shrink-0 place-items-center rounded-full p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-brand/50", q.jenis === m.slug ? "bg-lime ring-2 ring-lime-deep ring-inset" : "bg-mist hover:bg-ghost")}>
              <input type="radio" name="jenis-daerah" className="sr-only" aria-label={m.name} checked={q.jenis === m.slug} onChange={() => go({ jenis: m.slug })} /><MaterialImage code={m.code} sizes="60px" />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

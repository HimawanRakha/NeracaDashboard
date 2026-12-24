"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, PackageOpen, Plus, Route } from "lucide-react";
import { cn } from "@/lib/cn";
import { kmText, rupiah, tonOrKg } from "@/lib/format";
import { district as findDistrict, DISTRICTS, roadKm } from "@/lib/geo";
import type { Offer } from "@/lib/market";
import { material, MATERIALS, materialBySlug, type MaterialCode } from "@/lib/materials";
import { UNIT_TYPE_LABEL } from "@/lib/labels";
import { Empty, MaterialImage, MoistureTag, ScoreRing, TierTag, VerifiedMark } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Segments, Select } from "@/components/ui/field";
import { AddToCart, type Viewer } from "./add-to-cart";

const PinMap = dynamic(() => import("@/components/map/pin-map").then((m) => m.PinMap), { ssr: false, loading: () => <div className="h-[560px] animate-pulse rounded-[28px] bg-mist" /> });

type Sort = "dekat" | "murah" | "banyak" | "andal";
const TIERS = { "": 0, CAMPUR: 1, CUKUP: 2, BERSIH: 3 } as const;
const PAGE = 14;

/** Pasar stok per jenis per pemasok: saring dengan gambar, lihat sebagai daftar atau peta. */
export function MarketBrowser({ offers, viewer, initial, recommendHref = "/rekomendasi" }: { offers: Offer[]; viewer: Viewer; initial: { jenis?: string; dekat?: string; urut?: string }; recommendHref?: string }) {
  const [code, setCode] = useState<MaterialCode | null>(materialBySlug(initial.jenis)?.code ?? null);
  const [near, setNear] = useState(findDistrict(initial.dekat)?.name ?? (viewer.lat ? "saya" : ""));
  const [tier, setTier] = useState<keyof typeof TIERS>("");
  const [sort, setSort] = useState<Sort>((["dekat", "murah", "banyak", "andal"] as const).find((s) => s === initial.urut) ?? (viewer.lat || initial.dekat ? "dekat" : "banyak"));
  const [view, setView] = useState<"daftar" | "peta">("daftar");
  const [shown, setShown] = useState(PAGE);
  const [pick, setPick] = useState<Offer | null>(null);
  const [active, setActive] = useState<string | null>(null);

  const origin = useMemo(() => (near === "saya" && viewer.lat != null ? { lat: viewer.lat, lng: viewer.lng! } : findDistrict(near)), [near, viewer.lat, viewer.lng]);
  const list = useMemo(() => {
    const rows = offers.filter((o) => (!code || o.materialCode === code) && (!tier || (o.tier && TIERS[o.tier] >= TIERS[tier])) && o.sellerId !== viewer.unitId).map((o) => ({ ...o, km: origin ? roadKm(origin, o) : null }));
    const by: Record<Sort, (a: (typeof rows)[0], b: (typeof rows)[0]) => number> = { dekat: (a, b) => (a.km ?? 0) - (b.km ?? 0) || b.freeG - a.freeG, murah: (a, b) => a.priceRp - b.priceRp, banyak: (a, b) => b.freeG - a.freeG, andal: (a, b) => b.reliability - a.reliability };
    rows.sort(by[sort]);
    if (code || sort === "murah") return rows;
    if (sort !== "banyak") {
      // Satu pemasok punya banyak jenis: tampilkan tiap pemasok sekali dulu dengan jenis yang berbeda-beda, baru sisanya.
      const by = new Map<string, typeof rows>();
      for (const o of rows) (by.get(o.sellerId) ?? by.set(o.sellerId, []).get(o.sellerId)!).push(o);
      const sellers = [...by.values()].map((l, i) => l.map((_, k) => l[(k + i) % l.length]));
      return Array.from({ length: Math.max(0, ...sellers.map((l) => l.length)) }, (_, k) => sellers.flatMap((l) => (l[k] ? [l[k]] : []))).flat();
    }
    // Tanpa saringan, jenis dan asalnya diselang-seling supaya layar pertama tidak dipenuhi satu jenis atau satu pengepul besar.
    const seen = new Map<string, number>();
    return rows.map((o) => { const k = `${o.materialCode}${o.sellerType === "PENGEPUL"}`, n = seen.get(k) ?? 0; seen.set(k, n + 1); return { o, n: n * 2 + (o.sellerType === "PENGEPUL" ? 1 : 0) }; }).sort((a, b) => a.n - b.n || b.o.freeG - a.o.freeG).map((x) => x.o);
  }, [offers, code, tier, sort, origin, viewer.unitId]);

  useEffect(() => {
    setShown(PAGE);
    const q = new URLSearchParams();
    if (code) q.set("jenis", material(code).slug);
    if (near && near !== "saya") q.set("dekat", near);
    if (sort !== "banyak") q.set("urut", sort);
    window.history.replaceState(null, "", `${window.location.pathname}${q.size ? `?${q}` : ""}`);
  }, [code, near, sort]);

  const total = list.reduce((a, o) => a + o.freeG, 0);
  const pins = useMemo(() => {
    const m = new Map<string, { o: Offer; g: number; min: number }>();
    for (const o of list) { const x = m.get(o.sellerId); m.set(o.sellerId, { o: x?.o ?? o, g: (x?.g ?? 0) + o.freeG, min: Math.min(x?.min ?? Infinity, o.priceRp) }); }
    return [...m.values()].map(({ o, g, min }) => ({ id: o.sellerId, lat: o.lat, lng: o.lng, label: o.sellerName, pill: code ? rupiah(min) : tonOrKg(g), tone: "redup" as const }));
  }, [list, code]);
  const activeOffers = active ? list.filter((o) => o.sellerId === active) : [];
  const recLink = `${recommendHref}${code ? `?jenis=${material(code).slug}` : ""}`;

  return (
    <div>
      <fieldset className="min-w-0">
        <legend className="sr-only">Jenis</legend>
        <div className="tanpa-bilah -mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 pb-2 lg:grid lg:grid-cols-7">
          <button type="button" aria-pressed={!code} onClick={() => setCode(null)} className={cn("flex w-[92px] shrink-0 snap-start flex-col items-center justify-end gap-2 rounded-[22px] px-2 pt-2 pb-3 text-[14px] font-semibold transition-colors lg:w-auto", !code ? "bg-ink text-white" : "bg-mist hover:bg-ghost")}><span className="grid h-20 place-items-center text-[26px] font-bold tracking-[-0.04em]">{offers.length}</span>Semua</button>
          {MATERIALS.map((m) => (
            <button key={m.code} type="button" aria-pressed={code === m.code} onClick={() => setCode(code === m.code ? null : m.code)} className={cn("group flex w-[112px] shrink-0 snap-start flex-col items-center gap-2 rounded-[22px] px-2 pt-2 pb-3 text-[14px] font-semibold transition-colors lg:w-auto", code === m.code ? "bg-lime-soft ring-2 ring-lime ring-inset" : "hover:bg-mist")}>
              <span className="h-20 w-full transition-transform duration-300 group-hover:-translate-y-0.5"><MaterialImage code={m.code} sizes="150px" /></span>{m.short}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="tanpa-bilah -mx-5 flex items-center gap-2 overflow-x-auto px-5 pt-5 pb-3 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <Select aria-label="Hitung jarak dari" value={near} onChange={(e) => { setNear(e.target.value); if (e.target.value) setSort("dekat"); }} className="h-12 w-auto rounded-full pr-10 text-[15px] font-semibold">
          <option value="">Dekat mana?</option>
          {viewer.lat != null ? <option value="saya">Dekat gudang saya</option> : null}
          {DISTRICTS.map((d) => <option key={d.name} value={d.name}>Dekat {d.name}</option>)}
        </Select>
        <Select aria-label="Mutu paling rendah" value={tier} onChange={(e) => setTier(e.target.value as keyof typeof TIERS)} className="h-12 w-auto rounded-full pr-10 text-[15px] font-semibold">
          <option value="">Semua mutu</option><option value="CUKUP">Cukup bersih ke atas</option><option value="BERSIH">Hanya bersih</option>
        </Select>
        <Select aria-label="Urutkan" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-12 w-auto rounded-full pr-10 text-[15px] font-semibold">
          {origin ? <option value="dekat">Terdekat dulu</option> : null}<option value="banyak">Stok terbanyak</option><option value="murah">Termurah</option><option value="andal">Paling andal</option>
        </Select>
      </div>

      <Link href={recLink} className="group mb-3 flex items-center gap-4 rounded-[24px] bg-lime-soft p-3 pr-5 transition-colors hover:bg-[#e9f4c2]">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-leaf"><Route className="size-5" aria-hidden /></span>
        <span className="min-w-0 flex-1 text-[15.5px]"><b className="font-semibold">Butuh ratusan kilo?</b> <span className="text-slate">Sistem menggabungkan pemasok dan menyusun rute termurah.</span></span>
        <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
      </Link>

      <div className="flex items-center justify-between gap-3 pt-2 pb-2">
        <p className="px-1 text-[15px] text-slate" aria-live="polite"><b className="font-semibold text-ink">{list.length} stok</b>, total {tonOrKg(total)}</p>
        <Segments label="Tampilan" value={view} onChange={setView} options={[{ value: "daftar", label: "Daftar" }, { value: "peta", label: "Peta" }]} />
      </div>

      {!list.length ? (
        <Empty icon={PackageOpen} title="Belum ada stok yang cocok" action={<Button variant="gelap" onClick={() => { setTier(""); setCode(null); }}>Lihat semua stok</Button>}>Longgarkan mutunya, atau pakai rekomendasi untuk memesan stok yang akan masuk.</Empty>
      ) : view === "peta" ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <PinMap key={`${code}`} pins={pins} onPick={setActive} activeId={active} className="h-[480px] lg:h-[600px]" />
          <div className="flex flex-col gap-1">
            {activeOffers.length ? <>
              <Link href={`/pemasok/${activeOffers[0].sellerCode}`} className="judul-3 flex items-center gap-1.5 px-2 pb-2 hover:text-leaf">{activeOffers[0].sellerName}<VerifiedMark verified={activeOffers[0].verified} /></Link>
              {activeOffers.map((o) => <Row key={o.id} o={o} km={o.km} onPick={() => setPick(o)} compact />)}
            </> : <p className="rounded-[24px] bg-mist p-6 text-slate">Ketuk penanda untuk melihat stok pemasoknya.</p>}
          </div>
        </div>
      ) : (
        <>
          <ul className="flex flex-col">{list.slice(0, shown).map((o) => <li key={o.id} className="border-b border-line last:border-0"><Row o={o} km={o.km} onPick={() => setPick(o)} single={Boolean(code)} /></li>)}</ul>
          {list.length > shown ? <div className="flex justify-center pt-6"><Button variant="halus" onClick={() => setShown((s) => s + PAGE)}>Tampilkan lagi ({list.length - shown})</Button></div> : null}
        </>
      )}
      <AddToCart offer={pick} viewer={viewer} onClose={() => setPick(null)} />
    </div>
  );
}

function Row({ o, km, onPick, compact, single }: { o: Offer; km: number | null; onPick: () => void; compact?: boolean; /** Hanya satu jenis yang tampil, jadi namanya tidak perlu diulang. */ single?: boolean }) {
  const m = material(o.materialCode);
  return (
    <div className={cn("group grid grid-cols-[58px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-[24px] px-1 py-3.5 transition-colors hover:bg-mist", !compact && "md:grid-cols-[104px_minmax(0,1.5fr)_minmax(0,1.15fr)_120px_128px_auto] md:gap-x-6 md:px-4")}>
      <Link href={`/pemasok/${o.sellerCode}`} tabIndex={-1} aria-hidden className={cn("h-16", !compact && "max-md:row-span-2 md:h-[76px]")}><MaterialImage code={o.materialCode} sizes="110px" className="transition-transform duration-300 group-hover:scale-105" /></Link>
      <div className="min-w-0">
        <p className="line-clamp-2 text-[16.5px] leading-snug font-semibold tracking-[-0.015em]">{compact ? m.name : <Link href={`/pemasok/${o.sellerCode}`} className="hover:text-leaf">{o.sellerName} <VerifiedMark verified={o.verified} /></Link>}</p>
        <p className="truncate text-[14.5px] text-slate">{compact ? tonOrKg(o.freeG) : <>{single ? "" : `${m.short}, `}<span className="max-md:hidden">{UNIT_TYPE_LABEL[o.sellerType]}, </span>{o.district}{km != null ? <b className="font-semibold text-ink"> {kmText(km)}</b> : null}</>}</p>
      </div>
      {compact ? null : <div className="flex flex-wrap items-center gap-1.5 max-md:col-start-2 max-md:row-start-2"><TierTag tier={o.tier} cleanPct={o.cleanPct} /><MoistureTag pct={o.moisturePct} /></div>}
      {compact ? null : <p className="num hidden items-center gap-3 md:flex"><ScoreRing score={o.reliability} size={42} /></p>}
      <p className={cn("num text-right", !compact && "max-md:col-start-3 max-md:row-start-1")}><b className="block text-[18px] tracking-[-0.025em]">{rupiah(o.priceRp)}</b><span className="text-[14px] text-slate">{compact ? "per kg" : tonOrKg(o.freeG)}</span></p>
      <button type="button" onClick={onPick} aria-label={`Pesan ${m.short} dari ${o.sellerName}`} className={cn("grid size-11 place-items-center rounded-full bg-leaf text-white transition-colors hover:bg-leaf-deep", compact ? "hidden" : "max-md:col-start-3 max-md:row-start-2 max-md:justify-self-end")}><Plus className="size-5" aria-hidden /></button>
      {compact ? <button type="button" onClick={onPick} className="col-span-3 h-10 rounded-full bg-leaf text-[14.5px] font-semibold text-white hover:bg-leaf-deep">Pesan</button> : null}
    </div>
  );
}


"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Scale, Store } from "lucide-react";
import { PinMapLazy } from "@/components/map/pin-map-lazy";
import { UNIT_ICON } from "@/components/site/trace-journey";
import { Ago, Empty, MaterialImage, MoistureTag, ScoreRing, Tag, TierTag, VerifiedMark } from "@/components/ui/bits";
import { Segments, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { share, tonOrKg } from "@/lib/format";
import { UNIT_STATUS_LABEL, UNIT_TYPE_LABEL } from "@/lib/labels";
import { material } from "@/lib/materials";
import type { SupplierNow } from "@/lib/region";

const SORT = { stok: "Stok terbanyak", setoran: "Setoran terbanyak", andal: "Keandalan tertinggi", timbangan: "Porsi timbangan terendah", diam: "Paling lama tidak mencatat" } as const;
type Sort = keyof typeof SORT;

/** Pemasok beserta stok, mutu, dan keandalannya. Baris membuka rinciannya. */
export function SupplierBoard({ rows, initialSort = "stok" }: { rows: SupplierNow[]; initialSort?: Sort }) {
  const [type, setType] = useState("");
  const [sort, setSort] = useState<Sort>(initialSort);
  const [view, setView] = useState<"daftar" | "peta">("daftar");
  const [open, setOpen] = useState<SupplierNow | null>(null);
  const list = useMemo(() => {
    const by: Record<Sort, (a: SupplierNow, b: SupplierNow) => number> = {
      stok: (a, b) => b.stockG - a.stockG, setoran: (a, b) => b.monthG - a.monthG, andal: (a, b) => b.reliability - a.reliability, timbangan: (a, b) => a.scaleShare - b.scaleShare, diam: (a, b) => (a.lastDepositAt?.valueOf() ?? 0) - (b.lastDepositAt?.valueOf() ?? 0),
    };
    return rows.filter((r) => !type || r.type === type).sort((a, b) => Number(b.status === "AKTIF") - Number(a.status === "AKTIF") || by[sort](a, b));
  }, [rows, type, sort]);
  const max = Math.max(1, ...list.map((r) => r.stockG));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
        <Segments label="Jenis lembaga" value={type} onChange={setType} options={[{ value: "", label: "Semua" }, { value: "BANK_SAMPAH", label: "Bank sampah" }, { value: "TPS3R", label: "TPS3R" }, { value: "PENGEPUL", label: "Pengepul" }]} />
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2.5"><span className="w-60"><Select aria-label="Urutkan" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-12 rounded-full pl-5 text-[15px] font-semibold">{Object.entries(SORT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></span><Segments label="Tampilan" value={view} onChange={setView} options={[{ value: "daftar", label: "Daftar" }, { value: "peta", label: "Peta" }]} /></div>
      </div>
      {!list.length ? <Empty icon={Store} title="Belum ada pemasok di sini" /> : view === "peta" ? (
        <PinMapLazy key={`${type}-${list.length}`} className="h-[560px]" pins={list.map((r) => ({ id: r.id, label: r.name, lat: r.lat, lng: r.lng, pill: tonOrKg(r.stockG), tone: r.type === "PENGEPUL" ? "redup" : "utama" }))} onPick={(id) => setOpen(rows.find((r) => r.id === id) ?? null)} activeId={open?.id} />
      ) : (
        <ul className="border-t border-line">
          {list.map((r) => {
            const Icon = UNIT_ICON[r.type];
            return (
              <li key={r.id} className="border-b border-line">
                <button type="button" onClick={() => setOpen(r)} className="group -mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-[24px] px-3 py-3.5 text-left transition-colors hover:bg-mist lg:grid-cols-[44px_minmax(0,1.25fr)_minmax(0,1fr)_96px_108px_44px_20px]">
                  <span className="grid size-11 place-items-center rounded-full bg-mint text-leaf"><Icon className="size-5" aria-hidden /></span>
                  <span className="min-w-0"><span className="flex items-center gap-1.5 font-semibold"><span className="truncate">{r.name}</span><VerifiedMark verified={r.verified} /></span><span className="block truncate text-[14.5px] text-slate">{r.district}{r.status !== "AKTIF" ? `, ${UNIT_STATUS_LABEL[r.status].toLowerCase()}` : r.lastDepositAt ? <Ago at={r.lastDepositAt} before=", mencatat " /> : ", belum pernah mencatat"}</span></span>
                  <span className="hidden h-3 gap-0.5 lg:flex" role="img" aria-label={r.stocks.map((s) => `${material(s.code).short} ${tonOrKg(s.grams)}`).join(", ") || "Stok kosong"}>{[...r.stocks].sort((a, b) => b.grams - a.grams).map((s) => <span key={s.code} title={`${material(s.code).short}: ${tonOrKg(s.grams)}`} className="h-full last:rounded-r-[4px]" style={{ width: `${(s.grams / max) * 100}%`, background: material(s.code).color }} />)}</span>
                  <b className="num text-right text-[17px]">{tonOrKg(r.stockG)}</b>
                  <span className="num hidden items-center justify-end gap-1.5 text-[14.5px] text-slate lg:flex" title="Porsi berat dari timbangan terhubung"><Scale className="size-4" aria-hidden />{share(r.scaleShare)}</span>
                  <ScoreRing score={r.reliability} size={42} className="max-lg:hidden" />
                  <ChevronRight className="hidden size-5 text-slate transition-transform group-hover:translate-x-0.5 lg:block" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} title={open?.name ?? ""} wide footer={open ? <Link href={`/pemasok/${open.code}`} className="flex h-13 flex-1 items-center justify-center rounded-full bg-leaf px-6 font-semibold text-white hover:bg-leaf-deep">Buka profil</Link> : null}>
        {open ? (
          <div className="flex flex-col gap-8">
            <p className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-slate"><span>{UNIT_TYPE_LABEL[open.type]}, {open.district}</span><Tag icon={Scale} tone={open.stations ? "hijau" : "abu"}>{open.stations ? `${open.stations} timbangan terhubung` : "Belum ada timbangan terhubung"}</Tag></p>
            <dl className="num grid grid-cols-3 gap-5"><div><dd className="text-[24px] font-bold tracking-[-0.04em]">{tonOrKg(open.stockG)}</dd><dt className="text-[14px] text-slate">stok sekarang</dt></div><div><dd className="text-[24px] font-bold tracking-[-0.04em]">{tonOrKg(open.monthG)}</dd><dt className="text-[14px] text-slate">setoran 30 hari</dt></div><div><dd className="text-[24px] font-bold tracking-[-0.04em]">{share(open.scaleShare)}</dd><dt className="text-[14px] text-slate">dari timbangan</dt></div></dl>
            {open.stocks.length ? <ul className="border-t border-line">{[...open.stocks].sort((a, b) => b.grams - a.grams).map((s) => <li key={s.code} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-4 border-b border-line py-2.5"><span className="h-12"><MaterialImage code={s.code} sizes="70px" /></span><span className="min-w-0"><span className="block font-semibold">{material(s.code).short}</span><span className="flex flex-wrap gap-1.5 pt-1">{s.tier ? <><TierTag tier={s.tier} cleanPct={s.cleanPct} /><MoistureTag pct={s.moisturePct} /></> : <span className="text-[14px] text-slate">Belum ada sampel mutu</span>}</span></span><b className="num">{tonOrKg(s.grams)}</b></li>)}</ul> : null}
            <div><h3 className="flex items-center justify-between pb-3 text-[17px] font-semibold">Keandalan<b className="num">{open.reliability}/100</b></h3><ul className="flex flex-col gap-3.5">{open.parts.map((p) => <li key={p.key}><span className="flex justify-between gap-4 text-[15px]"><span className="font-medium">{p.label}</span><span className="num text-slate">{p.points}/{p.max}</span></span><span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-ghost"><span className="block h-full rounded-full bg-brand" style={{ width: `${(p.points / p.max) * 100}%` }} /></span><span className="block pt-1 text-[14px] text-slate">{p.text}</span></li>)}</ul></div>
          </div>
        ) : null}
      </Sheet>
      {view === "daftar" && list.length > 1 ? <p className="hidden pt-4 text-[14px] text-slate lg:block">Batang berwarna: isi stok per jenis. Ikon timbangan: porsi berat dari timbangan terhubung. Lingkaran: nilai keandalan.</p> : null}
    </>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeCheck, Check, MapPin, Phone, Search, UserRound, X } from "lucide-react";
import { PinMapLazy } from "@/components/map/pin-map-lazy";
import { UNIT_ICON } from "@/components/site/trace-journey";
import { Ago, Empty, MaterialImage, Tag } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Input, Segments } from "@/components/ui/field";
import { ReasonSheet } from "@/components/ui/reason-sheet";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { dateOnly } from "@/lib/format";
import { UNIT_STATUS_LABEL, UNIT_TYPE_LABEL } from "@/lib/labels";
import type { ReviewUnit } from "@/lib/registration";

const TONE = { AKTIF: "hijau", MENUNGGU: "kuning", DITOLAK: "merah", NONAKTIF: "abu" } as const;

/** Pendaftar yang menunggu diperiksa. Semua yang dibutuhkan untuk memutuskan ada di satu kartu. */
export function ReviewQueue({ units }: { units: ReviewUnit[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [no, setNo] = useState<ReviewUnit | null>(null);
  const [map, setMap] = useState<ReviewUnit | null>(null);
  const decide = async (u: ReviewUnit, decision: "terima" | "tolak", note?: string) => {
    setBusy(u.id);
    try {
      await api(`/lembaga/${u.id}/verifikasi`, { method: "POST", json: { decision, note } });
      toast(decision === "terima" ? `${u.name} terverifikasi` : `Pendaftaran ${u.name} ditolak`);
      setNo(null);
      router.refresh();
    } catch (e) { toastError(e); } finally { setBusy(null); }
  };
  if (!units.length) return <Empty icon={BadgeCheck} title="Semua pendaftar sudah diperiksa" />;
  return (
    <>
      <ul className="grid gap-3 xl:grid-cols-2">
        {units.map((u) => {
          const Icon = UNIT_ICON[u.type], p = u.users[0];
          return (
            <li key={u.id} className="flex flex-col gap-5 rounded-[28px] bg-white p-5 shadow-soft ring-1 ring-line sm:p-6">
              <div className="flex items-start gap-4">
                <span className="grid size-13 shrink-0 place-items-center rounded-full bg-mint text-leaf"><Icon className="size-6" aria-hidden /></span>
                <div className="min-w-0 flex-1"><h2 className="text-[19px] leading-tight font-semibold tracking-[-0.02em]">{u.name}</h2><p className="pt-0.5 text-slate">{UNIT_TYPE_LABEL[u.type]}, mendaftar <Ago at={u.createdAt} /></p></div>
              </div>
              <ul className="flex flex-col gap-2.5 text-[15.5px]">
                <li className="flex items-start gap-3"><MapPin className="mt-0.5 size-4.5 shrink-0 text-slate" aria-hidden /><span>{u.address}, {u.district} <button type="button" onClick={() => setMap(u)} className="ml-1 min-h-6 font-semibold text-leaf underline-offset-4 hover:underline">Lihat peta</button></span></li>
                {p ? <li className="flex items-center gap-3"><UserRound className="size-4.5 shrink-0 text-slate" aria-hidden /><span className="min-w-0 truncate">{p.name}, {p.email}</span></li> : null}
                {u.phone || p?.phone ? <li className="flex items-center gap-3"><Phone className="size-4.5 shrink-0 text-slate" aria-hidden /><a href={`tel:${u.phone ?? p?.phone}`} className="num min-h-6 underline-offset-4 hover:underline">{u.phone ?? p?.phone}</a></li> : null}
              </ul>
              {u.stocks.length ? <ul className="flex flex-wrap gap-1.5" aria-label="Jenis material">{u.stocks.map((s) => <li key={s.materialCode} className="grid h-11 w-14 place-items-center rounded-full bg-mist p-1"><MaterialImage code={s.materialCode} sizes="50px" /></li>)}</ul> : null}
              <div className="mt-auto flex gap-2.5"><Button size="l" icon={Check} className="flex-1" busy={busy === u.id} onClick={() => decide(u, "terima")}>Terima</Button><Button size="l" variant="garis" icon={X} onClick={() => setNo(u)}>Tolak</Button></div>
            </li>
          );
        })}
      </ul>
      <ReasonSheet open={Boolean(no)} onClose={() => setNo(null)} title={`Tolak ${no?.name ?? ""}?`} picks={["Alamat tidak ditemukan", "Nomor tidak bisa dihubungi", "Sudah terdaftar"]} action="Tolak pendaftaran" onSubmit={(note) => decide(no!, "tolak", note)}><p className="pb-4 text-slate">Alasannya tampil di akun pendaftar.</p></ReasonSheet>
      <Sheet open={Boolean(map)} onClose={() => setMap(null)} title={map?.name ?? ""} wide>{map ? <PinMapLazy className="h-[420px]" pins={[{ id: map.id, label: map.name, lat: map.lat, lng: map.lng }]} center={{ lat: map.lat, lng: map.lng }} zoom={15} /> : null}</Sheet>
    </>
  );
}

/** Semua lembaga yang pernah mendaftar. */
export function UnitTable({ units }: { units: ReviewUnit[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [n, setN] = useState(12);
  const list = units.filter((u) => (!status || u.status === status) && (!q || `${u.name} ${u.code} ${u.district}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
        <Segments label="Status" value={status} onChange={(v) => { setStatus(v); setN(12); }} options={[{ value: "", label: "Semua" }, { value: "AKTIF", label: "Terverifikasi" }, { value: "DITOLAK", label: "Ditolak" }]} />
        <span className="relative w-full sm:w-72"><Search className="pointer-events-none absolute top-1/2 left-4.5 z-1 size-4.5 -translate-y-1/2 text-slate" aria-hidden /><Input aria-label="Cari lembaga" placeholder="Cari nama atau kecamatan" value={q} onChange={(e) => setQ(e.target.value)} className="h-12 rounded-full pl-11" /></span>
      </div>
      <ul className="border-t border-line">
        {list.slice(0, n).map((u) => {
          const Icon = UNIT_ICON[u.type];
          return (
            <li key={u.id} className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line py-3 md:grid-cols-[44px_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_150px]">
              <span className={cn("grid size-11 place-items-center rounded-full", u.status === "AKTIF" ? "bg-mint text-leaf" : "bg-mist text-slate")}><Icon className="size-5" aria-hidden /></span>
              <span className="min-w-0"><span className="block truncate font-semibold">{u.name}</span><span className="block truncate text-[14.5px] text-slate">{UNIT_TYPE_LABEL[u.type]}, {u.district}</span></span>
              <span className="num hidden truncate text-[14.5px] text-slate md:block">{u.code}</span>
              <span className="hidden truncate text-[14.5px] text-slate md:block">{u.verifiedAt ? `sejak ${dateOnly(u.verifiedAt)}` : u.verifyNote}</span>
              <span className="text-right"><Tag tone={TONE[u.status]}>{UNIT_STATUS_LABEL[u.status]}</Tag></span>
            </li>
          );
        })}
      </ul>
      {list.length > n ? <Button variant="halus" className="mt-5" onClick={() => setN(n + 20)}>Tampilkan lagi ({list.length - n})</Button> : null}
      {!list.length ? <p className="py-8 text-slate">Tidak ada lembaga yang cocok.</p> : null}
    </>
  );
}

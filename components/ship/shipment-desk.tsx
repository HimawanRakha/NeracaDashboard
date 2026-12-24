"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronRight, EyeOff, PackageOpen, Printer, QrCode, Scale, ScanLine, X } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { gapText, kg, rupiah } from "@/lib/format";
import { GAMBAR } from "@/lib/gambar";
import { material } from "@/lib/materials";
import { normalizeResi } from "@/lib/resi";
import type { PendingShipment, ScanView } from "@/lib/shipments";
import { QrScanner } from "@/components/scan/qr-scanner";
import { useScale, weightBody, weightSource, type Weight } from "@/components/scale/use-scale";
import { WeightBox } from "@/components/scale/weight-box";
import { Ago, Empty, MaterialImage, Note, SourceTag, Tag } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";

type Mode = "kirim" | "terima";
type Received = { code: string; finalRp: number; items: { materialCode: string; sentG: number; receivedG: number; gapBp: number; limitBp: number; flagged: boolean }[] };
const TEXT = {
  kirim: { list: "Menunggu dikirim", empty: "Tidak ada yang perlu dikirim", emptyText: "Resi muncul di sini setelah pesanan disetujui.", save: "Kirim sekarang", role: "Untuk", other: "buyer" as const },
  terima: { list: "Sedang menuju ke sini", empty: "Tidak ada kiriman di jalan", emptyText: "Kiriman muncul di sini setelah pemasok memindai resinya.", save: "Terima barang", role: "Dari", other: "seller" as const },
};

/** Satu meja untuk memindai resi, menimbang tiap jenis, lalu mencatat kirim atau terima. */
export function ShipmentDesk({ mode, pending, initial }: { mode: Mode; pending: PendingShipment[]; initial?: string | null }) {
  const router = useRouter();
  const t = TEXT[mode];
  const [camera, setCamera] = useState(false);
  const [typed, setTyped] = useState("");
  const [ship, setShip] = useState<ScanView | null>(null);
  const [weights, setWeights] = useState<Record<string, Weight>>({});
  const [active, setActive] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState("");
  const [complaint, setComplaint] = useState("");
  const [complain, setComplain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);
  const [sent, setSent] = useState<ScanView | null>(null);
  const [got, setGot] = useState<Received | null>(null);
  const scale = useScale(Boolean(ship));
  const opened = useRef(false);

  const open = useCallback(async (raw: string) => {
    const code = normalizeResi(raw);
    if (!code) return toast("QR ini bukan resi CycleSale.", { kind: "galat" });
    setBusy(true);
    try {
      const s = await api<ScanView>(`/resi/${code}`);
      if (s.next !== mode) {
        const why = s.side === null ? "Resi ini milik transaksi lembaga lain." : s.status === "DITERIMA" ? "Resi ini sudah diterima." : s.orderStatus === "DIBATALKAN" ? "Pesanan untuk resi ini sudah dibatalkan." : s.side !== mode ? (mode === "kirim" ? "Resi ini kiriman untuk Anda. Buka menu terima." : "Resi ini kiriman dari Anda. Buka menu kirim.") : s.status === "DIKIRIM" ? "Resi ini sudah dipindai saat pengiriman." : "Pemasok belum memindai resi ini saat pengiriman.";
        toast(why, { kind: "galat", href: `/lacak/${code}`, link: "Lacak" });
        return;
      }
      setCamera(false); setTyped(""); setWeights({}); setVehicle(""); setComplaint(""); setComplain(false);
      setShip(s); setActive(s.items[0]?.materialCode ?? null);
      window.scrollTo({ top: 0 });
    } catch (e) { toastError(e); } finally { setBusy(false); }
  }, [mode]);
  useEffect(() => { if (initial && !opened.current) { opened.current = true; void open(initial); } }, [initial, open]);

  const setWeight = (w: Weight) => {
    if (!ship || !active) return;
    const next = { ...weights, [active]: w };
    setWeights(next);
    setActive(ship.items.find((i) => !next[i.materialCode])?.materialCode ?? null);
  };
  const save = async (confirm = false) => {
    if (!ship) return;
    setBusy(true);
    const items = ship.items.map((i) => ({ materialCode: i.materialCode, weight: weightBody(weights[i.materialCode]) }));
    try {
      if (mode === "kirim") setSent(await api<ScanView>(`/resi/${ship.code}/kirim`, { method: "POST", json: { items, vehicle: vehicle.trim() || null } }));
      else setGot(await api<Received>(`/resi/${ship.code}/terima`, { method: "POST", json: { items: items.map((i, n) => ({ ...i, complaint: n === 0 && complain && complaint.trim().length >= 3 ? complaint.trim() : null })), confirm } }));
      setAsk(null);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.code === "SELISIH_BESAR") setAsk(e.message);
      else toastError(e);
    } finally { setBusy(false); }
  };
  const again = () => { setShip(null); setSent(null); setGot(null); setWeights({}); };

  if (sent || got) {
    const g = GAMBAR.truk;
    const flagged = got?.items.some((i) => i.flagged);
    const code = sent?.code ?? got!.code;
    return (
      <div className="flex animate-naik flex-col items-center text-center">
        <Image src={g.src} width={g.width} height={g.height} alt="" sizes="460px" className="h-auto w-full max-w-[440px]" />
        <h2 className="judul-2 pt-2 text-pine">{sent ? "Barang berangkat" : "Barang diterima"}</h2>
        <p className="num pt-2 text-[17px] text-slate">{code}</p>
        {got ? (
          <>
            <ul className="num mt-7 w-full max-w-[560px] border-t border-line text-left">
              {got.items.map((i) => (
                <li key={i.materialCode} className="flex items-center gap-4 border-b border-line py-3.5"><span className="h-13 w-16 shrink-0"><MaterialImage code={i.materialCode} sizes="72px" /></span><span className="min-w-0 flex-1"><span className="block font-semibold">{material(i.materialCode).short}</span><span className="flex items-center gap-1.5 text-[14.5px] text-slate">{kg(i.sentG, 1)} kg<ArrowRight className="size-3.5" aria-hidden />{kg(i.receivedG, 1)} kg</span></span><Tag tone={i.flagged ? "merah" : "hijau"}>Selisih {gapText(i.gapBp)}</Tag></li>
              ))}
            </ul>
            <p className="num pt-6"><span className="text-slate">Dibayar sesuai berat terima</span><b className="block text-[38px] leading-tight tracking-[-0.05em]">{rupiah(got.finalRp)}</b></p>
            {flagged ? <Note kind="awas" className="mt-5 max-w-[560px] text-left">Selisihnya di atas batas. Pemasok dan DLH melihat peringatan ini.</Note> : null}
          </>
        ) : null}
        <div className="flex flex-wrap justify-center gap-2.5 pt-8">
          {sent ? <ButtonLink href={`/resi/${code}/label`} variant="garis" size="l" icon={Printer}>Cetak label</ButtonLink> : null}
          <ButtonLink href={`/lacak/${code}`} variant="garis" size="l">Lihat jejaknya</ButtonLink>
          <Button size="l" icon={ScanLine} onClick={again}>Pindai lagi</Button>
        </div>
      </div>
    );
  }

  if (ship) {
    const who = ship[t.other];
    const done = ship.items.every((i) => weights[i.materialCode]);
    const total = ship.items.reduce((a, i) => a + (weights[i.materialCode]?.weightG ?? 0), 0);
    const cur = active ? ship.items.find((i) => i.materialCode === active) : null;
    return (
      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)]">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-4 rounded-[28px] bg-mist p-5">
            <div className="min-w-0"><p className="num text-[22px] font-bold tracking-[-0.03em]">{ship.code}</p><p className="truncate text-slate">{t.role} <b className="font-semibold text-ink">{who.name}</b>, {who.district}</p></div>
            <button type="button" onClick={again} aria-label="Ganti resi" className="grid size-11 shrink-0 place-items-center rounded-full bg-white shadow-soft"><X className="size-5" aria-hidden /></button>
          </div>
          <ul className="pt-3">
            {ship.items.map((i) => {
              const w = weights[i.materialCode], on = active === i.materialCode;
              return (
                <li key={i.materialCode}>
                  <button type="button" onClick={() => setActive(i.materialCode)} aria-pressed={on} className={cn("flex w-full items-center gap-4 rounded-[28px] p-3.5 text-left transition-colors", on ? "bg-lime-soft" : "hover:bg-mist")}>
                    <span className="h-18 w-22 shrink-0"><MaterialImage code={i.materialCode} sizes="100px" /></span>
                    <span className="min-w-0 flex-1"><span className="block font-semibold"><span className="sm:hidden">{material(i.materialCode).short}</span><span className="max-sm:hidden">{i.name}</span></span><span className="num block text-[15px] whitespace-nowrap text-slate">Dipesan {kg(i.orderedG, 0)} kg</span></span>
                    {w ? <span className="num flex items-center gap-2 text-[22px] font-bold tracking-[-0.04em]">{kg(w.weightG)} kg<SourceTag source={weightSource(w)} compact /></span> : <span className="flex shrink-0 items-center gap-2 pr-1 text-[15px] text-slate"><Scale className={cn("size-5.5", on && "text-leaf")} aria-hidden /><span className="max-sm:sr-only">{on ? "Sedang ditimbang" : "Belum ditimbang"}</span></span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {mode === "terima" ? <p className="flex items-center gap-2 px-3.5 pt-3 text-[14.5px] text-slate"><EyeOff className="size-4 shrink-0" aria-hidden />Berat kirim dibuka setelah Anda selesai menimbang.</p> : null}
        </div>
        <div className="flex flex-col gap-4">
          {cur ? <WeightBox key={cur.materialCode} scale={scale} usedIds={Object.values(weights).flatMap((w) => (w.readingId ? [w.readingId] : []))} onSet={setWeight} action={`Simpan berat ${material(cur.materialCode).short}`} /> : null}
          {done ? (
            <div className="flex animate-lembar flex-col gap-5 rounded-[28px] bg-white p-5 shadow-lift sm:p-6">
              <p className="num flex items-baseline justify-between"><span className="text-slate">Total</span><b className="text-[32px] leading-none tracking-[-0.05em]">{kg(total)} kg</b></p>
              {mode === "kirim" ? <Field label="Nomor kendaraan" optional>{(p) => <Input {...p} value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} maxLength={24} autoComplete="off" placeholder="L 1234 AB" className="num" />}</Field> : (
                <div>
                  <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" checked={complain} onChange={(e) => setComplain(e.target.checked)} className="size-5.5 accent-leaf" />Mutunya tidak sesuai</label>
                  {complain ? <Field label="Apa yang berbeda?" className="pt-3">{(p) => <Textarea {...p} value={complaint} onChange={(e) => setComplaint(e.target.value)} maxLength={240} rows={2} placeholder="Banyak botol masih ada isinya" />}</Field> : null}
                </div>
              )}
              <Button size="l" className="w-full" busy={busy} icon={Check} onClick={() => save()}>{t.save}</Button>
            </div>
          ) : null}
        </div>
        <Sheet open={Boolean(ask)} onClose={() => setAsk(null)} title="Yakin beratnya benar?" footer={<><Button variant="halus" size="l" className="flex-1" onClick={() => { setAsk(null); setWeights({}); setActive(ship.items[0].materialCode); }}>Timbang lagi</Button><Button size="l" className="flex-1" busy={busy} onClick={() => save(true)}>Ya, lanjutkan</Button></>}><p className="text-slate">{ask}</p></Sheet>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
      <div className="rounded-[32px] bg-lime-soft p-5 sm:p-6">
        {camera ? <QrScanner onCode={open} className="sm:aspect-square" /> : (
          <button type="button" onClick={() => setCamera(true)} className="group flex aspect-[4/3] w-full flex-col items-center justify-center gap-5 rounded-[28px] bg-white transition-shadow hover:shadow-lift">
            <span className="grid size-24 place-items-center rounded-full bg-leaf text-white transition-transform group-hover:scale-105"><ScanLine className="size-11" strokeWidth={1.8} aria-hidden /></span>
            <span className="text-[20px] font-semibold tracking-[-0.02em]">Pindai QR resi</span>
          </button>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void open(typed); }} className="mt-4 flex items-center gap-2 rounded-full bg-white p-1.5 pl-5 ring-2 ring-transparent ring-inset focus-within:ring-leaf">
          <QrCode className="size-5 shrink-0 text-slate" aria-hidden />
          <input value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} aria-label="Kode resi" placeholder="Atau ketik CS-" autoComplete="off" spellCheck={false} className="num h-11 min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none placeholder:font-medium placeholder:text-slate/80" />
          <Button type="submit" size="s" className="h-11" variant="gelap" busy={busy} disabled={typed.length < 5}>Buka</Button>
        </form>
      </div>
      <section aria-label={t.list}>
        <h2 className="judul-3 pb-3">{t.list}</h2>
        {pending.length ? (
          <ul className="border-t border-line">
            {pending.map((p) => (
              <li key={p.code} className="border-b border-line">
                <button type="button" onClick={() => open(p.code)} className="group -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-4 rounded-[24px] px-3 py-4 text-left transition-colors hover:bg-mist">
                  <span className="h-14 w-18 shrink-0"><MaterialImage code={p.items[0].materialCode} sizes="84px" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.partner.name}</span><span className="num block truncate text-[14.5px] text-slate">{p.items.map((i) => `${material(i.materialCode).short} ${kg(i.grams, 0)} kg`).join(", ")}</span><span className="num block text-[13.5px] text-slate">{p.code}, <Ago at={p.at} /></span></span>
                  <ChevronRight className="size-5 shrink-0 text-slate transition-transform group-hover:translate-x-0.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : <Empty icon={PackageOpen} title={t.empty}>{t.emptyText}</Empty>}
      </section>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Scale, Tag as PriceTag } from "lucide-react";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { deltaWeight, kg, rupiah } from "@/lib/format";
import { REASON_LABEL } from "@/lib/labels";
import { material } from "@/lib/materials";
import type { PriceRange } from "@/lib/market";
import type { StockItem } from "@/lib/opname";
import { useScale, weightBody, weightSource, type Weight } from "@/components/scale/use-scale";
import { WeightBox } from "@/components/scale/weight-box";
import { SourceTag } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";

/** Sakelar tampil di pasar. */
function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="flex min-h-13 w-full items-center justify-between gap-4 rounded-2xl text-left font-semibold disabled:opacity-60">
      {label}<span aria-hidden className={cn("flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors", checked ? "bg-leaf" : "bg-line-strong")}><span className={cn("size-6 rounded-full bg-white shadow-soft transition-transform", checked && "translate-x-6")} /></span>
    </button>
  );
}

export function PriceButton({ item: s, range, showBuy = true }: { item: StockItem; range: PriceRange; showBuy?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sell, setSell] = useState(""), [buy, setBuy] = useState(""), [min, setMin] = useState(""), [listed, setListed] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setSell(String(s.sellPriceRp ?? "")); setBuy(String(s.buyPriceRp ?? "")); setMin(String(s.minOrderG / 1000)); setListed(s.listed || !s.sellPriceRp); } }, [open, s]);
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);
  const n = Number(sell) || 0;
  const loss = showBuy && n > 0 && Number(buy) > n;
  const save = async () => {
    setBusy(true);
    try {
      await api("/harga", { method: "PUT", json: { materialCode: s.code, sellPriceRp: n || null, ...(showBuy ? { buyPriceRp: Number(buy) || null } : {}), listed: listed && n > 0, minOrderG: Math.max(1000, Math.round((Number(min) || 1) * 1000)) } });
      toast(listed && n > 0 ? `${material(s.code).short} tampil di pasar, ${rupiah(n)}/kg` : `${material(s.code).short} disimpan, belum tampil di pasar`);
      setOpen(false); router.refresh();
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return (
    <>
      <Button size="l" icon={PriceTag} onClick={() => setOpen(true)}>{s.sellPriceRp ? "Ubah harga" : "Pasang harga"}</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Harga ${material(s.code).short}`} footer={<Button size="l" className="flex-1" busy={busy} onClick={save}>Simpan</Button>}>
        <div className="flex flex-col gap-5">
          <Field label="Harga jual" hint={<>Pasar sekarang <button type="button" onClick={() => setSell(String(range.midRp))} className="num font-semibold text-leaf underline underline-offset-4">{rupiah(range.lowRp)}–{rupiah(range.highRp)}</button></>}>{(p) => <Input {...p} value={sell} onChange={(e) => setSell(digits(e.target.value))} inputMode="numeric" unit="Rp/kg" className="num h-16 pr-20 text-[26px] font-bold" />}</Field>
          <div className={cn("grid gap-4", showBuy && "grid-cols-2")}>
            {showBuy ? <Field label="Harga beli" hint="Dibayar ke nasabah" error={loss ? "Lebih tinggi dari harga jual" : null}>{(p) => <Input {...p} value={buy} onChange={(e) => setBuy(digits(e.target.value))} inputMode="numeric" unit="Rp/kg" className="num pr-18" />}</Field> : null}
            <Field label="Pesanan minimum">{(p) => <Input {...p} value={min} onChange={(e) => setMin(digits(e.target.value))} inputMode="numeric" unit="kg" className="num" />}</Field>
          </div>
          <Switch checked={listed && n > 0} disabled={!n} onChange={setListed} label="Tampilkan di pasar" />
        </div>
      </Sheet>
    </>
  );
}

const REASONS = ["SUSUT", "MENGERING", "SALAH_CATAT", "LAINNYA"] as const;

/** Opname: menimbang ulang isi gudang. Selisihnya dicatat sebagai koreksi beralasan. */
export function OpnameButton({ item: s }: { item: StockItem }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const scale = useScale(open);
  const [w, setW] = useState<Weight | null>(null), [reason, setReason] = useState<(typeof REASONS)[number] | null>(null), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setW(null); setReason(null); setNote(""); } }, [open]);
  const delta = w ? w.weightG - s.stockG : 0;
  const save = async () => {
    if (!w) return;
    setBusy(true);
    try {
      const r = await api<{ deltaG: number; flagged: boolean }>("/opname", { method: "POST", json: { materialCode: s.code, weight: weightBody(w), reason: reason ?? "LAINNYA", note: note.trim() || null } });
      toast(r.deltaG === 0 ? "Stok cocok, tidak ada koreksi" : `Stok dikoreksi ${deltaWeight(r.deltaG)}${r.flagged ? ". Selisihnya besar, DLH ikut melihat." : ""}`);
      setOpen(false); router.refresh();
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return (
    <>
      <Button size="l" variant="garis" icon={Scale} onClick={() => setOpen(true)}>Timbang ulang</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Timbang ulang ${material(s.code).short}`} footer={w ? <Button size="l" className="flex-1" busy={busy} disabled={delta !== 0 && !reason} onClick={save}>{delta === 0 || reason ? "Simpan" : "Pilih alasannya"}</Button> : null}>
        <p className="num flex items-baseline justify-between rounded-2xl bg-mist px-5 py-4"><span className="text-slate">Tercatat</span><b className="text-[22px] tracking-[-0.03em]">{kg(s.stockG)} kg</b></p>
        {w ? (
          <>
            <div className="num mt-2 flex items-center justify-between rounded-2xl bg-mist px-5 py-4"><span className="flex items-center gap-2 text-slate">Ditimbang<SourceTag source={weightSource(w)} compact /></span><b className="text-[22px] tracking-[-0.03em]">{kg(w.weightG)} kg</b></div>
            <div className={cn("num mt-2 flex items-center justify-between rounded-2xl px-5 py-4 font-semibold", delta === 0 ? "bg-mint text-leaf-deep" : "bg-amber-soft text-amber")}>{delta === 0 ? "Cocok" : "Selisih"}<b className="text-[22px] tracking-[-0.03em]">{delta === 0 ? "0 kg" : deltaWeight(delta)}</b></div>
            {delta !== 0 ? (
              <fieldset className="pt-6"><legend className="pb-2.5 text-[14.5px] font-semibold">Kenapa berbeda?</legend><div className="flex flex-wrap gap-2">{REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className="h-12 rounded-full bg-mist px-5 text-[15px] font-semibold hover:bg-ghost aria-pressed:bg-ink aria-pressed:text-white">{REASON_LABEL[r]}</button>)}</div>
                {reason === "LAINNYA" ? <Field label="Catatan" className="pt-4">{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />}</Field> : null}
              </fieldset>
            ) : null}
            <button type="button" onClick={() => setW(null)} className="mt-3 min-h-11 font-semibold text-leaf underline-offset-4 hover:underline">Timbang lagi</button>
          </>
        ) : <WeightBox className="mt-4" scale={scale} onSet={setW} action="Pakai berat ini" allowZero />}
      </Sheet>
    </>
  );
}

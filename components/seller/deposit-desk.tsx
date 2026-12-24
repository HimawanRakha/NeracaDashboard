"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Check, Plus, Printer, ReceiptText, Trash2 } from "lucide-react";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type { DepositView } from "@/lib/deposits";
import { kg, rupiah } from "@/lib/format";
import { material, type MaterialCode } from "@/lib/materials";
import { useScale, weightBody, weightSource, type Weight } from "@/components/scale/use-scale";
import { WeightBox } from "@/components/scale/weight-box";
import { MaterialImage, SourceTag } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Segments } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toastError } from "@/components/ui/toast";
import { CustomerPicker, type PickedCustomer } from "./customer-picker";
import { MaterialTiles } from "./material-tiles";
import { Receipt } from "./receipt";

type Line = { key: number; code: MaterialCode; w: Weight; priceRp: number };
type Saved = Omit<DepositView, "at" | "voidedAt"> & { at: string; voidedAt: string | null; savingsRp: number | null };

function Part({ n, title, children, done }: { n: number; title: string; children: React.ReactNode; done?: boolean }) {
  return (
    <section aria-label={title}>
      <h2 className="flex items-center gap-3 pb-3.5 text-[18px] font-semibold tracking-[-0.02em]"><span aria-hidden className={cn("num grid size-8 place-items-center rounded-full text-[15px] font-bold", done ? "bg-leaf text-white" : "bg-lime text-ink")}>{done ? <Check className="size-4.5" /> : n}</span>{title}</h2>
      {children}
    </section>
  );
}

/** Meja setoran: siapa, jenis apa, berapa berat. Dipakai bank sampah, TPS3R, dan pengepul untuk barang dari luar. */
export function DepositDesk({ unitType, prices, labels = [] }: { unitType: string; prices: Partial<Record<string, number | null>>; labels?: string[] }) {
  const router = useRouter();
  const scale = useScale();
  const outside = unitType === "PENGEPUL";
  const [source, setSource] = useState<"NASABAH" | "HASIL_PILAH" | "BELI_LUAR">(outside ? "BELI_LUAR" : unitType === "TPS3R" ? "HASIL_PILAH" : "NASABAH");
  const [who, setWho] = useState<PickedCustomer | "TANPA_NAMA" | null>(null);
  const [label, setLabel] = useState("");
  const [code, setCode] = useState<MaterialCode | null>(null);
  const [price, setPrice] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [cash, setCash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const seq = useRef(0);
  const paper = useRef<HTMLDivElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const free = source === "HASIL_PILAH";
  const ready = source === "NASABAH" ? Boolean(who) : source === "BELI_LUAR" ? label.trim().length >= 3 : true;
  const payMode = free ? "TANPA" : source === "NASABAH" && who && who !== "TANPA_NAMA" && !cash ? "TABUNGAN" : "TUNAI";
  const totals = useMemo(() => ({ g: lines.reduce((a, l) => a + l.w.weightG, 0), rp: free ? 0 : lines.reduce((a, l) => a + Math.round((l.w.weightG * l.priceRp) / 1000), 0) }), [lines, free]);
  const usedIds = lines.flatMap((l) => (l.w.readingId ? [l.w.readingId] : []));
  const step = source === "HASIL_PILAH" ? 0 : 1;

  const pick = (c: MaterialCode) => {
    setCode(c);
    setPrice(String(prices[c] ?? ""));
    // Di HP, kotak timbang ada di bawah pilihan jenis: bawa ke layar supaya petugas tidak perlu mencari.
    if (window.matchMedia("(max-width: 1023px)").matches) desk.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const add = (w: Weight) => {
    if (!code) return;
    setLines((l) => [...l, { key: ++seq.current, code, w, priceRp: outside ? Number(price) || 0 : (prices[code] ?? 0) }]);
    setCode(null);
  };
  const reset = () => { setWho(null); setLines([]); setCode(null); setCash(false); setLabel(""); setSaved(null); };
  const save = async () => {
    setBusy(true);
    try {
      const r = await api<Saved>("/setoran", { method: "POST", json: { source, customerId: source === "NASABAH" && who && who !== "TANPA_NAMA" ? who.id : null, sourceLabel: source === "BELI_LUAR" ? label.trim() : null, payMode, lines: lines.map((l) => ({ materialCode: l.code, weight: weightBody(l.w), ...(outside ? { priceRp: l.priceRp } : {}) })) } });
      setSaved(r);
      router.refresh();
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };

  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-9">
        {unitType === "TPS3R" ? <Segments label="Asal sampah" value={source as "HASIL_PILAH" | "NASABAH"} onChange={(v) => { setSource(v); setWho(null); }} options={[{ value: "HASIL_PILAH", label: "Hasil pilah" }, { value: "NASABAH", label: "Setoran nasabah" }]} /> : null}
        {source === "NASABAH" ? <Part n={1} title="Siapa yang setor?" done={Boolean(who)}><CustomerPicker value={who} onChange={(v) => { setWho(v); setCash(false); }} /></Part> : null}
        {source === "BELI_LUAR" ? (
          <Part n={1} title="Beli dari mana?" done={ready}>
            <Field label="Asal barang" hint="Tulis tempat atau usahanya, bukan nama orang.">{(p) => <Input {...p} value={label} onChange={(e) => setLabel(e.target.value)} list="asal-luar" maxLength={60} placeholder="Lapak Pasar Keputran" />}</Field>
            <datalist id="asal-luar">{labels.map((l) => <option key={l} value={l} />)}</datalist>
          </Part>
        ) : null}
        <Part n={1 + step} title="Pilih jenisnya" done={Boolean(code)}><MaterialTiles value={code} onChange={pick} prices={free || outside ? undefined : prices} /></Part>
      </div>

      <div ref={desk} className="flex min-w-0 scroll-mt-20 flex-col gap-6 lg:sticky lg:top-8">
        <Part n={2 + step} title={code ? `Timbang ${material(code).short}` : "Timbang"}>
          {outside && code ? <Field label="Harga beli" className="pb-4">{(p) => <Input {...p} value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" unit="Rp/kg" className="num pr-20" />}</Field> : null}
          <WeightBox scale={scale} usedIds={usedIds} onSet={add} action="Tambah ke struk" disabled={!code} disabledText="Pilih jenisnya dulu" />
        </Part>
        <div ref={paper} className="scroll-mt-20 rounded-[28px] bg-white p-5 shadow-lift sm:p-6">
          <h2 className="flex items-center justify-between text-[18px] font-semibold tracking-[-0.02em]">Struk{lines.length ? <span className="num text-[15px] font-medium text-slate">{kg(totals.g)} kg</span> : null}</h2>
          {lines.length ? (
            <ul className="flex flex-col pt-3">
              {lines.map((l) => (
                <li key={l.key} className="flex animate-lembar items-center gap-3 border-b border-line py-3">
                  <span className="h-11 w-13 shrink-0"><MaterialImage code={l.code} sizes="60px" /></span>
                  <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold">{material(l.code).short}</p><p className="num flex items-center gap-1.5 text-[14px] text-slate">{kg(l.w.weightG)} kg<SourceTag source={weightSource(l.w)} compact /></p></div>
                  {free ? null : <span className="num text-[15px] font-semibold">{rupiah(Math.round((l.w.weightG * l.priceRp) / 1000))}</span>}
                  <button type="button" aria-label={`Hapus ${material(l.code).short}`} onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-slate hover:bg-red-soft hover:text-red"><Trash2 className="size-4.5" aria-hidden /></button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-slate"><ReceiptText className="size-9 text-ghost" strokeWidth={1.75} aria-hidden /><p>Belum ada yang ditimbang</p></div>
          )}
          {lines.length ? (
            <div className="pt-4">
              {free ? null : <p className="num flex items-baseline justify-between pb-4"><span className="text-slate">Dibayar</span><b className="text-[30px] leading-none tracking-[-0.045em]">{rupiah(totals.rp)}</b></p>}
              {source === "NASABAH" && who && who !== "TANPA_NAMA" ? <Segments className="pb-4 [&>div]:w-full [&_label]:flex-1 [&_label]:justify-center" label="Cara bayar" value={cash ? "TUNAI" : "TABUNGAN"} onChange={(v) => setCash(v === "TUNAI")} options={[{ value: "TABUNGAN", label: "Tabungan" }, { value: "TUNAI", label: "Tunai" }]} /> : null}
              <Button size="l" className="w-full" busy={busy} disabled={!ready} onClick={save}>{ready ? (source === "BELI_LUAR" ? "Simpan pembelian" : "Simpan setoran") : source === "NASABAH" ? "Pilih nasabahnya dulu" : "Isi asal barangnya dulu"}</Button>
            </div>
          ) : null}
        </div>
      </div>

      {lines.length && !saved ? (
        <div className="fixed inset-x-4 bottom-[calc(5.4rem+env(safe-area-inset-bottom))] z-30 flex animate-lembar items-center gap-3 rounded-full bg-ink py-2 pr-2 pl-5 text-white shadow-lift md:hidden">
          <button type="button" onClick={() => paper.current?.scrollIntoView({ behavior: "smooth", block: "start" })} className="num min-h-11 min-w-0 flex-1 truncate text-left text-[15px]"><b>{free ? `${kg(totals.g)} kg` : rupiah(totals.rp)}</b><span className="text-white/70">, {lines.length} jenis</span></button>
          <Button size="s" className="h-11" busy={busy} disabled={!ready} onClick={save}>Simpan</Button>
        </div>
      ) : null}

      <Sheet open={Boolean(saved)} onClose={reset} title={source === "BELI_LUAR" ? "Pembelian tersimpan" : "Setoran tersimpan"} footer={saved ? <><ButtonLink href={`/struk/${saved.code}`} variant="garis" size="l" icon={Printer} className="flex-1">Cetak</ButtonLink><Button size="l" icon={Plus} className="flex-1" onClick={reset}>{source === "BELI_LUAR" ? "Catat lagi" : "Setoran baru"}</Button></> : null}>
        {saved ? <Receipt d={saved} savingsRp={saved.savingsRp} className="rounded-[24px] bg-mist p-5" /> : null}
      </Sheet>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, Minus, Plus, Printer, RotateCcw, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api-client";
import { ScaleScreen, useLiveScale } from "@/components/kasir/live-scale";
import { Spinner } from "@/components/ui/button";
import { CV_CONFIDENT, GRADES, gradeLabel, lineTotal, MATERIALS, material, suggestPrice, type GradeCode } from "@/lib/market/catalog";
import { kg, rupiah, timeOnly } from "@/lib/format";
import { cn } from "@/lib/cn";
import { createListingAction } from "./actions";

export type ReceiptLine = { qr: string; category: string; grade: string; weightG: number; pricePerKg: number; total: number; listedAt: string };
type PhotoResult = { photoId: string; suggest: boolean; top: { label: string; p: number }[]; modelVersion: string | null; duplicateOf: { batchQr: string; distance: number } | null; cvReason: string | null };

/**
 * Meja kasir "Timbang barang". Berat datang dari timbangan, jenis disarankan kamera, harga diisi otomatis;
 * operator cukup memeriksa lalu menekan satu tombol.
 */
export function TimbangPos({ storeName, initial }: { storeName: string; initial: ReceiptLine[] }) {
  const [used, setUsed] = useState<Set<string>>(() => new Set());
  const scale = useLiveScale(used);
  const [flowStartedAt, setFlowStartedAt] = useState(() => new Date().toISOString());
  const [photo, setPhoto] = useState<PhotoResult | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [grade, setGrade] = useState<GradeCode>("B");
  const [price, setPrice] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<ReceiptLine[]>(initial);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reading = scale.reading;
  const effectivePrice = price ?? (category ? suggestPrice(category, grade) : 0);
  const total = reading && category ? lineTotal(reading.weightG, effectivePrice) : 0;
  const cam = photo?.top[0] ?? null;
  const camSure = Boolean(cam && cam.p >= CV_CONFIDENT);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(null), 6000);
    return () => clearTimeout(t);
  }, [justAdded]);

  const onPhoto = async (file: File) => {
    setUploading(true);
    setError(null);
    setPreview(URL.createObjectURL(file));
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api<PhotoResult>("/photos", { method: "POST", body: fd });
      setPhoto(r);
      if (r.top[0] && r.top[0].p >= CV_CONFIDENT && !category) {
        setCategory(r.top[0].label);
        setPrice(null);
      }
    } catch (e) {
      setError((e as Error).message);
      setPreview(null);
      setPhoto(null);
    } finally {
      setUploading(false);
    }
  };

  const reset = () => {
    setPhoto(null);
    setPreview(null);
    setCategory(null);
    setPrice(null);
    setError(null);
    setFlowStartedAt(new Date().toISOString());
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    if (!reading || !category || !photo) return;
    setSaving(true);
    setError(null);
    const r = await createListingAction({ readingId: reading.id, photoId: photo.photoId, category, grade, price: effectivePrice, flowStartedAt });
    setSaving(false);
    if (!r.ok) {
      setError(r.error);
      if (r.code === "READING_ALREADY_USED" || r.code === "READING_STALE") setUsed((u) => new Set(u).add(reading.id));
      return;
    }
    setUsed((u) => new Set(u).add(reading.id));
    setLines((l) => [r.data, ...l]);
    setJustAdded(r.data.qr);
    reset();
  };

  const missing = !reading ? "Tunggu berat stabil" : !photo ? "Ambil foto dulu" : !category ? "Pilih jenis barang" : null;
  const todayG = lines.reduce((s, l) => s + l.weightG, 0);
  const todayRp = lines.reduce((s, l) => s + l.total, 0);

  return (
    <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-4 p-3 md:p-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section aria-labelledby="judul-kasir" className="flex min-w-0 flex-col gap-4 rounded-[28px] bg-paper p-4 md:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 id="judul-kasir" className="text-[24px] font-semibold md:text-[28px]">
            Timbang barang
          </h1>
          <p className="text-[14px] text-graphite">
            {storeName}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-4">
            <ScaleScreen scale={scale} hint="Letakkan satu karung di timbangan. Angka muncul setelah stabil sekitar 2 detik." />

            <div className="flex flex-col gap-2">
              <h2 className="text-[15px] font-medium">Foto barang</h2>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" id="foto-barang" onChange={(e) => e.target.files?.[0] && onPhoto(e.target.files[0])} />
              {preview ? (
                <div className="relative overflow-hidden rounded-3xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="Foto barang yang akan dijual" className="aspect-[4/3] w-full object-cover" />
                  <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-2xl bg-paper/95 px-3 py-2 text-[14px]">
                    {uploading ? (
                      <span className="flex items-center gap-2">
                        <Spinner /> Kamera memeriksa jenis…
                      </span>
                    ) : cam ? (
                      <span className="flex min-w-0 items-center gap-2">
                        <Camera aria-hidden="true" className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          Kamera: {material(cam.label).label.toLowerCase()} {Math.round(cam.p * 100)}%{camSure ? "" : ", belum yakin"}
                        </span>
                      </span>
                    ) : (
                      <span>{photo?.cvReason ? "Kamera belum aktif. Pilih jenisnya sendiri." : "Kamera tidak memberi saran. Pilih jenisnya sendiri."}</span>
                    )}
                    <label htmlFor="foto-barang" className="flex shrink-0 cursor-pointer items-center gap-1 rounded-pill px-3 py-1.5 ring-1 ring-ink hover:bg-concrete">
                      <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" /> Ulang
                    </label>
                  </div>
                </div>
              ) : (
                <label htmlFor="foto-barang" className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-line bg-concrete/50 text-center hover:bg-concrete">
                  <ImagePlus aria-hidden="true" className="h-9 w-9" />
                  <span className="text-[17px] font-medium">Foto barang</span>
                  <span className="max-w-64 text-[13px] text-graphite">Kamera menebak jenisnya, dan foto ini yang dilihat pembeli.</span>
                </label>
              )}
              {photo?.duplicateOf ? (
                <p className="flex items-start gap-2 rounded-2xl bg-warn-bg px-3 py-2 text-[13px] text-warn">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> Foto ini sangat mirip barang {photo.duplicateOf.batchQr}. Pastikan ini karung yang berbeda.
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[15px] font-medium">Jenis barang</legend>
              <div className="grid grid-cols-2 gap-2">
                {MATERIALS.map((m) => {
                  const on = category === m.code;
                  const suggested = cam?.label === m.code;
                  return (
                    <button
                      key={m.code}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setCategory(m.code);
                        setPrice(null);
                      }}
                      className={cn(
                        "relative flex min-h-[76px] cursor-pointer flex-col items-start justify-center gap-0.5 rounded-2xl px-3 py-2 text-left transition-colors",
                        on ? "bg-ink text-paper" : "bg-concrete hover:bg-concrete-2",
                      )}
                    >
                      <span className="flex items-center gap-2 text-[15px] leading-tight font-medium">
                        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: m.color }} />
                        {m.label}
                      </span>
                      <span className={cn("line-clamp-1 text-[12px]", on ? "text-[#cfcfca]" : "text-graphite")}>{m.examples}</span>
                      {suggested ? (
                        <span className={cn("absolute top-1.5 right-1.5 flex items-center gap-1 rounded-pill px-1.5 py-0.5 text-[11px]", on ? "bg-paper/15" : "bg-paper")}>
                          <Camera aria-hidden="true" className="h-3 w-3" /> {Math.round((cam?.p ?? 0) * 100)}%
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[15px] font-medium">Kualitas</legend>
              <div className="grid grid-cols-3 gap-2">
                {GRADES.map((g) => (
                  <button
                    key={g.code}
                    type="button"
                    aria-pressed={grade === g.code}
                    onClick={() => {
                      setGrade(g.code);
                      setPrice(null);
                    }}
                    title={g.hint}
                    className={cn("h-12 cursor-pointer rounded-2xl text-[15px] font-medium transition-colors", grade === g.code ? "bg-ink text-paper" : "bg-concrete hover:bg-concrete-2")}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <p className="text-[12px] text-graphite">{GRADES.find((g) => g.code === grade)?.hint}</p>
            </fieldset>

            <div className="flex flex-col gap-2">
              <label htmlFor="harga" className="text-[15px] font-medium">
                Harga per kg
              </label>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setPrice(Math.max(0, effectivePrice - 50))} disabled={!category} className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl bg-concrete hover:bg-concrete-2 disabled:opacity-40" aria-label="Kurangi Rp50">
                  <Minus aria-hidden="true" className="h-5 w-5" />
                </button>
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[17px] text-graphite">Rp</span>
                  <input
                    id="harga"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={50}
                    disabled={!category}
                    value={category ? effectivePrice : ""}
                    onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
                    className="num h-12 w-full rounded-2xl bg-concrete pr-4 pl-12 text-right text-[20px] font-semibold outline-none focus:ring-2 focus:ring-ink disabled:opacity-60"
                  />
                </div>
                <button type="button" onClick={() => setPrice(effectivePrice + 50)} disabled={!category} className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl bg-concrete hover:bg-concrete-2 disabled:opacity-40" aria-label="Tambah Rp50">
                  <Plus aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>
              <p className="text-[12px] text-graphite">
                {category ? `Saran ${rupiah(suggestPrice(category, grade))} untuk ${material(category).short.toLowerCase()} kualitas ${gradeLabel(grade).toLowerCase()}.` : "Terisi otomatis setelah jenis dipilih."}
                {price !== null && category ? (
                  <button type="button" onClick={() => setPrice(null)} className="ml-1 cursor-pointer underline underline-offset-2">
                    Pakai saran
                  </button>
                ) : null}
              </p>
            </div>
          </div>
        </div>

        {error ? (
          <p role="alert" className="rounded-2xl bg-bad-bg px-4 py-3 text-[14px] text-bad">
            {error}
          </p>
        ) : null}

        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 mt-auto flex flex-col gap-3 border-t border-line bg-paper px-4 pt-3 pb-1 md:bottom-0 md:-mx-5 md:flex-row md:items-center md:px-5">
          <div className="flex flex-1 items-baseline justify-between gap-3 md:justify-start">
            <span className="num text-[15px] text-graphite">
              {reading ? kg(reading.weightG, 2) : "0,00"} kg × {rupiah(category ? effectivePrice : 0)}
            </span>
            <span className="num text-[26px] font-semibold">{rupiah(total)}</span>
          </div>
          <button
            type="button"
            onClick={submit}
            disabled={Boolean(missing) || saving}
            className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-pill bg-ink px-8 text-[17px] font-semibold text-paper hover:bg-[#333] disabled:cursor-not-allowed disabled:bg-[#b7b7b3] md:min-w-[300px]"
          >
            {saving ? <Spinner className="h-5 w-5" /> : <Check aria-hidden="true" className="h-5 w-5" />}
            {missing ?? "Masukkan ke toko"}
          </button>
        </div>
      </section>

      <aside aria-labelledby="struk" className="flex flex-col self-start rounded-[28px] bg-paper p-4 md:p-5 lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-104px)]">
        <div className="flex items-baseline justify-between gap-2 border-b border-dashed border-line pb-3">
          <h2 id="struk" className="text-[18px] font-semibold">
            Masuk toko hari ini
          </h2>
          <span className="text-[13px] text-graphite">{lines.length} karung</span>
        </div>
        {justAdded ? (
          <div role="status" className="mt-3 flex flex-col gap-2 rounded-2xl bg-ok-bg p-3 text-[14px] text-ok">
            <span className="flex items-center gap-2 font-medium">
              <Check aria-hidden="true" className="h-4 w-4" /> {justAdded} sudah tampil di toko
            </span>
            <span className="flex gap-3">
              <Link href={`/operator/label?codes=${justAdded}`} className="flex items-center gap-1 underline underline-offset-2">
                <Printer aria-hidden="true" className="h-3.5 w-3.5" /> Cetak label
              </Link>
              <Link href={`/barang/${justAdded}`} className="underline underline-offset-2">
                Lihat di toko
              </Link>
            </span>
          </div>
        ) : null}
        {lines.length === 0 ? (
          <p className="py-8 text-center text-[14px] text-graphite">Belum ada barang hari ini. Barang yang ditimbang muncul di sini.</p>
        ) : (
          <ul className="flex-1 divide-y divide-dashed divide-line overflow-y-auto">
            {lines.map((l) => (
              <li key={l.qr} className="flex items-start gap-3 py-2.5">
                <span aria-hidden="true" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: material(l.category).color }} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14px] font-medium">
                    {material(l.category).short}, {gradeLabel(l.grade).toLowerCase()}
                  </span>
                  <span className="num text-[12px] text-graphite">
                    {timeOnly(l.listedAt)}, {l.qr}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className="num text-[14px] font-medium">{kg(l.weightG, 2)} kg</span>
                  <span className="num text-[12px] text-graphite">{rupiah(l.total)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex flex-col gap-1 border-t border-dashed border-line pt-3 text-[14px]">
          <p className="flex justify-between">
            <span>Total berat</span>
            <span className="num font-medium">{kg(todayG, 2)} kg</span>
          </p>
          <p className="flex justify-between">
            <span>Nilai di toko</span>
            <span className="num font-semibold">{rupiah(todayRp)}</span>
          </p>
        </div>
      </aside>
    </main>
  );
}

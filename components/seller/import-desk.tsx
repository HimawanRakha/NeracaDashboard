"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CircleCheck, CircleHelp, ClipboardPaste, Download, FileSpreadsheet, FileUp, Layers, Scale, ShieldCheck, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { dateOnly, kg } from "@/lib/format";
import { guessLayout, kindsOf, readRows, type Columns, type Layout, type Problem } from "@/lib/import/match";
import { parseDelimited, readTables, TableError, type SheetTable } from "@/lib/import/read-table";
import type { ImportPreview, ImportResult } from "@/lib/import/save";
import { isMaterialCode, material, MATERIALS, type MaterialCode } from "@/lib/materials";
import { dayKey } from "@/lib/period";
import { MaterialImage } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Segments, Select, Textarea } from "@/components/ui/field";
import { toast, toastError } from "@/components/ui/toast";

type Doc = { label: string; tables: SheetTable[] };
type Choice = MaterialCode | "LEWATI";
const PICK = "[&_svg]:size-[1.2em] group/btn relative inline-flex h-14 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-leaf px-7 text-[16px] font-semibold text-white transition-colors hover:bg-leaf-deep has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand";
const MEMORY = "cyclesale.impor.jenis";
const day = (d: string) => dateOnly(new Date(`${d}T05:00:00Z`));
/** "4–24 Des 2026", atau "28 Nov–24 Des 2026" bila beda bulan. */
const span = (a: string, b: string) => (a === b ? day(a) : a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))}–${day(b)}` : a.slice(0, 4) === b.slice(0, 4) ? `${day(a).replace(/ \d{4}$/, "")}–${day(b)}` : `${day(a)}–${day(b)}`);
/** Pilihan jenis dari impor sebelumnya, supaya minggu depan tidak perlu mencocokkan lagi. */
const recall = (): Record<string, Choice> => { try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(MEMORY) ?? "{}")).filter((x): x is [string, Choice] => x[1] === "LEWATI" || isMaterialCode(x[1]))); } catch { return {}; } };

function Lines({ p }: { p: Problem }) {
  const shown = p.lines.slice(0, 6).join(", ");
  return <li><b className="font-semibold text-ink">{p.lines.length} baris {p.text}</b> <span className="num">({p.lines.length > 1 ? "baris" : "baris ke-"}{p.lines.length > 1 ? " " : ""}{shown}{p.lines.length > 6 ? ", …" : ""})</span></li>;
}

/** Memasukkan setoran dari aplikasi lain. Berkas dibaca di peramban; yang dikirim hanya tanggal, jenis, dan berat. */
export function ImportDesk() {
  const router = useRouter();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [sheet, setSheet] = useState(0);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [choice, setChoice] = useState<Record<string, Choice>>({});
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<ImportPreview | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const table = doc?.tables[sheet]?.rows;
  const { rows, problems } = useMemo(() => (table && layout ? readRows(table, layout, dayKey(new Date())) : { rows: [], problems: [] }), [table, layout]);
  const kinds = useMemo(() => kindsOf(rows), [rows]);
  const chosen = (name: string, guess: MaterialCode | null): Choice => choice[name.toLowerCase()] ?? guess ?? "LEWATI";
  const send = useMemo(() => {
    const map = new Map(kinds.map((k) => [k.name, chosen(k.name, k.guess)]));
    return rows.flatMap((r) => { const c = map.get(r.kind)!; return c === "LEWATI" ? [] : [{ d: r.d, c, g: r.g, r: r.r }]; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, kinds, choice]);
  const range = useMemo(() => { const d = send.map((r) => r.d).sort(); return d.length ? [d[0], d[d.length - 1]] : null; }, [send]);
  const ready = Boolean(layout && layout.cols.date >= 0 && (layout.wide.length || (layout.cols.kind >= 0 && layout.cols.weight >= 0)));

  const load = (d: Doc, at?: number) => {
    // Buku kerja sering punya lembar sampul: buka lembar pertama yang kolomnya dikenali.
    const guesses = d.tables.map((t) => guessLayout(t.rows));
    const i = at ?? Math.max(0, guesses.findIndex((g) => g.cols.date >= 0 && (g.wide.length || g.cols.weight >= 0)));
    setDoc(d); setSheet(i); setLayout(guesses[i]); setChoice(recall()); setPlan(null); setDone(null); setPasting(false);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const open = async (file: File | undefined) => {
    if (!file) return;
    try { load({ label: file.name.slice(0, 80), tables: await readTables(file.name, new Uint8Array(await file.arrayBuffer())) }); }
    catch (e) { toast(e instanceof TableError ? e.message : "Berkas ini tidak bisa dibaca. Coba simpan ulang sebagai CSV.", { kind: "galat" }); }
  };
  const paste = (raw: string) => {
    const t = parseDelimited(raw);
    if (t.filter((r) => r.length > 1).length < 1) return toast("Salin juga kolom tanggal, jenis, dan beratnya.", { kind: "galat" });
    load({ label: "Tempelan dari Excel", tables: [{ name: "Tempelan", rows: t }] });
  };
  const reset = () => { setDoc(null); setLayout(null); setPlan(null); setDone(null); setText(""); };

  useEffect(() => {
    if (!doc || done || !send.length) { setPlan(null); return; }
    const stop = new AbortController();
    const t = setTimeout(() => { api<ImportPreview>("/setoran/impor/cek", { method: "POST", json: { label: doc.label, rows: send }, signal: stop.signal }).then(setPlan).catch((e) => { if (!stop.signal.aborted) { setPlan(null); toastError(e); } }); }, 250);
    return () => { clearTimeout(t); stop.abort(); };
  }, [doc, send, done]);

  const save = async () => {
    setBusy(true);
    try {
      const r = await api<ImportResult>("/setoran/impor", { method: "POST", json: { label: doc!.label, rows: send } });
      try { localStorage.setItem(MEMORY, JSON.stringify({ ...recall(), ...Object.fromEntries(kinds.map((k) => [k.name.toLowerCase(), chosen(k.name, k.guess)])) })); } catch { /* penyimpanan peramban penuh atau dimatikan */ }
      setDone(r);
      router.refresh();
      requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };

  if (done) return (
    <div ref={top} className="flex scroll-mt-20 flex-col items-start gap-7 rounded-[32px] rounded-tr-[96px] bg-lime-soft p-7 sm:p-10">
      <CircleCheck className="size-12 text-leaf" strokeWidth={1.75} aria-hidden />
      <div role="status"><h2 className="num text-[clamp(2rem,4.6vw,3.2rem)] leading-none font-bold tracking-[-0.05em] text-pine">{kg(done.totalG)} kg</h2><p className="pt-2 text-[17px]">masuk ke stok dari {done.rows.toLocaleString("id-ID")} baris</p></div>
      <ul className="flex flex-wrap gap-x-8 gap-y-5">{done.materials.map((m) => <li key={m.code} className="flex items-center gap-3"><span className="h-12 w-15"><MaterialImage code={m.code} sizes="70px" /></span><span><b className="num block">{kg(m.grams)} kg</b><span className="text-[14.5px] text-slate">{material(m.code).short}</span></span></li>)}</ul>
      <div className="flex flex-wrap gap-3"><ButtonLink href="/kelola/stok" size="l" arrow>Lihat stok</ButtonLink><Button size="l" variant="putih" icon={FileUp} onClick={reset}>Impor lagi</Button></div>
      <p className="max-w-[58ch] text-[15px] text-slate">Sebagian sudah terjual sebelum memakai CycleSale? Timbang ulang lewat <Link href="/kelola/stok" className="font-semibold text-leaf underline underline-offset-4">opname</Link> supaya stoknya pas.</p>
    </div>
  );

  if (!doc || !layout) return (
    <div ref={top} className="grid scroll-mt-20 gap-x-12 gap-y-10 lg:grid-cols-[1.35fr_1fr] lg:items-center">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void open(e.dataTransfer.files[0]); }}
        className={cn("flex min-h-[340px] flex-col items-center justify-center gap-6 rounded-[32px] rounded-tr-[96px] p-7 text-center transition-colors", over ? "bg-lime" : "bg-lime-soft")}
      >
        {pasting ? (
          <div className="flex w-full max-w-[520px] flex-col gap-4 text-left">
            <Field label="Tempel di sini" hint="Blok sel di Excel, tekan Ctrl+C, lalu tempel.">{(p) => <Textarea {...p} autoFocus rows={7} value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => { e.preventDefault(); paste(e.clipboardData.getData("text/plain")); }} className="bg-white" />}</Field>
            <div className="flex gap-3"><Button variant="putih" onClick={() => setPasting(false)}>Kembali</Button><Button disabled={!text.trim()} onClick={() => paste(text)}>Baca tempelan</Button></div>
          </div>
        ) : (
          <>
            <span className="grid size-18 place-items-center rounded-full bg-white text-leaf shadow-soft"><FileSpreadsheet className="size-8" strokeWidth={1.75} aria-hidden /></span>
            <div><p className="text-[22px] font-semibold tracking-[-0.03em]">Taruh berkasnya di sini</p><p className="pt-1 text-slate">Excel (.xlsx) atau CSV</p></div>
            <div className="flex flex-wrap justify-center gap-3">
              <label className={PICK}><FileUp aria-hidden />Pilih berkas<input type="file" accept=".xlsx,.csv,.tsv,.txt,.xls,text/csv" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} /></label>
              <Button size="l" variant="putih" icon={ClipboardPaste} onClick={() => setPasting(true)}>Tempel dari Excel</Button>
            </div>
          </>
        )}
      </div>
      <div className="flex flex-col gap-7">
        <div>
          <h2 className="pb-4 text-[18px] font-semibold tracking-[-0.02em]">Yang dibaca cuma tiga</h2>
          <ul className="flex flex-col gap-3">
            {([[CalendarDays, "Tanggal", "03/12/2026"], [Layers, "Jenis sampah", "Botol PET bening"], [Scale, "Berat", "1,5 kg"]] as const).map(([Icon, name, sample]) => <li key={name} className="flex items-center gap-4 border-b border-line pb-3"><Icon className="size-5.5 text-leaf" aria-hidden /><span className="flex-1 font-semibold">{name}</span><span className="num text-slate">{sample}</span></li>)}
          </ul>
        </div>
        <p className="flex items-start gap-3 text-slate"><ShieldCheck className="mt-0.5 size-5.5 shrink-0 text-leaf" aria-hidden />Berkas dibuka di perangkat ini. Nama nasabah tidak dikirim.</p>
        <ButtonLink href="/api/v1/setoran/impor/contoh" variant="halus" icon={Download} className="self-start">Unduh berkas contoh</ButtonLink>
      </div>
    </div>
  );

  const setCol = (key: keyof Columns, v: number) => setLayout({ ...layout, wide: [], cols: { ...layout.cols, [key]: v } });
  const sum = plan?.totalG ?? send.reduce((a, r) => a + r.g, 0);
  const skipped = [plan?.repeated ? `${plan.repeated} baris sudah pernah masuk` : null, plan?.counted ? `${plan.counted} baris sudah ikut tertimbang saat opname` : null].filter(Boolean) as string[];
  const columns = (
    <div className="grid gap-4 sm:grid-cols-2">
      {([["date", "Tanggal"], ["kind", "Jenis"], ["weight", "Berat"]] as const).filter(([k]) => !layout.wide.length || k === "date").map(([key, name]) => (
        <Field key={key} label={`Kolom ${name.toLowerCase()}`} error={layout.cols[key] < 0 ? "Belum dikenali" : null}>{(p) => <Select {...p} value={layout.cols[key]} onChange={(e) => setCol(key, Number(e.target.value))}><option value={-1}>Pilih kolom</option>{layout.names.map((n, i) => <option key={i} value={i}>{n}</option>)}</Select>}</Field>
      ))}
      <div><p className="pb-1.5 text-[14.5px] font-semibold">Satuan berat</p><Segments label="Satuan berat" value={layout.grams ? "g" : "kg"} onChange={(v) => setLayout({ ...layout, grams: v === "g" })} options={[{ value: "kg", label: "Kilogram" }, { value: "g", label: "Gram" }]} /></div>
    </div>
  );
  return (
    <div ref={top} className="grid scroll-mt-20 items-start gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-8">
        <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-mist p-3 pl-4">
          <FileSpreadsheet className="size-6 shrink-0 text-leaf" aria-hidden />
          <p className="min-w-0 flex-1 truncate font-semibold" title={doc.label}>{doc.label}</p>
          {doc.tables.length > 1 ? <Select aria-label="Lembar" className="h-11 bg-white" value={sheet} onChange={(e) => load(doc, Number(e.target.value))}>{doc.tables.map((t, i) => <option key={t.name} value={i}>{t.name}</option>)}</Select> : null}
          <Button size="s" variant="putih" className="h-11" onClick={reset}>Ganti</Button>
        </div>
        {!ready ? <section><h2 className="pb-4 text-[18px] font-semibold tracking-[-0.02em]">Tunjukkan kolomnya</h2>{columns}</section> : null}
        {kinds.length ? (
          <section>
            <h2 className="pb-2 text-[18px] font-semibold tracking-[-0.02em]">Cocokkan jenisnya</h2>
            <ul>
              {kinds.map((k) => {
                const c = chosen(k.name, k.guess);
                return (
                  <li key={k.name} className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-b border-line py-3 sm:grid-cols-[56px_minmax(0,1fr)_220px]">
                    <span className="grid h-12 place-items-center">{isMaterialCode(c) ? <MaterialImage code={c} sizes="64px" /> : <CircleHelp className="size-7 text-slate" strokeWidth={1.75} aria-hidden />}</span>
                    <span className="min-w-0"><span className="block truncate font-semibold" title={k.name}>{k.name}</span><span className="num block text-[14px] text-slate">{kg(k.g)} kg, {k.n} baris</span></span>
                    <div className="max-sm:col-span-2"><Select aria-label={`Jenis untuk ${k.name}`} value={c} onChange={(e) => setChoice((x) => ({ ...x, [k.name.toLowerCase()]: e.target.value as Choice }))} className={c === "LEWATI" ? "text-slate" : undefined}>
                      {MATERIALS.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
                      <option value="LEWATI">Lewati, tidak dijual</option>
                    </Select></div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        {ready ? <details className="group"><summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-full bg-mist px-5 font-semibold hover:bg-ghost [&::-webkit-details-marker]:hidden"><SlidersHorizontal className="size-5" aria-hidden />Ubah kolom</summary><div className="pt-5">{columns}</div></details> : null}
      </div>

      <div className="flex flex-col gap-5 rounded-[28px] bg-white p-6 shadow-lift lg:sticky lg:top-8">
        <div aria-live="polite"><p className="num text-[44px] leading-none font-bold tracking-[-0.055em]">{kg(sum)}<span className="ml-1 text-[22px] tracking-[-0.02em]">kg</span></p><p className="pt-2 text-slate">{plan ? `${plan.rows.toLocaleString("id-ID")} baris baru` : `${send.length.toLocaleString("id-ID")} baris`}{range ? `, ${span(range[0], range[1])}` : ""}</p></div>
        {plan?.materials.length ? <ul className="flex flex-col gap-2.5">{plan.materials.map((m) => <li key={m.code} className="flex items-center gap-3 text-[15px]"><span className="size-3 rounded-full" style={{ background: material(m.code).color }} aria-hidden /><span className="flex-1">{material(m.code).short}</span><b className="num">{kg(m.grams)} kg</b></li>)}</ul> : null}
        {skipped.length || problems.length ? (
          <div className="rounded-[20px] bg-mist p-4 text-[14.5px] text-slate">
            <p className="flex items-center gap-2 pb-1.5 font-semibold text-ink"><TriangleAlert className="size-4.5 text-amber" aria-hidden />Dilewati</p>
            <ul className="flex flex-col gap-1">{skipped.map((s) => <li key={s}><b className="font-semibold text-ink">{s}</b></li>)}{problems.map((p) => <Lines key={p.text} p={p} />)}</ul>
          </div>
        ) : null}
        <Button size="l" busy={busy} disabled={!plan?.rows} onClick={save}>{plan && !plan.rows ? "Tidak ada baris baru" : "Masukkan ke stok"}</Button>
      </div>
    </div>
  );
}

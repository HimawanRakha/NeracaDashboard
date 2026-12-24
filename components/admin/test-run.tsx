"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Camera, Check, CircleCheck, CircleX, Flag, Hand } from "lucide-react";
import { CountRows } from "@/components/quality/count-rows";
import { Ago, Empty, Note } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";
import { toGrams } from "@/components/scale/use-scale";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { kg } from "@/lib/format";
import { TIER_LABEL } from "@/lib/labels";
import { material } from "@/lib/materials";
import { cleanPctOf, EMPTY_COUNTS, totalOf, type Counts } from "@/lib/quality/counts";
import type { TestDetail } from "@/lib/testing";

type Rec = TestDetail["records"][number];
const show = (v: unknown): string => (v === null || v === undefined ? "–" : typeof v === "object" ? Object.values(v as object).join(", ") : String(v));

/** Setiap kasus uji: yang diharapkan, yang terjadi, dan hasilnya. */
export function CaseTable({ kind, records }: { kind: string; records: Rec[] }) {
  const cell = (r: Rec): [string, string, string] => {
    if (kind === "KALIBRASI_TIMBANGAN") { const e = r.expected as { loadG: number; limitG: number }, a = r.actual as { valueG: number; errorG: number }; return [`Beban ${kg(e.loadG)} kg`, `${kg(e.loadG)} kg ± ${kg(e.limitG)} kg`, `${kg(a.valueG)} kg (${a.errorG > 0 ? "+" : ""}${a.errorG} g)`]; }
    if (kind === "AKURASI_AI") { const e = r.expected as { cleanPct: number; tier: string }, a = r.actual as { cleanPct: number; tier: string; engine?: string }; return [r.label, `${e.cleanPct}% bersih, ${TIER_LABEL[e.tier].toLowerCase()}`, `${a.cleanPct}% bersih, ${TIER_LABEL[a.tier].toLowerCase()} (${a.engine === "GEMINI" ? "Gemini" : "lokal"})`]; }
    return [r.label, show(r.expected), show(r.actual)];
  };
  const head = kind === "KALIBRASI_TIMBANGAN" ? ["Beban acuan", "Batas", "Angka timbangan"] : kind === "AKURASI_AI" ? ["Sampel", "Pilah manual", "Jawaban AI"] : ["Kasus", "Seharusnya", "Hasil"];
  return (
    <div className="overflow-x-auto">
      <table className="num w-full min-w-[560px] border-collapse text-[15px]">
        <thead><tr className="text-left text-[14px] text-slate">{head.map((h) => <th key={h} className="border-b border-line py-2.5 pr-4 font-normal">{h}</th>)}<th className="border-b border-line py-2.5 text-right font-normal">Lolos</th></tr></thead>
        <tbody>{records.map((r) => { const [a, b, c] = cell(r); return <tr key={r.seq}><td className="border-b border-line py-2.5 pr-4 font-medium">{a}</td><td className="border-b border-line py-2.5 pr-4 text-slate">{b}</td><td className="border-b border-line py-2.5 pr-4">{c}</td><td className="border-b border-line py-2.5 text-right">{r.pass ? <CircleCheck className="ml-auto size-5 text-leaf" aria-label="Lolos" /> : <CircleX className="ml-auto size-5 text-red" aria-label="Tidak lolos" />}</td></tr>; })}</tbody>
      </table>
    </div>
  );
}

function Finish({ id, count, min }: { id: string; count: number; min: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return <Button size="l" variant="gelap" icon={Flag} busy={busy} disabled={count < min} onClick={async () => { setBusy(true); try { await api(`/uji/${id}`, { method: "POST", json: { aksi: "selesai" } }); router.refresh(); } catch (e) { toastError(e); } finally { setBusy(false); } }}>{count < min ? `Butuh ${min - count} data lagi` : "Selesaikan uji"}</Button>;
}

/** Kalibrasi: letakkan beban acuan, tulis beratnya, lalu simpan bersama angka timbangan. */
export function CalibrationDesk({ run }: { run: TestDetail }) {
  const router = useRouter();
  const [load, setLoad] = useState("");
  const [live, setLive] = useState<{ online: boolean; weight: { id: string; value: number } | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const station = run.station?.id;
  useEffect(() => {
    if (!station) return;
    let dead = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => { try { const r = await api<typeof live>(`/perangkat/${station}`); if (!dead) setLive(r); } catch { if (!dead) setLive({ online: false, weight: null }); } if (!dead) timer = setTimeout(tick, 1200); };
    void tick();
    return () => { dead = true; clearTimeout(timer); };
  }, [station]);
  const g = toGrams(load);
  return (
    <form onSubmit={async (e) => { e.preventDefault(); if (!g || !live?.weight) return; setBusy(true); try { await api(`/uji/${run.id}`, { method: "POST", json: { aksi: "beban", loadG: g } }); setLoad(""); setLive({ ...live, weight: null }); router.refresh(); } catch (err) { toastError(err); } finally { setBusy(false); } }} className="grid gap-6 rounded-[32px] bg-mist p-5 sm:p-7 md:grid-cols-2">
      <div className="flex flex-col justify-center rounded-[24px] bg-pine-deep px-6 py-7 text-white">
        <p className="flex items-center gap-2.5 text-[15px] font-semibold"><span aria-hidden className={cn("size-2.5 rounded-full", live?.online ? "animate-denyut bg-lime" : "bg-white/35")} />{run.station?.id} {run.station?.name}</p>
        <p className="flex items-baseline gap-3 pt-3" aria-live="polite"><span className={cn("num text-[clamp(2.8rem,7vw,4.2rem)] leading-none font-bold tracking-[-0.05em]", live?.weight ? "text-lime" : "text-white/25")}>{kg(live?.weight?.value ?? 0)}</span><span className="text-[22px] font-semibold text-white/60">kg</span></p>
        <p className="pt-3 text-[15px] text-white/70">{live?.weight ? "Angka sudah diam" : live?.online ? "Letakkan beban acuan" : "Timbangan belum tersambung"}</p>
      </div>
      <div className="flex flex-col justify-between gap-5"><Field label="Berat sebenarnya" hint="Batas galat 0,5% atau 20 gram, mana yang lebih besar">{(p) => <Input {...p} unit="kg" inputMode="decimal" autoComplete="off" value={load} onChange={(e) => setLoad(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 8))} className="bg-white" />}</Field><div className="flex flex-wrap gap-2.5"><Button type="submit" size="l" icon={Check} busy={busy} disabled={!g || !live?.weight}>Simpan</Button><Finish id={run.id} count={run.records.length} min={3} /></div></div>
    </form>
  );
}

export type Candidate = { id: string; code: string; unit: string; at: Date; photos: string[] };
/** Akurasi AI: penguji memilah sampel yang sama dengan tangan. Jawaban AI baru tampil setelah hitungannya disimpan. */
export function AccuracyDesk({ run, candidates }: { run: TestDetail; candidates: Candidate[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<Candidate | null>(null);
  const [counts, setCounts] = useState<Counts>(EMPTY_COUNTS);
  const [busy, setBusy] = useState(false);
  const n = totalOf(counts);
  const save = async () => {
    setBusy(true);
    try { const r = await api<{ actual: { cleanPct: number }; pass: boolean }>(`/uji/${run.id}`, { method: "POST", json: { aksi: "sampel", checkId: open!.id, counts } }); toast(`AI menjawab ${r.actual.cleanPct}%, tingkatnya ${r.pass ? "sama" : "berbeda"}`); setOpen(null); router.refresh(); } catch (err) { toastError(err); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-5">
      <Note action={<Finish id={run.id} count={run.records.length} min={10} />}>Pilah sampelnya dengan tangan, lalu isi jumlah di tiap tumpukan.</Note>
      {candidates.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {candidates.map((c) => (
            <li key={c.id} className="flex flex-col gap-4 rounded-[28px] bg-white p-4 shadow-soft ring-1 ring-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="aspect-4/3 overflow-hidden rounded-[18px] bg-mist"><img src={`/api/v1/foto/${c.photos[0]}`} alt={`Sampel ${material(c.code).name}`} className="size-full object-cover" loading="lazy" /></div>
              <div className="flex items-end justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{material(c.code).name}</p><p className="truncate text-[14.5px] text-slate">{c.unit}, <Ago at={c.at} /></p></div><Button size="s" variant="halus" className="h-11" icon={Hand} onClick={() => { setCounts(EMPTY_COUNTS); setOpen(c); }}>Isi</Button></div>
            </li>
          ))}
        </ul>
      ) : <Empty icon={Camera} title="Belum ada sampel yang dinilai AI">Sampel muncul di sini setelah pemasok memakai penilaian foto di halaman stok.</Empty>}
      <Sheet open={open !== null} onClose={() => setOpen(null)} title="Hasil pilah tangan" wide footer={<Button size="l" icon={Check} busy={busy} disabled={!n} onClick={() => void save()} className="w-full">Simpan</Button>}>
        {open ? <div className="grid items-start gap-6 sm:grid-cols-2"><div className="flex flex-col gap-2">{open.photos.map((id) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={id} src={`/api/v1/foto/${id}`} alt={`Sampel ${material(open.code).name}`} className="w-full rounded-[20px] bg-mist object-contain" />
        ))}</div><div><p className="num text-[44px] leading-none font-bold tracking-[-0.05em]">{n ? cleanPctOf(counts) : 0}%</p><p className="pt-1 pb-2 text-slate">bersih dari <span className="num">{n}</span> barang</p><CountRows counts={counts} onChange={setCounts} editing /></div></div> : null}
      </Sheet>
    </div>
  );
}

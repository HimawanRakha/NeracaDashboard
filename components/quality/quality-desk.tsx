"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Camera, Check, CircleAlert, ImagePlus, Images, Layers, LoaderCircle, PencilLine, RefreshCw, Smartphone, Sparkles, Sun, Trash2, type LucideIcon } from "lucide-react";
import { useScale } from "@/components/scale/use-scale";
import { Note, TierTag } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import type { CheckView } from "@/lib/checks";
import { cn } from "@/lib/cn";
import { GAMBAR } from "@/lib/gambar";
import { itemColor, material, type MaterialCode } from "@/lib/materials";
import { cleanPctOf, EMPTY_COUNTS, REASON_TEXT, sameCounts, totalOf, type Counts, type Part } from "@/lib/quality/counts";
import { tierFor, type Rules } from "@/lib/rules-shared";
import { CountBar, CountRows } from "./count-rows";
import { MoistureBox, moistureBody, type Moisture } from "./moisture-box";
import { PhoneLink } from "./phone-link";
import { FRAME_TEXT, PHOTO_TYPES, shrink, type Shot } from "./shrink";
import { Webcam } from "./webcam";

const TIPS: [LucideIcon, string][] = [[Layers, "Sebar satu lapis di baki"], [ArrowDownToLine, "Foto lurus dari atas"], [Sun, "Cari tempat terang"]];

function Chips({ title, parts, dots }: { title: string; parts: Part[]; dots?: boolean }) {
  if (!parts.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2"><h3 className="w-16 text-[15px] text-slate">{title}</h3>{parts.slice(0, 5).map((p) => <span key={p.name} className="flex h-9 items-center gap-2 rounded-full bg-mist px-3.5 text-[15px] font-semibold">{dots ? <span aria-hidden className="size-3 rounded-full ring-1 ring-ink/10" style={{ background: itemColor(p.name) }} /> : null}<span className={dots ? "first-letter:uppercase" : ""}>{p.name}</span><span className="num text-slate">{p.count}</span></span>)}</div>
  );
}

/** Tombol sumber foto: ikon besar dengan satu dua kata. */
function Source({ icon: Icon, label, onClick, main }: { icon: LucideIcon; label: string; onClick: () => void; main?: boolean }) {
  return <button type="button" onClick={onClick} className={cn("group flex h-16 min-w-0 flex-1 items-center justify-center gap-3 rounded-full px-4 font-semibold transition-colors", main ? "bg-leaf text-white hover:bg-leaf-deep" : "bg-mist hover:bg-ghost")}><Icon className={cn("size-5.5 shrink-0", !main && "text-leaf")} aria-hidden /><span className="truncate">{label}</span></button>;
}

export function QualityDesk({ code, back, initial, tiers, moistureMax, gemini }: { code: MaterialCode; back: string; initial: CheckView | null; tiers: Pick<Rules, "tierBersihPct" | "tierCukupPct">; moistureMax: number; gemini: boolean }) {
  const m = material(code), router = useRouter();
  const [view, setView] = useState(initial);
  const [sending, setSending] = useState<{ key: number; url: string }[]>([]);
  const [acting, setActing] = useState(false);
  const [webcam, setWebcam] = useState(false), [phone, setPhone] = useState(false), [touch, setTouch] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [warn, setWarn] = useState<Shot | null>(null);
  const [counts, setCounts] = useState<Counts>(initial?.result?.counts ?? EMPTY_COUNTS);
  const [editing, setEditing] = useState(false), [moisture, setMoisture] = useState<Moisture | null>(null), [saving, setSaving] = useState(false);
  const scale = useScale(m.needsMoisture);
  const file = useRef<HTMLInputElement>(null), snap = useRef<HTMLInputElement>(null);
  const live = useRef(view);
  live.current = view;
  useEffect(() => setTouch(window.matchMedia("(pointer: coarse)").matches), []);

  // Hasil AI yang baru menggantikan hitungan di layar; koreksi petugas dibuat setelah semua foto dinilai.
  const ai = view?.result ?? null;
  const aiKey = ai ? JSON.stringify(ai.counts) : "";
  useEffect(() => { if (aiKey) { setCounts(JSON.parse(aiKey) as Counts); setEditing(false); } }, [aiKey]);

  const starting = useRef<Promise<CheckView> | null>(null);
  const ensure = useCallback(async () => {
    if (live.current) return live.current;
    starting.current ??= api<CheckView>("/mutu", { method: "POST", json: { materialCode: code } }).finally(() => { starting.current = null; });
    const v = await starting.current;
    live.current = v;
    setView(v);
    return v;
  }, [code]);

  const send = useCallback(async (shot: Shot) => {
    const key = Date.now() + Math.random();
    setWarn(null); setWebcam(false); setFocus(null);
    setSending((s) => [...s, { key, url: shot.url }]);
    try {
      const c = await ensure();
      const v = await api<CheckView>(`/mutu/${c.id}/foto`, { method: "POST", body: shot.blob, headers: { "Content-Type": shot.blob.type || "image/jpeg" } });
      setView(v); setFocus(v.photos.at(-1)?.id ?? null);
    } catch (e) { toastError(e); } finally { setSending((s) => s.filter((x) => x.key !== key)); }
  }, [ensure]);
  // Foto yang gelap atau buram ditanyakan dulu, supaya tidak menunggu jawaban AI yang pasti gagal.
  const take = useCallback((shot: Shot) => { if (shot.problem) { setWebcam(false); setWarn(shot); } else void send(shot); }, [send]);
  const pick = async (files: FileList | null) => { for (const f of [...(files ?? [])].slice(0, live.current?.left ?? 3)) take(await shrink(f)); };

  const photos = view?.photos ?? [];
  const waiting = sending.length > 0 || photos.some((p) => p.result.state === "JALAN");
  const id = view?.id, poll = Boolean(id) && (phone || photos.some((p) => p.result.state === "JALAN"));
  const seen = useRef(photos.length);
  useEffect(() => {
    if (!poll) return;
    let dead = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => { try { const v = await api<CheckView>(`/mutu/${id}`); if (!dead) setView(v); } catch { /* dicoba lagi */ } if (!dead) timer = setTimeout(tick, 1200); };
    timer = setTimeout(tick, 900);
    return () => { dead = true; clearTimeout(timer); };
  }, [poll, id]);
  // Foto dari HP masuk: tutup lembar QR dan tampilkan fotonya.
  useEffect(() => { if (photos.length > seen.current && phone) { setPhone(false); setFocus(photos.at(-1)!.id); toast("Foto dari HP masuk"); } seen.current = photos.length; }, [photos, phone]);

  const act = async (path: string, method: "POST" | "DELETE") => { if (acting) return; setActing(true); try { setView(await api<CheckView>(`/mutu/${id}/foto/${path}`, { method })); setFocus(null); } catch (e) { toastError(e); } finally { setActing(false); } };
  const current = photos.find((p) => p.id === focus) ?? photos.at(-1) ?? null;
  const upload = sending.at(-1) ?? null;
  const total = totalOf(counts), pct = cleanPctOf(counts);
  const failed = photos.length > 0 && !ai && !waiting;
  const aiOff = failed && photos.every((p) => p.result.state === "GAGAL" && p.result.reason === "ai_mati");
  const manual = editing || aiOff;
  const showResult = Boolean(ai) || manual;
  const full = (view?.left ?? 3) <= sending.length;

  const save = async () => {
    setSaving(true);
    try {
      const r = await api<{ cleanPct: number }>(`/mutu/${id}/simpan`, { method: "POST", json: { counts, moisture: moistureBody(moisture) } });
      toast(`Mutu ${m.short} tersimpan, ${r.cleanPct}% bersih`);
      router.push(back); router.refresh();
    } catch (e) { toastError(e); setSaving(false); }
  };

  return (
    <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section aria-label="Foto sampel" className="lg:sticky lg:top-8">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[32px] bg-mist">
          {webcam ? <Webcam onShot={take} onClose={() => setWebcam(false)} onFail={(why) => { setWebcam(false); toastError(new Error(why)); }} />
            : warn ? (
              // eslint-disable-next-line @next/next/no-img-element
              <><img src={warn.url} alt="Foto yang baru diambil" className="size-full object-cover" /><div className="absolute inset-0 grid place-items-center bg-pine-deep/55 p-6"><div className="flex flex-col items-center gap-5 text-center text-white"><CircleAlert className="size-11 text-lime" aria-hidden /><p className="text-[22px] font-semibold">{FRAME_TEXT[warn.problem!]}</p><div className="flex flex-wrap justify-center gap-2.5"><Button variant="putih" icon={RefreshCw} onClick={() => { setWarn(null); if (touch) snap.current?.click(); }}>Foto ulang</Button><Button className="bg-white/15 hover:bg-white/25" onClick={() => void send(warn)}>Tetap pakai</Button></div></div></div></>
            ) : upload || current ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={upload ? upload.key : current!.id} src={upload ? upload.url : `/api/v1/foto/${current!.id}`} alt={`Foto sampel ${m.short}`} className="size-full object-cover" />
                {upload || current!.result.state === "JALAN" ? <><span aria-hidden className="absolute inset-0 animate-pindai border-b-3 border-lime bg-linear-to-t from-lime/35 to-transparent to-30%" /><p role="status" className="absolute bottom-5 left-5 flex h-11 items-center gap-2.5 rounded-full bg-white px-4.5 font-semibold shadow-soft"><Sparkles className="size-4.5 text-leaf" aria-hidden />{upload ? "Mengirim foto" : "AI sedang menghitung"}</p></>
                  : current!.result.state === "GAGAL" ? <div className="absolute inset-x-5 bottom-5 flex flex-wrap items-center gap-3 rounded-[24px] bg-white p-3.5 pl-5 shadow-soft"><CircleAlert className="size-5 text-amber" aria-hidden /><p className="flex-1 font-semibold">{REASON_TEXT[current!.result.reason]}</p><Button size="s" variant="halus" className="h-11" icon={RefreshCw} onClick={() => void act(current!.id, "POST")}>Nilai lagi</Button></div>
                  : null}
                {current && !upload ? <button type="button" aria-label="Hapus foto ini" disabled={acting} onClick={() => void act(current.id, "DELETE")} className="absolute top-5 right-5 grid size-11 place-items-center rounded-full bg-white/90 transition-colors hover:bg-red-soft hover:text-red">{acting ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Trash2 className="size-5" aria-hidden />}</button> : null}
              </>
            ) : <Image src={GAMBAR["baki"].src} width={GAMBAR["baki"].width} height={GAMBAR["baki"].height} alt="Botol disebar satu lapis di baki lalu difoto dari atas dengan HP" priority sizes="(min-width:1024px) 600px, 92vw" className="size-full object-contain p-[7%]" />}
        </div>

        {photos.length ? (
          <ul className="flex gap-2.5 pt-3.5">
            {photos.map((p, i) => <li key={p.id}><button type="button" aria-label={`Foto ${i + 1}`} aria-current={p.id === current?.id} onClick={() => setFocus(p.id)} className={cn("relative block h-16 w-21 overflow-hidden rounded-2xl ring-offset-2 transition-shadow", p.id === current?.id && "ring-3 ring-leaf")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/v1/foto/${p.id}`} alt="" className="size-full object-cover" />
              <span aria-hidden className={cn("absolute right-1.5 bottom-1.5 grid size-5.5 place-items-center rounded-full", p.result.state === "SIAP" ? "bg-leaf text-white" : p.result.state === "GAGAL" ? "bg-amber text-ink" : "bg-white")}>{p.result.state === "SIAP" ? <Check className="size-3.5" strokeWidth={3} /> : p.result.state === "GAGAL" ? <CircleAlert className="size-3.5" /> : <RefreshCw className="size-3 animate-spin" />}</span>
            </button></li>)}
          </ul>
        ) : null}

        {!webcam && !warn && !full ? (
          <div className="flex gap-2.5 pt-4">
            {touch ? <><Source icon={Camera} label={photos.length ? "Tambah foto" : "Ambil foto"} main={!photos.length} onClick={() => snap.current?.click()} /><Source icon={Images} label="Galeri" onClick={() => file.current?.click()} /></>
              : <><Source icon={Smartphone} label="Pakai HP" main={!photos.length} onClick={() => setPhone(true)} /><Source icon={Camera} label="Kamera" onClick={() => setWebcam(true)} /><Source icon={ImagePlus} label="Pilih foto" onClick={() => file.current?.click()} /></>}
          </div>
        ) : null}
        <input ref={file} type="file" accept={PHOTO_TYPES} multiple hidden aria-label="Pilih foto sampel" onChange={(e) => { void pick(e.target.files); e.target.value = ""; }} />
        <input ref={snap} type="file" accept={PHOTO_TYPES} capture="environment" hidden aria-label="Ambil foto sampel" onChange={(e) => { void pick(e.target.files); e.target.value = ""; }} />
        {gemini ? <p className="pt-3.5 text-[14px] text-slate">Foto dinilai Google Gemini. Jangan sampai ada orang di foto.</p> : null}
      </section>

      <section aria-label="Hasil" aria-live="polite">
        {!photos.length && !upload ? (
          <ul className="flex flex-col">{TIPS.map(([Icon, text]) => <li key={text} className="flex items-center gap-5 border-b border-line py-6 first:pt-0 last:border-0"><span className="grid size-16 shrink-0 place-items-center rounded-full bg-lime-soft"><Icon className="size-7 text-leaf" aria-hidden /></span><p className="text-[21px] font-semibold tracking-[-0.02em]">{text}</p></li>)}</ul>
        ) : showResult ? (
          <div className="flex flex-col gap-6">
            <div>
              <div className="flex items-end justify-between gap-4"><p className="num text-[clamp(4.5rem,9vw,6.4rem)] leading-[0.86] font-bold tracking-[-0.06em]">{total ? pct : 0}<span className="text-[0.5em]">%</span></p>{total ? <TierTag tier={tierFor(pct, tiers)} className="mb-2 h-9 px-4 text-[15px]" /> : null}</div>
              <p className="pt-3 text-[17px] text-slate">bersih dari <span className="num">{total}</span> {ai?.engine === "LOKAL" && sameCounts(ai.counts, counts) ? "bagian foto" : "barang"}</p>
              <CountBar counts={counts} className="mt-4" />
            </div>
            {aiOff && !editing ? <Note kind="awas">AI sedang tidak bisa dipakai. Hitung barang di baki, lalu isi di bawah.</Note> : ai?.engine === "LOKAL" ? <Note kind="awas">Perkiraan kasar dari AI lokal karena Gemini tidak tersambung. Cocokkan dengan baki sebelum disimpan.</Note> : null}
            <div>
              <CountRows counts={counts} onChange={setCounts} editing={manual} others={ai?.others} />
              {ai ? <div className="flex items-center justify-between gap-3 pt-3"><p className="text-[14.5px] text-slate">{ai.engine === "GEMINI" ? "Dihitung AI Gemini" : "Dihitung AI lokal"} dalam <span className="num">{Math.max(1, Math.round(ai.ms / 1000))}</span> detik</p><Button size="s" variant="halus" className="h-11" icon={editing ? Check : PencilLine} onClick={() => setEditing((e) => !e)}>{editing ? "Selesai" : "Perbaiki"}</Button></div> : null}
            </div>
            {ai && (ai.colors.length || ai.brands.length) ? <div className="flex flex-col gap-3"><Chips title="Warna" parts={ai.colors} dots /><Chips title="Merek" parts={ai.brands} /></div> : null}
            {m.needsMoisture ? <MoistureBox scale={scale} value={moisture} onChange={setMoisture} max={moistureMax} /> : null}
            <Button size="l" icon={Check} busy={saving} disabled={!total || waiting || !photos.length} onClick={() => void save()} className="w-full">Simpan ke stok</Button>
          </div>
        ) : failed ? (
          <div className="flex flex-col items-start gap-5"><span className="grid size-16 place-items-center rounded-full bg-amber-soft"><CircleAlert className="size-7 text-amber" aria-hidden /></span><p className="text-[26px] leading-tight font-semibold tracking-[-0.03em]">Foto belum bisa dinilai</p><p className="text-slate">Foto ulang lebih dekat dan terang, atau hitung sendiri.</p><Button variant="halus" icon={PencilLine} onClick={() => setEditing(true)}>Hitung sendiri</Button></div>
        ) : (
          <div aria-hidden className="flex animate-pulse flex-col gap-6"><span className="h-24 w-48 rounded-[24px] bg-ghost" /><span className="h-4 rounded-full bg-ghost" />{[0, 1, 2, 3].map((i) => <span key={i} className="h-9 rounded-full bg-mist" />)}</div>
        )}
      </section>
      <PhoneLink open={phone} onClose={() => setPhone(false)} ensure={ensure} />
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, CircleAlert, CircleCheckBig, LoaderCircle, RefreshCw } from "lucide-react";
import { MaterialImage } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { material } from "@/lib/materials";
import { REASON_TEXT, type PhotoReason } from "@/lib/quality/counts";
import { FRAME_TEXT, PHOTO_TYPES, shrink, type Shot } from "./shrink";

type Brief = { status: string; left: number; photos: { id: string; state: string; reason: PhotoReason | null }[] };

/** Layar HP: satu tombol besar untuk memotret, lalu daftar foto yang sudah masuk. */
export function PhoneCamera({ token, code, unit, initial }: { token: string; code: string; unit: string; initial: Brief }) {
  const [view, setView] = useState(initial);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null), [warn, setWarn] = useState<Shot | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const done = view.status !== "BERJALAN";
  useEffect(() => {
    if (done) return;
    let dead = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => { if (document.visibilityState === "visible") { try { const v = await api<Brief>(`/kamera/${token}`); if (!dead) setView(v); } catch { /* dicoba lagi */ } } if (!dead) timer = setTimeout(tick, 2500); };
    timer = setTimeout(tick, 2500);
    return () => { dead = true; clearTimeout(timer); };
  }, [token, done]);
  const send = async (s: Shot) => {
    setWarn(null); setBusy(s.url);
    try {
      const v = await api<Brief>(`/kamera/${token}`, { method: "POST", body: s.blob, headers: { "Content-Type": s.blob.type || "image/jpeg" } });
      const id = v.photos.at(-1)?.id;
      if (id) setUrls((u) => ({ ...u, [id]: s.url }));
      setView(v);
      navigator.vibrate?.(60);
    } catch (e) { toastError(e); } finally { setBusy(null); }
  };
  const last = view.photos.at(-1);
  const big = warn?.url ?? busy ?? (last ? urls[last.id] : null) ?? null;

  if (done) return <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center"><span className="grid size-24 place-items-center rounded-full bg-lime-soft"><CircleCheckBig className="size-11 text-leaf" aria-hidden /></span><h1 className="judul-2">Mutu sudah disimpan</h1><p className="text-[17px] text-slate">HP boleh ditutup.</p></div>;
  return (
    <>
      <div className="flex items-center gap-4 pt-7 pb-5"><span className="size-16 shrink-0"><MaterialImage code={code} sizes="64px" /></span><div className="min-w-0"><h1 className="judul-3">{material(code).name}</h1><p className="truncate text-slate">{unit}</p></div></div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[32px] bg-mist">
        {big ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={big} alt="Foto terakhir" className="size-full object-cover" />
        ) : <div className="grid size-full place-items-center p-6 text-center"><div className="flex flex-col items-center gap-4"><Camera className="size-14 text-leaf" strokeWidth={1.6} aria-hidden /><p className="text-[19px] font-semibold">Sebar di baki, foto dari atas</p></div></div>}
        {busy ? <p role="status" className="absolute bottom-4 left-4 flex h-11 items-center gap-2.5 rounded-full bg-white px-4.5 font-semibold shadow-soft"><LoaderCircle className="size-4.5 animate-spin text-leaf" aria-hidden />Mengirim</p> : null}
        {warn ? <div className="absolute inset-0 grid place-items-center bg-pine-deep/55 p-5"><div className="flex flex-col items-center gap-5 text-center text-white"><CircleAlert className="size-10 text-lime" aria-hidden /><p className="text-[21px] font-semibold">{FRAME_TEXT[warn.problem!]}</p><div className="flex flex-wrap justify-center gap-2.5"><Button variant="putih" icon={RefreshCw} onClick={() => { setWarn(null); input.current?.click(); }}>Foto ulang</Button><Button className="bg-white/15 hover:bg-white/25" onClick={() => void send(warn)}>Tetap kirim</Button></div></div></div> : null}
      </div>
      {view.photos.length ? <ul className="flex flex-col pt-3" aria-live="polite">{view.photos.map((p, i) => <li key={p.id} className="flex min-h-14 items-center gap-3.5 border-b border-line last:border-0"><span aria-hidden className={cn("grid size-8 place-items-center rounded-full", p.state === "SIAP" ? "bg-leaf text-white" : p.state === "GAGAL" ? "bg-amber-soft text-amber" : "bg-mist")}>{p.state === "SIAP" ? <Check className="size-4.5" strokeWidth={3} /> : p.state === "GAGAL" ? <CircleAlert className="size-4.5" /> : <LoaderCircle className="size-4.5 animate-spin" />}</span><span className="font-semibold">Foto {i + 1}</span><span className="ml-auto text-[15px] text-slate">{p.state === "SIAP" ? "Sudah dinilai" : p.reason ? REASON_TEXT[p.reason] : "Sedang dinilai"}</span></li>)}</ul> : null}
      <div className="mt-auto pt-8">
        {view.left > 0 ? <Button size="l" icon={Camera} busy={Boolean(busy)} variant={view.photos.length ? "halus" : "utama"} onClick={() => input.current?.click()} className="h-18 w-full text-[19px]">{view.photos.length ? "Foto lagi" : "Ambil foto"}</Button> : null}
        {view.photos.length ? <p className="pt-4 text-center text-[17px] font-semibold text-leaf">Lanjutkan di komputer</p> : null}
      </div>
      <input ref={input} type="file" accept={PHOTO_TYPES} capture="environment" hidden aria-label="Ambil foto sampel" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const s = await shrink(f); if (s.problem) setWarn(s); else void send(s); }} />
    </>
  );
}

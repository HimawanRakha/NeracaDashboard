"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { FrameQuality } from "@/lib/frame-quality";
import { checkFrame, FRAME_TEXT, shrink, type Shot } from "./shrink";

/** Kamera langsung di layar. Bila izin ditolak atau tidak ada kamera, onFail dipanggil supaya petugas diarahkan ke cara lain. */
export function Webcam({ onShot, onClose, onFail }: { onShot: (s: Shot) => void; onClose: () => void; onFail: (why: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<FrameQuality["problem"]>(null);
  const fail = useRef(onFail);
  fail.current = onFail;
  useEffect(() => {
    let stream: MediaStream | null = null, dead = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("tanpa kamera");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        if (dead) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        setReady(true);
        timer = setInterval(() => { if (video.current?.videoWidth) setProblem(checkFrame(video.current).problem); }, 500);
      } catch (e) {
        if (!dead) fail.current((e as Error).name === "NotAllowedError" ? "Izin kamera ditolak. Pakai HP atau pilih foto." : "Kamera tidak ditemukan. Pakai HP atau pilih foto.");
      }
    })();
    return () => { dead = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (
    <div className="absolute inset-0 bg-pine-deep">
      <video ref={video} muted playsInline className="size-full object-cover" aria-label="Gambar kamera" />
      {ready ? <p role="status" className={cn("absolute top-5 left-5 flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-semibold", problem ? "bg-amber-soft text-ink" : "bg-lime text-ink")}>{problem ? <TriangleAlert className="size-4.5 text-amber" aria-hidden /> : <CircleCheck className="size-4.5" aria-hidden />}{problem ? FRAME_TEXT[problem] : "Sudah pas"}</p> : <p role="status" className="absolute inset-0 grid place-items-center text-[17px] font-semibold text-white">Menyalakan kamera</p>}
      <button type="button" onClick={onClose} aria-label="Tutup kamera" className="absolute top-5 right-5 grid size-11 place-items-center rounded-full bg-white/90 transition-colors hover:bg-white"><X className="size-5" aria-hidden /></button>
      <button type="button" disabled={!ready} onClick={async () => { navigator.vibrate?.(40); onShot(await shrink(video.current!)); }} aria-label="Ambil foto" className="group absolute bottom-6 left-1/2 grid size-20 -translate-x-1/2 place-items-center rounded-full bg-white/35 transition-transform active:scale-95 disabled:opacity-40"><span aria-hidden className="size-15 rounded-full bg-white transition-colors group-hover:bg-lime" /></button>
    </div>
  );
}

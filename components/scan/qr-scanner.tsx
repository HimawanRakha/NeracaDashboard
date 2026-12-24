"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, LoaderCircle } from "lucide-react";
import type { IScannerControls } from "@zxing/browser";
import { PHOTO_TYPES } from "@/components/quality/shrink";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

/** Membaca QR dari satu foto, dicoba di beberapa ukuran karena foto HP jauh lebih besar dari yang dibutuhkan. */
async function readPhoto(file: File): Promise<string | null> {
  const { BrowserQRCodeReader } = await import("@zxing/browser");
  const img = await createImageBitmap(file);
  const reader = new BrowserQRCodeReader();
  const canvas = document.createElement("canvas");
  for (const size of [1200, 800, 1800, 500]) {
    const k = Math.min(1, size / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width * k);
    canvas.height = Math.round(img.height * k);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    try { return reader.decodeFromCanvas(canvas).getText(); } catch { /* dicoba lagi dengan ukuran lain */ }
  }
  return null;
}

/**
 * Pemindai QR lewat kamera belakang. Pustaka ZXing baru dimuat saat pemindai dibuka.
 * Peramban hanya mengizinkan kamera langsung di alamat https. Selain itu QR-nya difoto, dan fotonya dibaca di HP itu juga.
 */
export function QrScanner({ onCode, paused, className }: { onCode: (text: string) => void; paused?: boolean; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef(onCode);
  cb.current = onCode;
  const [state, setState] = useState<"buka" | "siap" | "gagal">("buka");
  const [why, setWhy] = useState("");
  const [reading, setReading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    const text = await readPhoto(file).catch(() => null);
    setReading(false);
    if (text) cb.current(text);
    else toast("QR belum terbaca. Dekatkan HP, lalu foto lagi.", { kind: "galat" });
  };
  useEffect(() => {
    if (paused) return;
    let controls: IScannerControls | null = null;
    let dead = false;
    let last = { text: "", at: 0 };
    setState("buka");
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("tanpa-kamera");
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const c = await new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 120 }).decodeFromConstraints({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false }, video.current!, (r) => {
          const text = r?.getText();
          if (!text || (text === last.text && Date.now() - last.at < 2500)) return;
          last = { text, at: Date.now() };
          navigator.vibrate?.(60);
          cb.current(text);
        });
        if (dead) c.stop();
        else { controls = c; setState("siap"); }
      } catch (e) {
        if (dead) return;
        const n = (e as Error).name;
        setWhy(n === "NotAllowedError" ? "Izin kamera ditolak" : !window.isSecureContext ? "Kamera langsung butuh alamat https" : "Kamera tidak ditemukan");
        setState("gagal");
      }
    })();
    return () => { dead = true; controls?.stop(); };
  }, [paused]);
  return (
    <div className={cn("relative aspect-square w-full overflow-hidden rounded-[28px] bg-pine-deep text-white sm:aspect-[4/3]", className)}>
      <video ref={video} playsInline muted className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-300", state === "siap" ? "opacity-100" : "opacity-0")} />
      {state === "siap" ? (
        <span aria-hidden className="absolute inset-0 m-auto aspect-square h-[62%] rounded-[28px] shadow-[0_0_0_999px_rgb(10_52_51/0.45)] ring-4 ring-white/90" />
      ) : (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center text-[15px]">
          {state === "buka" ? <><LoaderCircle className="size-7 animate-spin" aria-hidden />Membuka kamera</> : (
            <>
              <CameraOff className="size-7" aria-hidden />{why}
              <Button variant="putih" size="l" icon={Camera} busy={reading} onClick={() => input.current?.click()}>Foto QR-nya</Button>
            </>
          )}
        </span>
      )}
      <input ref={input} type="file" accept={PHOTO_TYPES} capture="environment" hidden aria-label="Foto QR resi" onChange={(e) => { void fromPhoto(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}

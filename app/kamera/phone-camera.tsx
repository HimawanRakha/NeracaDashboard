"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Hand, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api-client";
import type { CaptureView } from "@/lib/capture";
import { CAPTURE_GAP_MS, CAPTURE_MAX } from "@/lib/capture-votes";
import { frameQuality, toGray, type FrameQuality } from "@/lib/frame-quality";
import { kg } from "@/lib/format";
import { cn } from "@/lib/cn";
import { LeafMark } from "@/components/brand/wordmark";

type StationOption = { id: string; unitName: string };
type Poll = {
  station: { id: string; cameraOnline: boolean; lastSeenAt: string | null };
  reading: { id: string; seq: number; weightG: number; ageSec: number } | null;
  session: CaptureView | null;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PROBLEM_TEXT: Record<NonNullable<FrameQuality["problem"]>, string> = { gelap: "terlalu gelap", silau: "terlalu silau", buram: "buram" };

/**
 * HP sebagai kamera timbangan. HP menanyakan server tiap detik; foto diambil otomatis saat
 * timbangan mengirim angka stabil baru (artinya material sudah diaduk dan tangan sudah keluar),
 * minimal 3 detik sejak foto sebelumnya. Kasir juga bisa meminta foto manual.
 */
export function PhoneCamera({ stations, initialStation }: { stations: StationOption[]; initialStation: string | null }) {
  const [stationId, setStationId] = useState<string | null>(initialStation);
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<"video" | "file">("video");
  const [camError, setCamError] = useState<string | null>(null);
  const [poll, setPoll] = useState<Poll | null>(null);
  const [netError, setNetError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "memotret" | "mengunggah">(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [secure, setSecure] = useState(true);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const handledManual = useRef(new Map<string, number>());
  const lastShotAt = useRef(new Map<string, number>());

  useEffect(() => {
    setSecure(window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia));
    return () => streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  useEffect(() => {
    if (started && mode === "video" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [started, mode]);

  // Sapa server tiap detik: menandai kamera terhubung dan mengambil sesi + bacaan terbaru.
  useEffect(() => {
    if (!started || !stationId) return;
    let alive = true;
    const tick = async () => {
      try {
        const p = await api<Poll>(`/stations/${encodeURIComponent(stationId)}/camera`);
        if (alive) {
          setPoll(p);
          setNetError(null);
        }
      } catch (e) {
        if (alive) setNetError((e as Error).message);
      }
    };
    void tick();
    const t = setInterval(tick, 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [started, stationId]);

  const start = async () => {
    setCamError(null);
    try {
      audioRef.current = new AudioContext();
    } catch {
      audioRef.current = null;
    }
    if (secure) {
      try {
        streamRef.current = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        setMode("video");
      } catch {
        setCamError("Izin kamera ditolak atau kamera dipakai aplikasi lain. Foto diambil lewat tombol.");
        setMode("file");
      }
    } else {
      setMode("file");
    }
    try {
      await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<unknown> } }).wakeLock?.request("screen");
    } catch {
      /* layar mungkin tetap mati otomatis; tidak menghalangi */
    }
    setStarted(true);
  };

  const beep = () => {
    navigator.vibrate?.(80);
    const ctx = audioRef.current;
    if (!ctx) return;
    [0, 0.18].forEach((at) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 1320;
      g.gain.value = 0.15;
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.09);
    });
  };

  const grab = (): { quality: FrameQuality; blob: () => Promise<Blob> } | null => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    const small = document.createElement("canvas");
    small.width = 160;
    small.height = Math.max(1, Math.round((160 * v.videoHeight) / v.videoWidth));
    const sctx = small.getContext("2d", { willReadFrequently: true });
    if (!sctx) return null;
    sctx.drawImage(v, 0, 0, small.width, small.height);
    const quality = frameQuality(toGray(sctx.getImageData(0, 0, small.width, small.height).data), small.width, small.height);
    const scale = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
    const big = document.createElement("canvas");
    big.width = Math.round(v.videoWidth * scale);
    big.height = Math.round(v.videoHeight * scale);
    big.getContext("2d")?.drawImage(v, 0, 0, big.width, big.height);
    return {
      quality,
      blob: () => new Promise((res, rej) => big.toBlob((b) => (b ? res(b) : rej(new Error("Gagal menyimpan foto"))), "image/jpeg", 0.85)),
    };
  };

  const upload = async (sessionId: string, blob: Blob, readingId: string | null, retakes: number) => {
    const fd = new FormData();
    fd.append("file", blob, "foto.jpg");
    if (readingId) fd.append("readingId", readingId);
    fd.append("retakes", String(retakes));
    const view = await api<CaptureView>(`/capture-sessions/${sessionId}/photos`, { method: "POST", body: fd });
    lastShotAt.current.set(sessionId, Date.now());
    setPoll((p) => (p ? { ...p, session: view } : p));
    beep();
  };

  const shoot = async (s: CaptureView, readingId: string | null) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy("memotret");
    try {
      let retakes = 0;
      let blob: Blob | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const frame = grab();
        if (!frame) throw new Error("Kamera belum siap. Tunggu gambar muncul.");
        if (!frame.quality.problem || attempt === 2) {
          blob = await frame.blob();
          break;
        }
        retakes++;
        setNotice(`Foto ${PROBLEM_TEXT[frame.quality.problem]}, diulang`);
        await sleep(700);
      }
      if (!blob) return;
      setBusy("mengunggah");
      await upload(s.id, blob, readingId, retakes);
      setNotice(null);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  const onFile = async (file: File) => {
    const s = poll?.session;
    if (!s) return;
    busyRef.current = true;
    setBusy("mengunggah");
    try {
      await upload(s.id, file, poll?.reading?.id ?? null, 0);
      setNotice(null);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      busyRef.current = false;
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const session = poll?.session ?? null;
  const reading = poll?.reading ?? null;
  const n = session?.shots.length ?? 0;
  const newStable = Boolean(session && reading && (session.lastReadingSeq === null || reading.seq > session.lastReadingSeq));

  // Keputusan memotret: tiap kali data server berubah.
  useEffect(() => {
    if (!session || busyRef.current) return;
    if (!handledManual.current.has(session.id)) handledManual.current.set(session.id, session.shots.length > 0 ? session.manualShots : 0);
    if (session.shots.length >= CAPTURE_MAX) return;
    const manualPending = session.manualShots > (handledManual.current.get(session.id) ?? 0);
    if (mode === "file") {
      if (manualPending) setNotice("Kasir minta foto. Tekan tombol foto.");
      return;
    }
    if (manualPending) {
      handledManual.current.set(session.id, session.manualShots);
      void shoot(session, reading?.id ?? null);
      return;
    }
    const gapOk = Date.now() - (lastShotAt.current.get(session.id) ?? 0) >= CAPTURE_GAP_MS;
    if (!session.agg.done && newStable && gapOk) void shoot(session, reading?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll, mode]);

  if (!started) {
    const current = stations.find((s) => s.id === stationId);
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 bg-concrete px-5 pt-6 pb-8">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <LeafMark className="h-8 w-8" />
            <span className="text-[14px] font-semibold tracking-[2px]">NERACA</span>
            <span className="text-[14px] text-graphite">Kamera</span>
          </span>
          {current ? <span className="rounded-pill bg-mint px-3 py-1 text-[12px]">{current.id}</span> : null}
        </div>
        <div>
          <h1 className="text-[26px] leading-tight font-semibold">Pasang HP sebagai kamera timbangan</h1>
          <p className="mt-2 text-[15px] text-graphite">Taruh HP di dudukan, lensa menghadap wadah. Jangan dipegang supaya sudut fotonya selalu sama.</p>
        </div>
        {stations.length === 0 ? (
          <p className="rounded-2xl bg-warn-bg p-4 text-[14px] text-warn">Unit ini belum punya timbangan. Minta admin mendaftarkannya.</p>
        ) : stations.length > 1 ? (
          <label className="flex flex-col gap-2 text-[14px] font-medium">
            Timbangan
            <select value={stationId ?? ""} onChange={(e) => setStationId(e.target.value)} className="h-12 rounded-2xl bg-paper px-4 text-[15px] ring-1 ring-line">
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.unitName}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <ul className="flex flex-col gap-2 text-[14px]">
          <li className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-leaf" /> Tersambung ke {current ? `${current.id} · ${current.unitName}` : "timbangan"}
          </li>
          <li className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-leaf" /> Wadah terlihat utuh di garis bantu
          </li>
          <li className={cn("flex items-start gap-3 rounded-2xl px-4 py-3", secure ? "bg-paper" : "bg-warn-bg text-warn")}>
            {secure ? <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-leaf" /> : <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />}
            {secure ? "Kamera langsung bisa dipakai" : "Alamat ini bukan https, jadi foto otomatis tidak bisa. Foto tetap bisa diambil lewat tombol."}
          </li>
        </ul>
        <button
          type="button"
          onClick={start}
          disabled={!stationId}
          className="mt-auto h-14 cursor-pointer rounded-2xl bg-leaf text-[16px] font-semibold text-paper hover:bg-forest disabled:cursor-not-allowed disabled:bg-[#a9b6ae]"
        >
          Kamera siap
        </button>
        <p className="text-center text-[13px] text-graphite">Buka halaman ini dengan memindai QR di layar kasir.</p>
      </main>
    );
  }

  const target = session?.agg.target ?? 5;
  const done = Boolean(session?.agg.done);
  const waitingStir = Boolean(session && n > 0 && !done && !newStable);
  const status = busy
    ? busy === "memotret"
      ? "Memotret…"
      : "Mengirim foto…"
    : notice
      ? notice
      : !session
        ? null
        : done
          ? "Foto lengkap"
          : n === 0 && !reading
            ? "Tunggu angka stabil"
            : waitingStir
              ? "Aduk, lalu lepaskan tangan"
              : null;
  const readyForButton = mode === "file" && Boolean(session) && !done && (n === 0 ? Boolean(reading) : newStable);
  const title = !session
    ? "Kamera siap"
    : done
      ? "Foto lengkap"
      : readyForButton
        ? "Stabil — tekan tombol foto"
        : n === 0
          ? "Taruh material di wadah"
          : "Aduk material, lalu lepaskan tangan";
  const sub = !session
    ? "Mulai timbang dari layar kasir. HP ini memotret otomatis."
    : done
      ? "Lanjutkan di layar kasir."
      : mode === "file"
        ? "Tekan tombol foto setiap selesai mengaduk."
        : n === 0
          ? "Foto pertama diambil begitu angka stabil."
          : "Bunyi bip dua kali artinya foto berikutnya sudah diambil.";

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#06231d] text-paper">
      {mode === "video" ? (
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[14px] text-[#b9d3c6]">
          <span className="flex max-w-64 flex-col items-center gap-2 text-center">
            <Camera aria-hidden="true" className="h-10 w-10" /> {camError ?? "Pratinjau langsung perlu https. Foto diambil lewat tombol di bawah."}
          </span>
        </div>
      )}

      <div className="absolute inset-x-0 top-0 flex flex-col gap-3 bg-[#06231d]/90 px-4 pt-4 pb-4">
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-semibold tracking-wide">{session ? `FOTO ${Math.min(n + (done ? 0 : 1), target)} DARI ${target}` : "MENUNGGU KASIR"}</span>
          <span className="flex items-center gap-1.5 rounded-pill bg-mint/15 px-2.5 py-1 text-[12px]">
            <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", netError ? "bg-[#f5b4ab]" : "bg-lime")} />
            {stationId}
          </span>
        </div>
        {session ? (
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${target}, minmax(0, 1fr))` }} aria-hidden="true">
            {Array.from({ length: target }, (_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full", i < n ? "bg-lime" : i === n && !done ? "bg-[#fbbf24]" : "bg-paper/25")} />
            ))}
          </div>
        ) : null}
      </div>

      <div className={cn("pointer-events-none absolute inset-x-8 top-[18%] bottom-[40%] rounded-2xl border-[3px] border-dashed", waitingStir ? "border-[#fbbf24]" : "border-lime")} />
      {status ? (
        <span
          role="status"
          className={cn(
            "absolute top-[38%] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-pill px-4 py-2.5 text-[15px] font-medium whitespace-nowrap",
            waitingStir || notice ? "bg-warn-bg text-warn" : "bg-lime text-forest",
          )}
        >
          {waitingStir && !busy ? <Hand aria-hidden="true" className="h-4 w-4" /> : null}
          {status}
        </span>
      ) : null}

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3.5 rounded-t-[28px] bg-[#06231d]/95 px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div>
          <p className="text-[22px] leading-tight font-semibold">{title}</p>
          <p className="mt-1 text-[14px] text-[#cfe3d6]">{sub}</p>
        </div>
        <div className="flex items-center justify-between rounded-2xl bg-mint/10 px-4 py-3">
          <span className="text-[14px] text-[#cfe3d6]">Timbangan</span>
          <span className={cn("num text-[20px] font-semibold", reading && !waitingStir ? "text-lime" : "text-[#fbbf24]")}>
            {reading ? `${kg(reading.weightG, 2)} kg` : "—"}
            <span className="ml-1.5 text-[13px] font-normal">{reading && !waitingStir ? "stabil" : "belum stabil"}</span>
          </span>
        </div>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" id="foto-hp" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <button
          type="button"
          aria-label="Ambil foto sekarang"
          disabled={!session || Boolean(busy) || n >= CAPTURE_MAX}
          onClick={() => (mode === "file" ? fileRef.current?.click() : session && shoot(session, reading?.id ?? null))}
          className="flex h-[72px] w-[72px] cursor-pointer items-center justify-center self-center rounded-full border-4 border-paper bg-paper/15 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="h-[52px] w-[52px] rounded-full bg-paper" />
        </button>
        <p className="text-center text-[12px] text-[#cfe3d6]">{netError ?? (mode === "file" ? "Tombol foto" : "Tombol foto manual, kalau otomatis tidak jalan")}</p>
      </div>
    </main>
  );
}

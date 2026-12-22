"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Camera, Check, Hand, ImagePlus, Minus, Plus, Printer, RotateCcw, Scale, TriangleAlert, X } from "lucide-react";
import { api } from "@/lib/api-client";
import type { CaptureView } from "@/lib/capture";
import { CAPTURE_MAX, CAPTURE_MIN, REVIEW_REASONS, bestShot } from "@/lib/capture-votes";
import { ScaleScreen, useLiveScale } from "@/components/kasir/live-scale";
import { Spinner } from "@/components/ui/button";
import { GRADES, gradeLabel, lineTotal, MATERIALS, material, suggestPrice, type GradeCode } from "@/lib/market/catalog";
import { kg, rupiah, timeOnly } from "@/lib/format";
import { cn } from "@/lib/cn";
import { createCaptureListingAction, type NewListing } from "./actions";
import { CameraCard, ShotStrip, StepRail, VoteSummary, type Step } from "./capture-parts";

export type ReceiptLine = { qr: string; category: string; grade: string; weightG: number; pricePerKg: number; total: number; listedAt: string };
type CameraPeek = { station: { id: string; cameraOnline: boolean }; session: CaptureView | null };
type Depositor = { id: string; code: string; consent: boolean };

/**
 * Meja kasir "Timbang barang" dengan foto & aduk:
 * 1. Timbang — material di wadah, angka stabil.
 * 2. Foto & aduk — HP kamera memotret 5 kali; petugas mengaduk di antaranya supaya bagian bawah ikut terlihat.
 * 3. Periksa — kamera mengusulkan jenis dari gabungan foto, petugas memutuskan.
 * 4. Selesai — label QR dan karung berikutnya.
 */
export function TimbangPos({ storeName, initial }: { storeName: string; initial: ReceiptLine[] }) {
  const [used, setUsed] = useState<Set<string>>(() => new Set());
  const scale = useLiveScale(used);
  const stationId = scale.stationId;
  const reading = scale.reading;

  const [step, setStep] = useState<Step>("timbang");
  const [session, setSession] = useState<CaptureView | null>(null);
  const [cameraOnline, setCameraOnline] = useState(false);
  const [flowStartedAt, setFlowStartedAt] = useState(() => new Date().toISOString());
  const [depositors, setDepositors] = useState<Depositor[]>([]);
  const [depositorId, setDepositorId] = useState<string>("");
  const [category, setCategory] = useState<string | null>(null);
  const [grade, setGrade] = useState<GradeCode>("B");
  const [reasons, setReasons] = useState<string[]>([]);
  const [price, setPrice] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState<null | "mulai" | "foto" | "simpan" | "batal">(null);
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<ReceiptLine[]>(initial);
  const [saved, setSaved] = useState<NewListing | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const skipAuto = useRef<string | null>(null);
  const reviewedFor = useRef<string | null>(null);

  useEffect(() => {
    api<{ depositors: Depositor[] }>("/depositors")
      .then((r) => setDepositors(r.depositors.filter((d) => d.consent)))
      .catch(() => setDepositors([]));
  }, []);

  // Sebelum sesi: lihat apakah HP kamera tersambung, dan lanjutkan sesi yang tertinggal (mis. halaman dimuat ulang).
  useEffect(() => {
    if (!stationId || session) return;
    let alive = true;
    const tick = () =>
      api<CameraPeek>(`/stations/${encodeURIComponent(stationId)}/camera?peek=1`)
        .then((p) => {
          if (!alive) return;
          setCameraOnline(p.station.cameraOnline);
          if (p.session && p.session.shots.length > 0) {
            setSession(p.session);
            setStep("foto");
          }
        })
        .catch(() => {});
    void tick();
    const t = setInterval(tick, 2500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [stationId, session]);

  // Sesi berjalan: perbarui foto dan suara kamera tiap detik.
  const sessionId = session?.state === "BERJALAN" ? session.id : null;
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    const t = setInterval(() => {
      api<CaptureView>(`/capture-sessions/${sessionId}`)
        .then((v) => {
          if (!alive) return;
          setSession(v);
          setCameraOnline(v.cameraOnline);
        })
        .catch((e) => alive && setError((e as Error).message));
    }, 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [sessionId]);

  const goReview = (s: CaptureView) => {
    setStep("periksa");
    if (reviewedFor.current === s.id) return;
    reviewedFor.current = s.id;
    const { agg } = s;
    setCategory(agg.category?.code ?? null);
    setGrade((agg.grade?.code as GradeCode | undefined) ?? "B");
    setEditing(agg.verdict !== "YAKIN");
    setReasons([]);
    setPrice(null);
    const best = agg.category ? bestShot(s.shots, agg.category.code) : null;
    setSelected(best ? s.shots.findIndex((x) => x.id === best.id) : 0);
  };

  // Foto lengkap (5 foto, atau 3 foto yang sudah sepakat): pindah ke periksa.
  useEffect(() => {
    if (step === "foto" && session?.agg.done) goReview(session);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, session]);

  const start = async () => {
    if (!stationId || busy) return;
    setBusy("mulai");
    setError(null);
    try {
      const v = await api<CaptureView>("/capture-sessions", { method: "POST", json: { stationId } });
      reviewedFor.current = null;
      setSession(v);
      setStep("foto");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  // Mulai otomatis 2 detik setelah angka stabil, bila HP kamera tersambung.
  const readingId = reading?.id ?? null;
  useEffect(() => {
    if (step !== "timbang" || session || !readingId || !cameraOnline || skipAuto.current === readingId) {
      setCountdown(null);
      return;
    }
    setCountdown(2);
    const t1 = setTimeout(() => setCountdown(1), 1000);
    const t2 = setTimeout(() => {
      setCountdown(null);
      skipAuto.current = readingId;
      void start();
    }, 2000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, session, readingId, cameraOnline]);

  const requestShot = async () => {
    if (!session) return;
    if (!cameraOnline) {
      fileRef.current?.click();
      return;
    }
    setBusy("foto");
    try {
      setSession(await api<CaptureView>(`/capture-sessions/${session.id}/manual`, { method: "POST" }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const uploadHere = async (file: File) => {
    if (!session) return;
    setBusy("foto");
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (reading) fd.append("readingId", reading.id);
      setSession(await api<CaptureView>(`/capture-sessions/${session.id}/photos`, { method: "POST", body: fd }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const resetDecision = () => {
    setCategory(null);
    setGrade("B");
    setReasons([]);
    setPrice(null);
    setEditing(false);
    setSelected(0);
  };

  const cancel = async () => {
    if (!session) return;
    setBusy("batal");
    try {
      await api(`/capture-sessions/${session.id}/cancel`, { method: "POST" });
    } catch {
      /* sesi tetap ditutup di layar ini */
    }
    if (readingId) skipAuto.current = readingId;
    setSession(null);
    resetDecision();
    setStep("timbang");
    setError(null);
    setBusy(null);
  };

  const moreShots = async () => {
    setStep("foto");
    reviewedFor.current = null;
    await requestShot();
  };

  const weightG = session?.shots.findLast((s) => s.weightG !== null)?.weightG ?? reading?.weightG ?? null;
  const effectivePrice = price ?? (category ? suggestPrice(category, grade) : 0);
  const total = weightG && category ? lineTotal(weightG, effectivePrice) : 0;

  const save = async () => {
    if (!session || !category) return;
    setBusy("simpan");
    setError(null);
    const r = await createCaptureListingAction({
      captureSessionId: session.id,
      readingId: session.lastReadingId ? null : (reading?.id ?? null),
      category,
      grade,
      reasons,
      depositorId: depositorId || null,
      price: effectivePrice,
      flowStartedAt,
    });
    setBusy(null);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setUsed((u) => {
      const next = new Set(u);
      session.shots.forEach((s) => s.readingId && next.add(s.readingId));
      if (reading) next.add(reading.id);
      return next;
    });
    if (readingId) skipAuto.current = readingId;
    setLines((l) => [r.data, ...l]);
    setSaved(r.data);
    setSession(null);
    setStep("selesai");
  };

  const next = () => {
    resetDecision();
    setSaved(null);
    setDepositorId("");
    setFlowStartedAt(new Date().toISOString());
    setStep("timbang");
  };

  const todayG = lines.reduce((s, l) => s + l.weightG, 0);
  const todayRp = lines.reduce((s, l) => s + l.total, 0);
  const agg = session?.agg ?? null;
  const n = session?.shots.length ?? 0;
  const newStable = Boolean(session && reading && (session.lastReadingSeq === null || reading.seq > session.lastReadingSeq));
  const cvCat = agg?.category?.code ?? null;
  const changed = Boolean(agg && agg.verdict === "YAKIN" && (category !== cvCat || (agg.grade && grade !== agg.grade.code)));

  return (
    <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-4 p-3 md:p-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-labelledby="judul-kasir" className="flex min-w-0 flex-col gap-4 rounded-[28px] bg-paper p-4 md:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 id="judul-kasir" className="text-[24px] font-semibold md:text-[28px]">
            Timbang barang
          </h1>
          <p className="text-[14px] text-graphite">{storeName}</p>
        </div>
        <StepRail step={step} />
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" id="foto-kasir" onChange={(e) => e.target.files?.[0] && uploadHere(e.target.files[0])} />

        {step === "timbang" ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <ScaleScreen scale={scale} hint="Taruh material di wadah timbangan. Angka muncul setelah stabil sekitar 2 detik." />
              <CameraCard stationId={stationId} online={cameraOnline} />
            </div>
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="text-[24px] leading-tight font-semibold md:text-[28px]">Taruh material di wadah timbangan</h2>
                <p className="mt-2 text-[15px] text-graphite">Begitu angkanya stabil, foto pertama diambil otomatis. Setelah itu kamu diminta mengaduk material sebelum foto berikutnya.</p>
              </div>
              <div className={cn("flex flex-col gap-2 rounded-3xl p-4", reading ? "bg-mint" : "bg-concrete")}>
                <p className="flex items-center gap-2.5 text-[15px] font-medium">
                  {reading ? <Check aria-hidden="true" className="h-5 w-5 text-leaf" /> : <Scale aria-hidden="true" className="h-5 w-5 text-graphite" />}
                  {!reading
                    ? "Menunggu angka stabil"
                    : countdown !== null
                      ? `Angka stabil — foto pertama dalam ${countdown} detik`
                      : cameraOnline
                        ? "Angka stabil"
                        : "Angka stabil — sambungkan HP atau mulai dengan unggah foto"}
                </p>
                {countdown !== null ? (
                  <div className="h-2 overflow-hidden rounded-full bg-paper">
                    <div className="h-full rounded-full bg-leaf transition-[width] duration-1000" style={{ width: countdown === 2 ? "10%" : "60%" }} />
                  </div>
                ) : null}
                <p className="text-[13px] text-graphite">5 foto · jeda minimal 3 detik · berhenti lebih awal kalau 3 foto pertama sepakat</p>
              </div>
              <label className="flex flex-col gap-2 text-[14px] font-medium">
                <span>
                  Penyetor <span className="font-normal text-graphite">(boleh dikosongkan)</span>
                </span>
                <select value={depositorId} onChange={(e) => setDepositorId(e.target.value)} className="h-12 cursor-pointer rounded-2xl bg-concrete px-4 text-[15px] font-normal outline-none focus:ring-2 focus:ring-leaf">
                  <option value="">Tanpa nasabah / warga umum</option>
                  {depositors.map((d) => (
                    <option key={d.id} value={d.id}>
                      Nasabah {d.code}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={start}
                disabled={!reading || Boolean(busy)}
                className="mt-auto flex h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-leaf text-[17px] font-semibold text-paper hover:bg-forest disabled:cursor-not-allowed disabled:bg-[#a9b6ae]"
              >
                {busy === "mulai" ? <Spinner className="h-5 w-5" /> : <Camera aria-hidden="true" className="h-5 w-5 text-lime" />}
                {reading ? "Mulai foto sekarang" : "Tunggu berat stabil"}
              </button>
            </div>
          </div>
        ) : null}

        {step === "foto" && session && agg ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <ScaleScreen scale={scale} compact hint="Angka hilang saat diaduk dan muncul lagi setelah stabil." />
              <div className="flex items-center gap-4 rounded-3xl bg-lime p-5 text-forest">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-forest">
                  {busy === "foto" ? <Spinner className="h-7 w-7 text-lime" /> : n > 0 && !newStable ? <Hand aria-hidden="true" className="h-8 w-8 text-lime" /> : <Camera aria-hidden="true" className="h-8 w-8 text-lime" />}
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold tracking-wide">
                    FOTO {Math.min(n + 1, agg.target)} DARI {agg.target}
                  </p>
                  <p className="text-[22px] leading-tight font-semibold">{n === 0 ? "Tunggu foto pertama" : newStable ? "Stabil — memotret" : "Aduk atau balik material"}</p>
                  <p className="mt-1 text-[14px]">
                    {n === 0 ? "Jangan sentuh wadah sampai bunyi bip." : "Angkat yang di bawah ke atas, lalu lepaskan tangan. Foto diambil otomatis saat angka stabil lagi."}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 rounded-3xl bg-concrete p-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-[16px] font-semibold">Foto terkumpul</h2>
                  <span className="text-[13px] text-graphite">
                    {n} dari {agg.target}
                  </span>
                </div>
                <ShotStrip shots={session.shots} target={agg.target} waiting />
                <div className="flex flex-col gap-1.5 border-t border-line pt-3 text-[13px] text-graphite">
                  {agg.drift ? (
                    <p className={cn("flex items-center gap-2", agg.drift.warn && "text-warn")}>
                      {agg.drift.warn ? <TriangleAlert aria-hidden="true" className="h-4 w-4" /> : <Check aria-hidden="true" className="h-4 w-4 text-leaf" />}
                      Berat antar foto: {kg(agg.drift.firstG, 2)} → {kg(agg.drift.lastG, 2)} kg · selisih {(agg.drift.maxShare * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
                      {agg.drift.warn ? " · ada yang diambil atau ditambah?" : " · aman"}
                    </p>
                  ) : null}
                  {session.shots.some((s) => (s.retakes ?? 0) > 0) ? (
                    <p className="flex items-center gap-2">
                      <RotateCcw aria-hidden="true" className="h-4 w-4" />
                      {session.shots.reduce((a, s) => a + (s.retakes ?? 0), 0)} foto diulang otomatis (buram atau gelap)
                    </p>
                  ) : null}
                  <p className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", cameraOnline ? "bg-leaf" : "bg-[#d97706]")} />
                    {cameraOnline ? "Kamera HP terhubung" : "HP kamera tidak tersambung: unggah foto dari perangkat ini"}
                  </p>
                </div>
              </div>
              <div className="mt-auto grid grid-cols-[auto_auto_1fr] gap-2">
                <button type="button" onClick={cancel} disabled={busy === "batal"} className="flex h-14 cursor-pointer items-center gap-2 rounded-2xl px-4 text-[15px] font-medium ring-1 ring-[#b9cbbf] hover:bg-concrete">
                  <X aria-hidden="true" className="h-4 w-4" /> Batalkan
                </button>
                <button type="button" onClick={requestShot} disabled={Boolean(busy) || n >= CAPTURE_MAX} className="flex h-14 cursor-pointer items-center gap-2 rounded-2xl px-4 text-[15px] font-medium ring-1 ring-[#b9cbbf] hover:bg-concrete disabled:opacity-50">
                  {cameraOnline ? <Camera aria-hidden="true" className="h-4 w-4" /> : <ImagePlus aria-hidden="true" className="h-4 w-4" />}
                  {cameraOnline ? "Foto sekarang" : "Unggah foto"}
                </button>
                <button
                  type="button"
                  onClick={() => goReview(session)}
                  disabled={n < CAPTURE_MIN}
                  className="flex h-14 cursor-pointer items-center justify-center rounded-2xl bg-forest px-4 text-[15px] font-semibold text-paper hover:bg-leaf disabled:cursor-not-allowed disabled:bg-concrete-2 disabled:font-medium disabled:text-graphite"
                >
                  {n < CAPTURE_MIN ? `Periksa hasil · minimal ${CAPTURE_MIN} foto` : "Periksa hasil"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {step === "periksa" && session && agg ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              {session.shots[selected] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={session.shots[selected].url} alt={`Foto ${selected + 1} diperbesar`} className="aspect-[4/3] w-full rounded-3xl object-cover" />
              ) : null}
              <ShotStrip shots={session.shots} target={session.shots.length} selected={selected} onSelect={setSelected} agreeWith={cvCat} />
            </div>
            <div className="flex flex-col gap-4">
              {agg.verdict === "YAKIN" && !editing ? (
                <div>
                  <span className="rounded-pill bg-mint px-3 py-1 text-[13px] font-medium text-leaf">Usulan kamera</span>
                  <p className="mt-3 text-[30px] leading-tight font-semibold">{material(cvCat!).label}</p>
                  <p className="mt-2 flex items-center gap-2 text-[15px] text-graphite">
                    <span className="rounded-lg bg-forest px-2.5 py-1 text-[15px] font-semibold text-lime">Grade {grade}</span>
                    {GRADES.find((g) => g.code === grade)?.hint}
                  </p>
                </div>
              ) : null}
              <VoteSummary agg={agg} />

              {agg.verdict !== "YAKIN" || editing ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-[15px] font-medium">Jenis material</legend>
                  <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
                    {MATERIALS.map((m) => {
                      const votes = agg.categories.find((c) => c.code === m.code)?.votes ?? 0;
                      const on = category === m.code;
                      return (
                        <button
                          key={m.code}
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            setCategory(m.code);
                            setPrice(null);
                          }}
                          className={cn("flex min-h-[64px] cursor-pointer flex-col items-start justify-center gap-0.5 rounded-2xl px-3 py-2 text-left ring-2", on ? "bg-mint ring-leaf" : "bg-concrete ring-transparent hover:bg-concrete-2")}
                        >
                          <span className="flex items-center gap-2 text-[14px] leading-tight font-medium">
                            <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: m.color }} />
                            {m.short}
                          </span>
                          <span className="text-[12px] text-graphite">{votes ? `${votes} foto` : "—"}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ) : null}

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-[15px] font-medium">Grade</legend>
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
                      className={cn("flex h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl text-[14px] font-medium", grade === g.code ? "bg-forest text-paper" : "bg-concrete hover:bg-concrete-2")}
                    >
                      <span className={cn("font-semibold", grade === g.code && "text-lime")}>{g.code}</span> {g.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-[15px] font-medium">
                  Alasan <span className="font-normal text-graphite">(boleh lebih dari satu)</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {REVIEW_REASONS.map((r) => {
                    const on = reasons.includes(r.code);
                    return (
                      <button
                        key={r.code}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setReasons((x) => (on ? x.filter((c) => c !== r.code) : [...x, r.code]))}
                        className={cn("h-10 cursor-pointer rounded-pill px-3.5 text-[14px] ring-1", on ? "bg-forest text-lime ring-forest" : "bg-paper ring-line hover:bg-concrete")}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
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
                      className="num h-12 w-full rounded-2xl bg-concrete pr-4 pl-12 text-right text-[20px] font-semibold outline-none focus:ring-2 focus:ring-leaf disabled:opacity-60"
                    />
                  </div>
                  <button type="button" onClick={() => setPrice(effectivePrice + 50)} disabled={!category} className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl bg-concrete hover:bg-concrete-2 disabled:opacity-40" aria-label="Tambah Rp50">
                    <Plus aria-hidden="true" className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[13px]">
                <div className="rounded-2xl bg-concrete px-3 py-2.5">
                  <p className="text-graphite">Berat stabil</p>
                  <p className="num text-[18px] font-semibold">{weightG ? `${kg(weightG, 2)} kg` : "—"}</p>
                </div>
                <div className="rounded-2xl bg-concrete px-3 py-2.5">
                  <p className="text-graphite">Penyetor</p>
                  <p className="truncate text-[18px] font-semibold">{depositors.find((d) => d.id === depositorId)?.code ?? "Umum"}</p>
                </div>
                <div className="rounded-2xl bg-concrete px-3 py-2.5">
                  <p className="text-graphite">Nilai di toko</p>
                  <p className="num text-[18px] font-semibold">{rupiah(total)}</p>
                </div>
              </div>

              <div className="mt-auto flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={save}
                    disabled={!category || !weightG || Boolean(busy)}
                    className="flex h-14 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-leaf px-5 text-[17px] font-semibold text-paper hover:bg-forest disabled:cursor-not-allowed disabled:bg-[#a9b6ae]"
                  >
                    {busy === "simpan" ? <Spinner className="h-5 w-5" /> : <Check aria-hidden="true" className="h-5 w-5 text-lime" />}
                    {!category ? "Pilih jenis dulu" : agg.verdict === "YAKIN" && !changed ? "Sesuai, simpan" : "Simpan pilihan"}
                  </button>
                  {agg.verdict === "YAKIN" && !editing ? (
                    <button type="button" onClick={() => setEditing(true)} className="h-14 cursor-pointer rounded-2xl px-4 text-[15px] font-medium ring-1 ring-[#b9cbbf] hover:bg-concrete">
                      Ganti jenis atau grade
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                  {n < CAPTURE_MAX ? (
                    <button type="button" onClick={moreShots} className="cursor-pointer underline underline-offset-2">
                      Aduk &amp; foto lagi
                    </button>
                  ) : null}
                  <button type="button" onClick={cancel} className="cursor-pointer text-graphite underline underline-offset-2">
                    Batalkan karung ini
                  </button>
                  <span className="text-graphite">Keputusan akhir di tangan petugas; foto dan pilihanmu dipakai melatih kamera.</span>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {step === "selesai" && saved ? <SavedPanel saved={saved} onNext={next} /> : null}

        {error ? (
          <p role="alert" className="rounded-2xl bg-bad-bg px-4 py-3 text-[14px] text-bad">
            {error}
          </p>
        ) : null}
      </section>

      <aside aria-labelledby="struk" className="flex flex-col self-start rounded-[28px] bg-paper p-4 md:p-5 lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-104px)]">
        <div className="flex items-baseline justify-between gap-2 border-b border-dashed border-line pb-3">
          <h2 id="struk" className="text-[18px] font-semibold">
            Masuk toko hari ini
          </h2>
          <span className="text-[13px] text-graphite">{lines.length} karung</span>
        </div>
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

function SavedPanel({ saved, onNext }: { saved: NewListing; onNext: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(saved.qr, { margin: 1, width: 300, color: { dark: "#0c342c", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [saved.qr]);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-4">
        <div role="status" className="flex items-center gap-3 rounded-3xl bg-leaf p-4 text-paper">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lime">
            <Check aria-hidden="true" className="h-5 w-5 text-forest" strokeWidth={3} />
          </span>
          <span>
            <span className="block text-[18px] font-semibold">Tersimpan ke neraca TPS</span>
            <span className="text-[14px] text-mint">Tempel label ini di karung sebelum dipindah ke gudang.</span>
          </span>
        </div>
        <div className="flex gap-5 rounded-3xl border-2 border-dashed border-[#b9cbbf] p-5">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt={`QR karung ${saved.qr}`} className="h-36 w-36 shrink-0" />
          ) : (
            <span className="h-36 w-36 shrink-0 rounded-xl bg-concrete" />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[12px] tracking-wide text-graphite">KODE KARUNG</span>
            <span className="num truncate font-mono text-[15px] font-semibold">{saved.qr}</span>
            <span className="mt-2 text-[22px] leading-tight font-semibold">{material(saved.category).label}</span>
            <span className="flex items-center gap-2">
              <span className="rounded-lg bg-forest px-2 py-0.5 text-[14px] font-semibold text-lime">Grade {saved.grade}</span>
              <span className="num text-[20px] font-semibold">{kg(saved.weightG, 2)} kg</span>
            </span>
            <span className="text-[13px] text-graphite">
              {saved.station} · bacaan #{saved.seq} · {timeOnly(saved.listedAt)}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href={`/operator/label?codes=${saved.qr}`} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-forest text-[15px] font-semibold text-paper hover:bg-leaf">
            <Printer aria-hidden="true" className="h-4 w-4 text-lime" /> Cetak label
          </Link>
          <Link href={`/barang/${saved.qr}`} className="flex h-12 items-center rounded-2xl px-4 text-[15px] font-medium ring-1 ring-[#b9cbbf] hover:bg-concrete">
            Lihat di toko
          </Link>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="rounded-3xl bg-concrete p-5 text-[15px]">
          <p className="font-medium">Karung ini tampil di toko dengan harga {rupiah(saved.pricePerKg)}/kg.</p>
          <p className="mt-1 text-graphite">Nilai {rupiah(saved.total)}. Semua foto dan pilihanmu tersimpan sebagai data latih kamera.</p>
        </div>
        <button type="button" onClick={onNext} className="mt-auto flex h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-leaf text-[17px] font-semibold text-paper hover:bg-forest">
          <Scale aria-hidden="true" className="h-5 w-5 text-lime" /> Timbang karung berikutnya
        </button>
      </div>
    </div>
  );
}

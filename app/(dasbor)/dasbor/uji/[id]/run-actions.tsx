"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Upload, Square } from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";
import { kg } from "@/lib/format";
import { cn } from "@/lib/cn";

type Latest = { station: { id: string; lastSeenAt: string | null }; reading: { id: string; seq: number; weightG: number; ageSec: number } | null };

function useLatest(stationId: string | null, on = true) {
  const [latest, setLatest] = useState<Latest | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!stationId || !on) return;
    let alive = true;
    const tick = () =>
      api<Latest>(`/stations/${encodeURIComponent(stationId)}/latest-reading`)
        .then((r) => alive && (setLatest(r), setError(null)))
        .catch((e) => alive && setError((e as Error).message));
    tick();
    const t = setInterval(tick, 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [stationId, on]);
  return { latest, error };
}

function LiveWeight({ stationId }: { stationId: string }) {
  const { latest, error } = useLatest(stationId);
  const r = latest?.reading;
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-concrete p-5" aria-live="polite">
      <span className="text-[13px] text-graphite">Pembacaan stabil terbaru dari {stationId}</span>
      {r ? (
        <>
          <span className="num text-[40px] leading-none font-semibold">{kg(r.weightG, 3)} kg</span>
          <span className="text-[13px] text-graphite">
            Bacaan #{r.seq}, {r.ageSec} detik lalu
          </span>
        </>
      ) : (
        <span className="text-lg font-medium">Menunggu berat stabil…</span>
      )}
      {error ? <span className="text-[13px] text-bad">{error}</span> : null}
    </div>
  );
}

/** Uji galat timbangan: pilih beban acuan, lalu simpan pembacaan stabil terbaru. */
export function AccuracyPanel({ runId, stationId, loadsG, repetitions, counts }: { runId: string; stationId: string; loadsG: number[]; repetitions: number; counts: Record<string, number> }) {
  const router = useRouter();
  const [ref, setRef] = useState<number>(loadsG.find((l) => (counts[l] ?? 0) < repetitions) ?? loadsG[0]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ record: { observed: { readingG: number; errorG: number } } }>(`/tests/runs/${runId}/records`, { method: "POST", json: { referenceG: ref } });
      setMsg({ tone: "ok", text: `Tersimpan: ${kg(r.record.observed.readingG, 3)} kg, galat ${r.record.observed.errorG} g. Angkat beban, lalu letakkan lagi untuk ulangan berikutnya.` });
      router.refresh();
    } catch (e) {
      setMsg({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="flex flex-col gap-3">
        <p className="text-[15px] font-medium">Beban acuan</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Beban acuan">
          {loadsG.map((l) => {
            const n = counts[l] ?? 0;
            return (
              <button key={l} type="button" role="radio" aria-checked={ref === l} onClick={() => setRef(l)} className={cn("flex cursor-pointer flex-col items-start rounded-2xl px-4 py-3 text-left ring-1 ring-inset", ref === l ? "bg-ink text-paper ring-ink" : "ring-line hover:ring-ink")}>
                <span className="num text-lg font-semibold">{l / 1000} kg</span>
                <span className={cn("text-[12px]", ref === l ? "text-[#b9d3c6]" : "text-graphite")}>
                  {n}/{repetitions} ulangan
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <LiveWeight stationId={stationId} />
        <Button size="lg" onClick={save} loading={busy}>
          Simpan untuk beban {ref / 1000} kg
        </Button>
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      </div>
    </div>
  );
}

/** Uji kestabilan: rekam setiap menit secara otomatis selama durasi uji. */
export function StabilityPanel({ runId, stationId, minutes, recorded }: { runId: string; stationId: string; minutes: number; recorded: number }) {
  const router = useRouter();
  const [auto, setAuto] = useState(false);
  const [count, setCount] = useState(recorded);
  const [error, setError] = useState<string | null>(null);
  const [nextIn, setNextIn] = useState(60);
  const countRef = useRef(recorded);

  const record = async () => {
    try {
      await api(`/tests/runs/${runId}/records`, { method: "POST", json: { minute: countRef.current } });
      countRef.current += 1;
      setCount(countRef.current);
      setError(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    if (!auto) return;
    if (countRef.current > minutes) return setAuto(false);
    setNextIn(60);
    const tick = setInterval(() => {
      setNextIn((s) => {
        if (s <= 1) {
          record().then(() => {
            if (countRef.current > minutes) setAuto(false);
          });
          return 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <LiveWeight stationId={stationId} />
      <div className="flex flex-col gap-3">
        <p className="num text-[15px]">
          Terekam {count} dari {minutes + 1} titik (menit 0 sampai {minutes}).
        </p>
        <div className="flex flex-wrap gap-2">
          {count === 0 ? (
            <Button onClick={() => record().then(() => setAuto(true))}>
              <Play aria-hidden="true" className="h-4 w-4" /> Rekam menit 0 dan mulai otomatis
            </Button>
          ) : auto ? (
            <Button variant="secondary" onClick={() => setAuto(false)}>
              <Square aria-hidden="true" className="h-4 w-4" /> Hentikan otomatis (berikutnya {nextIn} dtk)
            </Button>
          ) : (
            <Button onClick={() => setAuto(true)} disabled={count > minutes}>
              <Play aria-hidden="true" className="h-4 w-4" /> Lanjutkan otomatis
            </Button>
          )}
          <Button variant="ghost" onClick={record} disabled={count > minutes}>
            Rekam sekarang
          </Button>
        </div>
        <p className="text-[13px] text-graphite">Biarkan halaman ini terbuka selama uji. Jangan sentuh beban 5 kg.</p>
        {error ? <Notice tone="bad">{error}</Notice> : null}
      </div>
    </div>
  );
}

/** Integrasi alat asli: rekam satu batch per transaksi setelah statusnya final. */
export function IntegrationPanel({ runId, target, recorded }: { runId: string; target: number; recorded: number }) {
  const router = useRouter();
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad" | "warn"; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ record: { pass: boolean; observed: { finalStatus: string; realStation: boolean; received: boolean } } }>(`/tests/runs/${runId}/records`, { method: "POST", json: { batchQr: qr } });
      const o = r.record.observed;
      setMsg(r.record.pass ? { tone: "ok", text: `Lengkap: status ${o.finalStatus}.` } : { tone: "warn", text: `Belum lengkap: stasiun asli ${o.realStation ? "ya" : "tidak"}, diterima ${o.received ? "ya" : "belum"}, status ${o.finalStatus}.` });
      setQr("");
      router.refresh();
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="num text-[15px]">
        Terekam {recorded} dari {target} transaksi. Jalankan alur Setoran, Kirim, dan Terima di aplikasi operator dengan stasiun asli, lalu rekam batch-nya di sini.
      </p>
      <div className="flex flex-wrap gap-2">
        <Input value={qr} onChange={(e) => setQr(e.target.value)} placeholder="NRC-B-…" className="max-w-xs" required />
        <Button type="submit" loading={busy} className="h-12">
          Rekam transaksi
        </Button>
      </div>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </form>
  );
}

/** Skenario otomatis: sekali jalan per uji. */
export function ExecutePanel({ runId, executed, hint }: { runId: string; executed: boolean; hint?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ records: number; durationMs: number }>(`/tests/runs/${runId}/execute`, { method: "POST" });
      setMsg({ tone: "ok", text: `Skenario selesai: ${r.records} baris terekam dalam ${(r.durationMs / 1000).toFixed(1)} detik.` });
      router.refresh();
    } catch (e) {
      setMsg({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      {hint ? <p className="max-w-[70ch] text-[15px] text-graphite">{hint}</p> : null}
      <div>
        <Button size="lg" onClick={run} loading={busy} disabled={executed}>
          <Play aria-hidden="true" className="h-4 w-4" /> {executed ? "Skenario sudah dijalankan" : busy ? "Menjalankan skenario…" : "Jalankan skenario"}
        </Button>
      </div>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </div>
  );
}

/** Unggah foto uji berlabel untuk evaluasi CV. */
export function CvUploadPanel({ runId, categories, modelLoaded }: { runId: string; categories: { code: string; name: string }[]; modelLoaded: boolean }) {
  const router = useRouter();
  const [label, setLabel] = useState(categories[0]?.code ?? "");
  const [files, setFiles] = useState<FileList | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad" | "warn"; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!files?.length) return setMsg({ tone: "bad", text: "Pilih minimal satu foto." });
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.set("label", label);
      for (const f of Array.from(files)) fd.append("file", f, f.name);
      const r = await api<{ results: { file: string; error?: string; pass?: boolean }[] }>(`/tests/runs/${runId}/cv-images`, { method: "POST", body: fd });
      const errs = r.results.filter((x) => x.error);
      const ok = r.results.filter((x) => !x.error);
      setMsg({ tone: errs.length ? "warn" : "ok", text: `${ok.length} foto dievaluasi (${ok.filter((x) => x.pass).length} tebakan benar).${errs.length ? ` ${errs.length} dilewati: ${errs.map((x) => `${x.file}: ${x.error}`).join("; ")}` : ""}` });
      setFiles(null);
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {!modelLoaded ? (
        <Notice tone="warn" title="Model belum terpasang">
          Letakkan berkas ONNX hasil notebook di models/ dan labels.json di sampingnya, lalu muat ulang server. Foto tetap terekam, tetapi tanpa prediksi.
        </Notice>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-[0.8fr_1.4fr_auto] sm:items-end">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Label sebenarnya
          <Select value={label} onChange={(e) => setLabel(e.target.value)}>
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Foto (JPEG/PNG, boleh banyak)
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(e.target.files)} className="h-12 rounded-xl border border-line px-3 py-2.5 text-[14px] file:mr-3 file:rounded-pill file:border-0 file:bg-concrete file:px-3 file:py-1" />
        </label>
        <Button type="submit" loading={busy} className="h-12">
          <Upload aria-hidden="true" className="h-4 w-4" /> Unggah dan evaluasi
        </Button>
      </div>
      <p className="text-[13px] text-graphite">Nama berkas berbentuk LABEL__nama.jpg memakai label dari nama berkas, sehingga satu unggahan dapat memuat beberapa kelas.</p>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </form>
  );
}

/** Menutup uji: ringkasan dihitung dan rekaman dikunci. */
export function FinishPanel({ runId, records }: { runId: string; records: number }) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"finish" | "abort" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const finish = async (abort: boolean) => {
    setBusy(abort ? "abort" : "finish");
    setError(null);
    try {
      await api(`/tests/runs/${runId}/finish`, { method: "POST", json: { abort, ...(notes.trim() ? { notes: notes.trim() } : {}) } });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Catatan uji (opsional)
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Kondisi ruangan, kejadian selama uji, atau penyimpangan dari prosedur." />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => finish(false)} loading={busy === "finish"} disabled={records === 0}>
          Selesaikan dan kunci uji
        </Button>
        <Button variant="ghost" onClick={() => finish(true)} loading={busy === "abort"}>
          Batalkan uji
        </Button>
      </div>
      <p className="text-[13px] text-graphite">Setelah dikunci, rekaman tidak dapat ditambah atau diubah. Ulangi dengan membuka uji baru.</p>
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </div>
  );
}

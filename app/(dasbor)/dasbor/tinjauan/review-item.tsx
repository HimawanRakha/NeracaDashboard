"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";
import { Terrazzo } from "@/components/brand/terrazzo";
import { StatusBadge } from "@/components/ui/status";
import { kg, deltaWeight, pct, dateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

export type ReviewRow = {
  id: string;
  ruleCode: string;
  ruleName: string;
  ruleVersion: number;
  objectType: string;
  objectId: string;
  objectQr: string | null;
  categoryCode: string | null;
  context: string;
  status: string;
  detail: Record<string, unknown>;
  createdAt: string;
  resolvedAt: string | null;
  resolution: string | null;
  resolutionNote: string | null;
  resolvedBy: string | null;
};

type D = Record<string, number | string | boolean | null>;

/** Angka pembanding yang dibutuhkan peninjau untuk memutuskan, per aturan. */
function Evidence({ r }: { r: ReviewRow }) {
  const d = r.detail as D;
  const rows: [string, string][] = [];
  if (r.ruleCode === "V1") {
    rows.push(["Berat kirim", `${kg(d.sendG as number)} kg`], ["Berat terima", `${kg(d.receiveG as number)} kg`], ["Selisih", `${deltaWeight(d.deltaG as number)} (${pct(d.deltaBp as number)})`], ["Toleransi kategori", pct(d.toleranceBp as number)]);
  } else if (r.ruleCode === "V2") {
    rows.push(["Periode", String(d.period)], ["Stok awal", `${kg(d.openingG as number)} kg`], ["Masuk periode", `${kg(d.inG as number)} kg`], ["Keluar periode", `${kg(d.outG as number)} kg`], ["Toleransi", `${pct(d.toleranceBp as number)} (${kg(d.toleranceG as number)} kg)`], ["Kelebihan", `${kg(d.excessG as number)} kg`]);
  } else if (r.ruleCode === "V3") {
    rows.push(["Jarak pHash terdekat", `${d.nearestDistance} bit (batas ${d.maxDistance})`], ["Mirip dengan batch", String(d.nearestBatchQr ?? "–")], ["Foto dibandingkan", String(d.compared)]);
  } else if (r.ruleCode === "V7") {
    rows.push(["Waktu kirim", dateTime(d.sendAt as string)], ["Waktu terima", dateTime(d.receiveAt as string)], ["Selisih", `${d.gapSec} detik`], ["Jam stasiun kirim tersinkron", d.sendClockSynced ? "Ya" : "Tidak"], ["Jam stasiun terima tersinkron", d.receiveClockSynced ? "Ya" : "Tidak"]);
  } else {
    for (const [k, v] of Object.entries(d)) rows.push([k, typeof v === "object" ? JSON.stringify(v) : String(v)]);
  }
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-line py-2 text-[14px]">
            <dt className="text-graphite">{k}</dt>
            <dd className="num text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {r.ruleCode === "V3" ? (
        <div className="grid grid-cols-2 gap-3">
          <figure className="flex flex-col gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/v1/photos/${r.objectId}`} alt={`Foto yang ditandai, batch ${r.objectQr ?? "belum terhubung"}`} className="aspect-[4/3] w-full rounded-xl bg-concrete object-cover" loading="lazy" />
            <figcaption className="text-[13px] text-graphite">Foto ini, {r.objectQr ?? "belum dipakai batch"}</figcaption>
          </figure>
          {d.nearestPhotoId ? (
            <figure className="flex flex-col gap-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/v1/photos/${d.nearestPhotoId}`} alt={`Foto pembanding dari batch ${d.nearestBatchQr}`} className="aspect-[4/3] w-full rounded-xl bg-concrete object-cover" loading="lazy" />
              <figcaption className="text-[13px] text-graphite">Pembanding, {String(d.nearestBatchQr)}</figcaption>
            </figure>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function ReviewItem({ r, canResolve }: { r: ReviewRow; canResolve: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [decision, setDecision] = useState<"ACCEPTED" | "REJECTED" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const submit = async () => {
    if (!decision) return setError("Pilih keputusan: terima sebagai wajar atau tolak.");
    if (note.trim().length < 10) return setError("Tulis catatan minimal 10 karakter berisi dasar keputusan.");
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ objectStatus: string | null }>(`/checks/${r.id}/resolve`, { method: "POST", json: { decision, note } });
      setDone(res.objectStatus ?? decision);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const resolved = Boolean(r.resolvedAt);
  return (
    <li className="flex flex-col gap-4 border-b border-line py-5">
      <div className="flex flex-wrap items-start gap-4">
        {r.objectQr ? <Terrazzo seed={r.objectQr} category={r.categoryCode} className="h-12 w-12 shrink-0" /> : <span className="h-12 w-12 shrink-0 rounded-md bg-concrete" aria-hidden="true" />}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="num rounded-pill bg-ink px-2 py-0.5 text-[12px] font-semibold text-paper">{r.ruleCode}</span>
            <span className="text-[16px] font-medium">{r.ruleName}</span>
          </p>
          <p className="text-[14px] text-graphite">
            {r.objectQr ? (
              <Link href={`/dasbor/paspor/${r.objectQr}`} className="font-medium text-ink underline underline-offset-4">
                {r.objectQr}
              </Link>
            ) : (
              r.objectType
            )}
            {r.context ? `, ${r.context}` : ""}, {dateTime(r.createdAt)}
          </p>
          {resolved ? (
            <p className="flex flex-wrap items-center gap-2 pt-1 text-[14px]">
              <StatusBadge status={r.resolution ?? "ACCEPTED"} label={r.resolution === "REJECTED" ? "Ditolak peninjau" : "Diterima peninjau"} />
              <span className="text-graphite">
                {r.resolvedBy}, {dateTime(r.resolvedAt)}: {r.resolutionNote}
              </span>
            </p>
          ) : null}
        </div>
        {!resolved ? (
          <Button variant={open ? "ghost" : "secondary"} size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? "Tutup rincian" : "Periksa"}
          </Button>
        ) : null}
      </div>
      {open && !resolved ? (
        <div className="flex flex-col gap-5 rounded-2xl bg-concrete p-5 md:ml-16">
          <Evidence r={r} />
          {done ? (
            <Notice tone="ok" title="Temuan ditutup">Status objek sekarang: {done}. Keputusan dan catatan tercatat di log audit.</Notice>
          ) : canResolve ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="pb-2 text-[15px] font-medium">Keputusan peninjau</legend>
              <div className="flex flex-wrap gap-2" role="radiogroup">
                {(
                  [
                    ["ACCEPTED", "Terima sebagai wajar"],
                    ["REJECTED", "Tolak"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={decision === v}
                    onClick={() => setDecision(v)}
                    className={cn("h-11 cursor-pointer rounded-pill px-5 text-[15px] ring-1 ring-inset", decision === v ? (v === "REJECTED" ? "bg-bad text-paper ring-bad" : "bg-ink text-paper ring-ink") : "bg-paper ring-line hover:ring-ink")}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Catatan (wajib, tercatat di audit)
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Selisih karena karung basah kena hujan, dikonfirmasi pengirim lewat telepon." aria-invalid={error ? true : undefined} />
                <span className="text-[13px] font-normal text-graphite">Berat asli tidak diubah. Keputusan hanya mengubah status objek.</span>
              </label>
              {error ? <Notice tone="bad">{error}</Notice> : null}
              <div>
                <Button onClick={submit} loading={busy}>
                  Simpan keputusan
                </Button>
              </div>
            </fieldset>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

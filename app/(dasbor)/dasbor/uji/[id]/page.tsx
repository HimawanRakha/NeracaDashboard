import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { KIND_META } from "@/lib/testing/kinds";
import { computeSummary } from "@/lib/testing/summaries";
import { cvStatus } from "@/lib/cv";
import { PageHeader, Section, Fact } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/status";
import { buttonClass } from "@/components/ui/button";
import { dateTime } from "@/lib/format";
import { AccuracyPanel, StabilityPanel, IntegrationPanel, ExecutePanel, CvUploadPanel, FinishPanel } from "./run-actions";

export const dynamic = "force-dynamic";

type J = Record<string, unknown>;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const run = await prisma.testRun.findUnique({ where: { id }, select: { code: true } });
  return { title: run?.code ?? "Uji" };
}

const SUMMARY_LABEL: Record<string, string> = {
  overallMaxErrorPct: "Galat maksimum (%)",
  records: "Baris",
  loadG: "Beban (g)",
  startG: "Bacaan awal (g)",
  maxChangeG: "Perubahan maksimum (g)",
  minutes: "Titik rekam",
  weighings: "Penimbangan",
  stored: "Tersimpan",
  resent: "Terkirim ulang",
  lost: "Hilang",
  duplicated: "Tersimpan ganda",
  duplicateSubmissions: "Kiriman duplikat",
  batches: "Batch",
  traced: "Tertelusur",
  tracedPct: "Tertelusur (%)",
  inserted: "Anomali disisipkan",
  detected: "Terdeteksi",
  controls: "Batch kontrol",
  controlsCorrect: "Kontrol benar",
  controlsFlagged: "Kontrol salah tandai",
  pairs: "Pasangan klaim",
  doubleRejected: "Klaim kedua ditolak",
  ratio: "Rasio",
  otherPurposeAccepted: "Tujuan lain diterima",
  otherPurposeTried: "Tujuan lain dicoba",
  images: "Foto",
  modelVersion: "Versi model",
  modelMissing: "Model tidak ada",
  noSuggestion: "Tanpa saran (di bawah ambang)",
  medianLatencyMs: "Median latensi (ms)",
  accuracy: "Akurasi",
  macroF1: "F1 makro",
  lots: "Lot",
  withRecommendation: "Dengan rekomendasi",
  combined: "Gabungan",
  medianSec: "Median (detik)",
  p90Sec: "Persentil 90 (detik)",
  transactions: "Transaksi",
  complete: "Lengkap",
  combinedExamples: "Contoh gabungan lot",
  within60: "Selesai ≤ 60 detik",
  within60Pct: "Selesai ≤ 60 detik (%)",
};

const COL_LABEL: Record<string, string> = {
  anomaly: "Anomali",
  rule: "Aturan",
  inserted: "Disisipkan",
  detected: "Terdeteksi",
  notes: "Catatan",
  referenceG: "Beban acuan (g)",
  readings: "Bacaan (g)",
  n: "n",
  meanG: "Rerata (g)",
  meanErrorPct: "Galat rerata (%)",
  maxErrorPct: "Galat maks. (%)",
  label: "Kelas",
  precision: "Precision",
  recall: "Recall",
  f1: "F1",
};
const TABLE_LABEL: Record<string, string> = { types: "Per jenis anomali", loads: "Per beban acuan", classes: "Per kelas" };
const COL_ORDER = ["anomaly", "rule", "label", "referenceG", "n", "inserted", "detected", "readings", "meanG", "meanErrorPct", "maxErrorPct", "precision", "recall", "f1", "notes"];

function show(v: unknown): string {
  if (v === null || v === undefined) return "–";
  if (typeof v === "boolean") return v ? "Ya" : "Tidak";
  if (typeof v === "number") return v.toLocaleString("id-ID", { maximumFractionDigits: 3 });
  if (Array.isArray(v)) return v.map(show).join(", ");
  if (typeof v === "object") return Object.entries(v as J).map(([k, x]) => `${k}: ${show(x)}`).join(", ");
  return String(v);
}

function SummaryView({ summary }: { summary: J }) {
  const scalars = Object.entries(summary).filter(([, v]) => !Array.isArray(v) && (typeof v !== "object" || v === null));
  const tables = Object.entries(summary).filter(([, v]) => Array.isArray(v) && v.length > 0 && typeof v[0] === "object" && !Array.isArray(v[0])) as [string, J[]][];
  const labels = Array.isArray(summary.labels) ? (summary.labels as string[]) : null;
  const matrix = Array.isArray(summary.matrix) ? (summary.matrix as number[][]) : null;
  const objects = Object.entries(summary).filter(([, v]) => v && typeof v === "object" && !Array.isArray(v)) as [string, J][];
  return (
    <div className="flex flex-col gap-6">
      {scalars.length ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
          {scalars.map(([k, v]) => (
            <Fact key={k} label={SUMMARY_LABEL[k] ?? k} value={show(v)} />
          ))}
        </dl>
      ) : null}
      {tables.map(([k, rows]) => {
        const cols = Object.keys(rows[0]).sort((a, b) => (COL_ORDER.indexOf(a) + 100 * Number(!COL_ORDER.includes(a))) - (COL_ORDER.indexOf(b) + 100 * Number(!COL_ORDER.includes(b))));
        return (
          <div key={k} className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[14px]">
              <caption className="pb-2 text-left text-[13px] text-graphite">{TABLE_LABEL[k] ?? k}</caption>
              <thead>
                <tr className="border-b border-line text-left text-graphite">
                  {cols.map((c) => (
                    <th key={c} className="py-2 pr-4 font-normal">
                      {COL_LABEL[c] ?? c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-line">
                    {cols.map((c) => (
                      <td key={c} className="num py-2 pr-4">
                        {show(r[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
      {labels && matrix && labels.length ? (
        <div className="overflow-x-auto">
          <table className="text-[13px]">
            <caption className="pb-2 text-left text-[13px] text-graphite">Matriks kebingungan (baris = label sebenarnya, kolom = prediksi)</caption>
            <thead>
              <tr>
                <th className="p-2" />
                {labels.map((l) => (
                  <th key={l} scope="col" className="num p-2 font-normal text-graphite">
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row, i) => (
                <tr key={labels[i]}>
                  <th scope="row" className="num p-2 text-left font-normal text-graphite">
                    {labels[i]}
                  </th>
                  {row.map((v, j) => (
                    <td key={j} className={i === j ? "num bg-ink p-2 text-center font-semibold text-paper" : v ? "num bg-concrete-2 p-2 text-center" : "num p-2 text-center text-mute"}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {objects.map(([k, v]) => (
        <p key={k} className="text-[14px]">
          <span className="text-graphite">{k}: </span>
          <span className="num">{show(v)}</span>
        </p>
      ))}
    </div>
  );
}

export default async function UjiDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = await prisma.testRun.findUnique({ where: { id }, include: { startedBy: { select: { name: true } } } });
  if (!run) notFound();
  const records = await prisma.testRecord.findMany({ where: { runId: run.id }, orderBy: { seq: "asc" } });
  const meta = KIND_META[run.kind];
  const summary = ((run.summary as J | null) ?? computeSummary(run, records)) as J;
  const running = run.state === "RUNNING";
  const config = run.config as J;
  const [categories, cv] = await Promise.all([run.kind === "CV_EVAL" ? prisma.materialCategory.findMany({ orderBy: { code: "asc" } }) : [], run.kind === "CV_EVAL" ? cvStatus() : null]);

  const counts: Record<string, number> = {};
  if (run.kind === "SCALE_ACCURACY") for (const r of records) counts[String((r.input as J).referenceG)] = (counts[String((r.input as J).referenceG)] ?? 0) + 1;
  const passCount = records.filter((r) => r.pass === true).length;
  const judged = records.filter((r) => r.pass !== null).length;

  return (
    <>
      <div className="pt-8">
        <Link href="/dasbor/uji" className="inline-flex items-center gap-1.5 text-sm text-graphite hover:text-ink">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Pusat uji
        </Link>
      </div>
      <PageHeader
        className="pt-4 md:pt-6"
        title={run.code}
        lede={`${run.title}. ${meta.description}`}
        actions={
          <>
            <a href={`/api/v1/tests/runs/${run.id}/export?rows=table`} download className={buttonClass("primary")}>
              <Download aria-hidden="true" className="h-4 w-4" /> {meta.table} (CSV)
            </a>
            <a href={`/api/v1/tests/runs/${run.id}/export?rows=all`} download className={buttonClass("secondary")}>
              <Download aria-hidden="true" className="h-4 w-4" /> Semua rekaman
            </a>
          </>
        }
      />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 sm:grid-cols-3 lg:grid-cols-6">
        <Fact label="Status" value={<StatusBadge status={run.state} />} />
        <Fact label="Dibuka" value={dateTime(run.startedAt)} sub={run.startedBy.name} />
        <Fact label="Selesai" value={run.finishedAt ? dateTime(run.finishedAt) : "–"} />
        <Fact label="Stasiun" value={run.stationId ?? "–"} sub={run.firmware ? `firmware ${run.firmware}` : undefined} />
        <Fact label="Versi aturan / model" value={`v${run.ruleVersion ?? "–"}`} sub={run.modelVersion ?? "model belum terpasang"} />
        <Fact label="Baris terekam" value={String(records.length)} sub={judged ? `${passCount}/${judged} sesuai harapan` : undefined} />
      </dl>
      <p className="num pt-3 text-[13px] text-graphite">Konfigurasi: {show(config)}</p>

      {running ? (
        <Section title="Jalankan uji" className="mt-8">
          {run.kind === "SCALE_ACCURACY" && run.stationId ? (
            <AccuracyPanel runId={run.id} stationId={run.stationId} loadsG={(config.loadsG as number[]) ?? [500, 1000, 2000, 5000, 10000]} repetitions={Number(config.repetitions ?? 5)} counts={counts} />
          ) : run.kind === "SCALE_STABILITY" && run.stationId ? (
            <StabilityPanel runId={run.id} stationId={run.stationId} minutes={Number(config.minutes ?? 10)} recorded={records.length} />
          ) : run.kind === "INTEGRATION" ? (
            <IntegrationPanel runId={run.id} target={Number(config.transactions ?? 10)} recorded={records.length} />
          ) : run.kind === "CV_EVAL" ? (
            <CvUploadPanel runId={run.id} categories={categories.map((c) => ({ code: c.code, name: c.name }))} modelLoaded={Boolean(cv?.loaded)} />
          ) : (
            <ExecutePanel
              runId={run.id}
              executed={records.length > 0}
              hint={run.kind === "OFFLINE_QUEUE" ? `Skenario mensimulasikan stasiun ${run.stationId ?? ""} yang putus koneksi: pembacaan diantrekan, dikirim ulang dalam satu batch, dan duplikat ditolak idempoten. Untuk alat asli, cabut Wi-Fi ESP32 selama ${config.weighings ?? 10} penimbangan lalu sambungkan kembali sebelum menjalankan.` : undefined}
            />
          )}
        </Section>
      ) : null}

      <Section title={running ? "Ringkasan sementara" : "Ringkasan"} description={running ? "Dihitung ulang setiap kali halaman dimuat; dikunci saat uji diselesaikan." : run.notes ?? undefined}>
        {records.length === 0 ? <p className="text-graphite">Belum ada rekaman.</p> : <SummaryView summary={summary} />}
      </Section>

      <Section title={`Rekaman per baris (${records.length})`} description="Setiap baris tidak dapat diubah. Kolom harapan dan hasil dibandingkan untuk menentukan kesesuaian.">
        {records.length === 0 ? (
          <p className="text-graphite">Rekaman akan muncul di sini.</p>
        ) : (
          <div className="max-h-[640px] overflow-auto">
            <table className="w-full min-w-[900px] text-[13px]">
              <thead className="sticky top-0 bg-paper">
                <tr className="border-b border-line text-left text-graphite">
                  <th className="py-2 pr-3 font-normal">#</th>
                  <th className="py-2 pr-3 font-normal">Label</th>
                  <th className="py-2 pr-3 font-normal">Masukan</th>
                  <th className="py-2 pr-3 font-normal">Harapan</th>
                  <th className="py-2 pr-3 font-normal">Hasil</th>
                  <th className="py-2 font-normal">Sesuai</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id.toString()} className="border-b border-line align-top">
                    <td className="num py-2 pr-3">{r.seq}</td>
                    <td className="py-2 pr-3">{r.label ?? "–"}</td>
                    <td className="num max-w-[240px] py-2 pr-3 break-words">{show(r.input)}</td>
                    <td className="num max-w-[200px] py-2 pr-3 break-words">{show(r.expected)}</td>
                    <td className="num max-w-[320px] py-2 pr-3 break-words">{show(r.observed)}</td>
                    <td className="py-2">{r.pass === null ? <span className="text-graphite">–</span> : <StatusBadge status={r.pass ? "PASS" : "REJECTED"} label={r.pass ? "Sesuai" : "Tidak"} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {running ? (
        <Section title="Tutup uji">
          <FinishPanel runId={run.id} records={records.length} />
        </Section>
      ) : null}
    </>
  );
}

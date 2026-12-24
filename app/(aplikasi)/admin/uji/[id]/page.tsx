import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TestState } from "@/components/admin/test-center";
import { AccuracyDesk, CalibrationDesk, CaseTable } from "@/components/admin/test-run";
import { AppHead, Figure, Section } from "@/components/app/app-head";
import { dateTime } from "@/lib/format";
import { TEST_LABEL } from "@/lib/labels";
import { testScore } from "@/lib/test-score";
import { accuracyCandidates, testDetail } from "@/lib/testing";

export const metadata: Metadata = { title: "Hasil uji" };

const EXTRA: Record<string, [string, string][]> = {
  NERACA_STOK: [["barisStok", "baris stok diperiksa"], ["transaksiAcak", "transaksi acak dicoba"], ["jejak", "jejak perubahan diperiksa"]],
  SELISIH_RESI: [["kiriman", "kiriman dicoba"], ["ditandai", "ditandai"]],
  REKOMENDASI: [["hematRata", "% lebih hemat rata-rata"], ["hematTerbesar", "% hemat terbesar"]],
  KALIBRASI_TIMBANGAN: [["galatRataPersen", "% galat rata-rata"], ["galatTerbesarPersen", "% galat terbesar"]],
  AKURASI_AI: [["tingkatTepatPersen", "% tingkat mutu tepat"], ["selisihRataPoin", "poin selisih rata-rata"]],
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await testDetail((await params).id);
  if (!t) notFound();
  const running = t.state === "BERJALAN";
  const candidates = running && t.kind === "AKURASI_AI" ? await accuracyCandidates(t.id) : [];
  return (
    <>
      <AppHead title={TEST_LABEL[t.kind]} back={{ href: "/admin/uji", label: "Pusat uji" }} action={<TestState t={t} />}>{t.station ? `${t.station.id} ${t.station.name}, ` : ""}{dateTime(t.endedAt ?? t.startedAt)}</AppHead>
      {running ? (t.kind === "KALIBRASI_TIMBANGAN" ? <CalibrationDesk run={t} /> : <AccuracyDesk run={t} candidates={candidates} />) : (
        <dl className="grid grid-cols-2 gap-x-8 gap-y-7 border-y border-line py-8 lg:grid-cols-4">
          <Figure value={testScore({ summary: t.summary, records: t.records.length })} label="kasus lolos" />
          {(EXTRA[t.kind] ?? []).filter(([k]) => t.summary?.[k] !== undefined).map(([k, l]) => <Figure key={k} value={Number(t.summary![k]).toLocaleString("id-ID")} label={l} />)}
        </dl>
      )}
      {t.records.length ? <Section title={running ? "Data yang sudah masuk" : "Rincian"} className="pt-12 first:pt-12"><CaseTable kind={t.kind} records={t.records} /></Section> : null}
    </>
  );
}

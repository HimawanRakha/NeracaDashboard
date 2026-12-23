import type { TestRecord, TestRun } from "@prisma/client";
import { KIND_META } from "./kinds";
import { computeSummary } from "./summaries";

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? String(v) : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(rows: unknown[][]) {
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

const kg = (g: number | null | undefined) => (g === null || g === undefined ? "" : (g / 1000).toFixed(3));
const wib = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }).replace(" ", "T") + "+07:00" : "";

function header(run: TestRun) {
  const meta = KIND_META[run.kind];
  return [
    [`# CycleSale — ${meta.table} — ${run.title}`],
    [`# Kode uji: ${run.code}`, `Dibuka: ${wib(run.startedAt)}`, `Ditutup: ${run.finishedAt ? wib(run.finishedAt) : "BELUM DITUTUP"}`, `Status: ${run.state}`],
    [`# Versi aturan: ${run.ruleVersion ?? "-"}`, `Model CV: ${run.modelVersion ?? "-"}`, `Firmware: ${run.firmware ?? "-"}`, `Stasiun: ${run.stationId ?? "-"}`],
  ];
}

/** Tabel Lampiran dengan kolom sesuai proposal. */
export function exportTable(run: TestRun, records: TestRecord[]): string {
  const s = (run.summary as J | null) ?? computeSummary(run, records);
  const rows = records.map((r) => ({ seq: r.seq, label: r.label, input: r.input as J, observed: r.observed as J, expected: (r.expected ?? {}) as J, pass: r.pass }));
  const out: unknown[][] = [...header(run)];

  switch (run.kind) {
    case "SCALE_ACCURACY": {
      const reps = Math.max(5, ...(s.loads as J[]).map((l) => l.n));
      out.push(["Beban acuan (kg)", ...Array.from({ length: reps }, (_, i) => `Bacaan ${i + 1} (kg)`), "Rata-rata (kg)", "Galat rata-rata (%)", "Galat maks. (%)", "Status kirim", "Catatan"]);
      for (const l of s.loads as J[]) {
        const readings = (l.readings as number[]).map(kg);
        out.push([kg(l.referenceG), ...readings, ...Array(reps - readings.length).fill(""), kg(l.meanG), l.meanErrorPct, l.maxErrorPct, "Semua tersimpan (201)", l.n < 5 ? `${l.n} ulangan` : ""]);
      }
      break;
    }
    case "SCALE_STABILITY": {
      out.push(["Menit ke-", "Pembacaan (kg)", "Selisih dari awal (g)"]);
      for (const r of rows) out.push([r.input.minute, kg(r.observed.readingG), r.observed.diffFromStartG]);
      out.push(["Perubahan terbesar (g)", "", s.maxChangeG]);
      break;
    }
    case "OFFLINE_QUEUE": {
      out.push(["Uji", "Penimbangan", "Tersimpan", "Terkirim ulang", "Hilang", "Ganda", "Kiriman ulang dengan seq sama", "Catatan"]);
      out.push(["Putus koneksi lalu kirim ulang", s.weighings, s.stored, s.resent, s.lost, s.duplicated, s.duplicateSubmissions, "Ganda = baris tersimpan lebih dari sekali; kiriman ulang dijawab 200"]);
      out.push([]);
      out.push(["Nomor urut", "Waktu timbang", "Waktu diterima", "Jeda (detik)", "Terkirim ulang", "Tersimpan", "Kiriman ganda"]);
      for (const r of rows) out.push([r.input.seq, wib(r.observed.measuredAt), wib(r.observed.receivedAt), r.observed.delaySec, r.observed.resent ? "ya" : "tidak", r.observed.stored ? "ya" : "tidak", r.observed.duplicateSubmissions]);
      break;
    }
    case "CHAIN_TRACE": {
      out.push(["Batch", "Asal", "Kategori", "Titik terakhir tercapai", "Lot", "Tertelusuri", "Catatan"]);
      for (const r of rows) out.push([r.input.batchQr, r.input.origin, r.input.category, r.observed.lastPoint, r.observed.lotQr, r.observed.complete ? "ya" : "tidak", (r.observed.missing as string[]).join("; ")]);
      out.push(["Tertelusuri ujung ke ujung", "", "", "", "", `${s.traced}/${s.batches} (${s.tracedPct}%)`, ""]);
      break;
    }
    case "ANOMALY_DETECTION": {
      out.push(["Jenis anomali", "Aturan", "Jumlah disisipkan", "Jumlah terdeteksi", "Catatan"]);
      for (const t of s.types as J[]) out.push([t.anomaly, t.rule, t.inserted, t.detected, (t.notes as string[]).join("; ")]);
      out.push(["Batch kontrol (tanpa anomali)", "-", s.controls, s.controlsFlagged, `${s.controlsCorrect} dari ${s.controls} batch kontrol berstatus Terverifikasi`]);
      break;
    }
    case "DOUBLE_CLAIM": {
      out.push(["Jenis anomali", "Aturan", "Jumlah disisipkan", "Jumlah terdeteksi", "Catatan"]);
      out.push(["Klaim ganda serentak (tujuan sama)", "Registri klaim", s.pairs, s.doubleRejected, `Klaim kedua dijawab 409; ${s.otherPurposeAccepted}/${s.otherPurposeTried} klaim tujuan berbeda diterima`]);
      out.push([]);
      out.push(["Pasangan", "Klaim ke-", "Batch", "Tonase (kg)", "Tujuan", "Kode jawaban", "Ditolak"]);
      for (const r of rows) out.push([r.input.pair, r.input.attempt ?? "-", r.input.batchQr, kg(r.input.amountG), r.input.purpose, r.observed.httpCode, r.observed.rejected ? "ya" : "tidak"]);
      break;
    }
    case "CV_EVAL": {
      out.push(["Kelas", "Jumlah citra lokal", "Precision", "Recall", "F1"]);
      for (const c of (s.classes as J[]) ?? []) out.push([c.label, c.n, c.precision, c.recall, c.f1]);
      out.push(["Macro-F1", s.images, "", "", s.macroF1]);
      out.push([`# Akurasi ${s.accuracy}; model ${s.modelVersion ?? "belum dimuat"}; median waktu inferensi ${s.medianLatencyMs ?? "-"} ms`]);
      if (s.labels?.length) {
        out.push([]);
        out.push(["Matriks kebingungan (baris = label benar, kolom = prediksi)", ...s.labels]);
        (s.labels as string[]).forEach((l, i) => out.push([l, ...(s.matrix as number[][])[i]]));
      }
      break;
    }
    case "MATCHING": {
      out.push(["Stok/lot", "Kebutuhan pembeli", "Rekomendasi sistem"]);
      for (const r of rows) {
        const recs = (r.observed.recommendations as J[]) ?? [];
        const lot = `${r.input.lotQr} — ${r.input.category}, ${kg(r.input.weightG)} kg, grade ${r.input.grade}`;
        if (recs.length === 0) out.push([lot, "-", r.observed.note ?? "Tidak ada rekomendasi"]);
        for (const x of recs) {
          out.push([
            lot,
            `${x.buyer}: min ${kg(x.minVolumeG)} kg, jarak ${x.distanceKm} km`,
            `Skor ${x.score}; volume ${kg(x.volumeG)} kg${(x.combinedLots as string[]).length > 1 ? ` (gabungan ${(x.combinedLots as string[]).join(" + ")})` : ""}; harga acuan Rp${x.priceRef.minPerKg}–${x.priceRef.maxPerKg}/kg; ${(x.reasons as string[]).join("; ")}`,
          ]);
        }
      }
      break;
    }
    case "RECORDING_TIME": {
      out.push(["Batch", "Unit", "Layar alur A dibuka", "QR terbit", "Durasi (detik)"]);
      for (const r of rows) out.push([r.input.batchQr, r.input.unit, wib(r.observed.flowStartedAt), wib(r.observed.createdAt), r.observed.durationSec]);
      out.push(["Median (detik)", "", "", "", s.medianSec]);
      out.push(["Persentil ke-90 (detik)", "", "", "", s.p90Sec]);
      out.push(["Selesai ≤ 60 detik", "", "", "", `${s.within60}/${s.transactions} (${s.within60Pct}%)`]);
      break;
    }
    case "INTEGRATION": {
      out.push(["Transaksi", "Batch", "Pembacaan (stasiun: kg)", "Status verifikasi akhir", "Lengkap"]);
      for (const r of rows) out.push([r.input.transaction, r.input.batchQr, (r.observed.readings as J[]).map((x) => `${x.step} ${x.stationId}: ${kg(x.weightG)}`).join("; "), r.observed.finalStatus, r.pass ? "ya" : "tidak"]);
      out.push(["Transaksi lengkap", "", "", "", s.ratio]);
      break;
    }
  }
  return "\uFEFF" + csv(out) + "\r\n";
}

/** Semua baris rekaman apa adanya (untuk arsip bukti). */
export function exportRecords(run: TestRun, records: TestRecord[]): string {
  const out: unknown[][] = [...header(run), ["Baris", "Label", "Masukan", "Harapan", "Hasil", "Lolos", "Pembacaan", "Foto", "Waktu"]];
  for (const r of records) {
    out.push([r.seq, r.label, JSON.stringify(r.input), r.expected ? JSON.stringify(r.expected) : "", JSON.stringify(r.observed), r.pass === null ? "" : r.pass ? "ya" : "tidak", r.readingId?.toString() ?? "", r.photoId ?? "", wib(r.at)]);
  }
  return "\uFEFF" + csv(out) + "\r\n";
}

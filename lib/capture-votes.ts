/**
 * Menggabungkan hasil kamera dari beberapa foto satu karung (foto & aduk).
 * Murni, tanpa akses basis data, sehingga dipakai di server, layar kasir, dan uji.
 *
 * Label model boleh berbentuk "PET_BENING" (jenis saja) atau "PET_BENING:B" (jenis dan grade).
 * Selama model belum menilai grade, grade diputuskan petugas.
 */

export const CAPTURE_MIN = 3; // minimal foto sebelum boleh diperiksa
export const CAPTURE_TARGET = 5; // jumlah foto normal
export const CAPTURE_MAX = 7; // bila foto tidak sepakat, tambah sampai 7
export const CAPTURE_GAP_MS = 3000; // jeda minimal antar foto
export const CAPTURE_SURE_P = 0.7; // keyakinan minimal per foto (sama dengan CV_CONFIDENT)
export const CAPTURE_SURE_SHARE = 0.8; // porsi foto yang harus sepakat
export const DRIFT_WARN = 0.02; // berat antar foto berubah lebih dari 2%

export type GradeCode = "A" | "B" | "C";
export type CvTop = { label: string; p: number }[] | null | undefined;
export type ShotInput = { shotIndex: number; cvTop: CvTop; weightG?: number | null };

export type ShotVote = { shotIndex: number; category: string | null; grade: GradeCode | null; p: number | null };
export type Tally = { code: string; votes: number; share: number; meanP: number };

export type Verdict =
  /** Foto cukup sepakat dan yakin: petugas cukup menekan "Sesuai". */
  | "YAKIN"
  /** Foto tidak sepakat atau kurang yakin: petugas memilih sendiri. */
  | "RAGU"
  /** Model belum terpasang: semua dipilih petugas, foto tetap jadi data latih. */
  | "TANPA_MODEL";

export type Aggregate = {
  n: number;
  withCv: number;
  votes: ShotVote[];
  categories: Tally[];
  grades: Tally[];
  category: Tally | null;
  grade: Tally | null;
  verdict: Verdict;
  /** Jumlah foto yang dituju saat ini (5, atau 7 bila belum sepakat). */
  target: number;
  /** Tiga foto pertama sudah sepakat dan yakin: boleh berhenti lebih awal. */
  canStopEarly: boolean;
  /** Pengambilan foto selesai: target tercapai atau boleh berhenti. */
  done: boolean;
  drift: { firstG: number; lastG: number; maxShare: number; warn: boolean } | null;
};

const GRADES = new Set(["A", "B", "C"]);

export function parseLabel(label: string): { category: string; grade: GradeCode | null } {
  const [category, grade] = label.split(":");
  return { category, grade: grade && GRADES.has(grade) ? (grade as GradeCode) : null };
}

function tally<T extends string>(items: { key: T; p: number }[], n: number): Tally[] {
  const m = new Map<T, { votes: number; sumP: number }>();
  for (const it of items) {
    const cur = m.get(it.key) ?? { votes: 0, sumP: 0 };
    cur.votes += 1;
    cur.sumP += it.p;
    m.set(it.key, cur);
  }
  return [...m.entries()]
    .map(([code, v]) => ({ code, votes: v.votes, share: n ? v.votes / n : 0, meanP: v.sumP / v.votes }))
    .sort((a, b) => b.votes - a.votes || b.meanP - a.meanP);
}

export function aggregateShots(shots: ShotInput[]): Aggregate {
  const sorted = [...shots].sort((a, b) => a.shotIndex - b.shotIndex);
  const votes: ShotVote[] = sorted.map((s) => {
    const top = s.cvTop?.[0];
    if (!top) return { shotIndex: s.shotIndex, category: null, grade: null, p: null };
    const { category, grade } = parseLabel(top.label);
    return { shotIndex: s.shotIndex, category, grade, p: top.p };
  });
  const withCvVotes = votes.filter((v) => v.category !== null);
  const withCv = withCvVotes.length;
  const categories = tally(withCvVotes.map((v) => ({ key: v.category as string, p: v.p ?? 0 })), withCv);
  const gradeVotes = withCvVotes.filter((v) => v.grade !== null);
  const grades = tally(gradeVotes.map((v) => ({ key: v.grade as string, p: v.p ?? 0 })), gradeVotes.length);
  const category = categories[0] ?? null;
  const grade = grades[0] ?? null;

  let verdict: Verdict;
  if (withCv === 0) verdict = "TANPA_MODEL";
  else if (withCv >= CAPTURE_MIN && category && category.share >= CAPTURE_SURE_SHARE && category.meanP >= CAPTURE_SURE_P) verdict = "YAKIN";
  else verdict = "RAGU";

  const firstThree = withCvVotes.slice(0, CAPTURE_MIN);
  const canStopEarly =
    firstThree.length === CAPTURE_MIN &&
    votes.slice(0, CAPTURE_MIN).every((v) => v.category !== null) &&
    firstThree.every((v) => v.category === firstThree[0].category && (v.p ?? 0) >= CAPTURE_SURE_P) &&
    (grade === null || firstThree.every((v) => v.grade === firstThree[0].grade));

  const n = sorted.length;
  const target = verdict === "RAGU" && n >= CAPTURE_TARGET ? CAPTURE_MAX : CAPTURE_TARGET;
  const done = n >= target || canStopEarly;

  const weights = sorted.map((s) => s.weightG).filter((w): w is number => typeof w === "number" && w > 0);
  const drift =
    weights.length >= 2
      ? (() => {
          const firstG = weights[0];
          const maxShare = Math.max(...weights.map((w) => Math.abs(w - firstG) / firstG));
          return { firstG, lastG: weights[weights.length - 1], maxShare, warn: maxShare > DRIFT_WARN };
        })()
      : null;

  return { n, withCv, votes, categories, grades, category, grade, verdict, target, canStopEarly, done, drift };
}

/** Foto terbaik untuk ditampilkan di toko: yang paling yakin pada jenis akhir, atau foto pertama. */
export function bestShot<T extends ShotInput>(shots: T[], finalCategory: string): T | null {
  if (shots.length === 0) return null;
  let best: T | null = null;
  let bestP = -1;
  for (const s of shots) {
    const top = s.cvTop?.[0];
    if (!top) continue;
    const { category } = parseLabel(top.label);
    if (category === finalCategory && top.p > bestP) {
      best = s;
      bestP = top.p;
    }
  }
  return best ?? [...shots].sort((a, b) => a.shotIndex - b.shotIndex)[0];
}

/** Alasan cepat saat petugas menurunkan grade atau mengganti usulan. */
export const REVIEW_REASONS = [
  { code: "kotor", label: "Kotor" },
  { code: "basah", label: "Basah" },
  { code: "label", label: "Masih berlabel" },
  { code: "tutup", label: "Ada tutup botol" },
  { code: "campur", label: "Tercampur material lain" },
  { code: "isi", label: "Ada sisa isi" },
] as const;
export type ReasonCode = (typeof REVIEW_REASONS)[number]["code"];
export const REASON_CODES: string[] = REVIEW_REASONS.map((r) => r.code);

/** Mengenali kolom, tanggal, berat, dan jenis material dari tabel aplikasi lain. Aman dipakai di peramban. */
import type { MaterialCode } from "../materials";

/** Nomor kolom; -1 berarti tidak ada. */
export type Columns = { date: number; kind: number; weight: number; ref: number };
export type Layout = {
  /** Baris judul pada tabel. */
  head: number;
  names: string[];
  cols: Columns;
  /** Terisi bila setiap jenis punya kolom sendiri (tabel melebar). */
  wide: number[];
  grams: boolean;
};
/** Satu baris yang sudah terbaca. `r` adalah sidik jenis dan kode barisnya, bukan nama nasabah. */
export type RawRow = { line: number; d: string; kind: string; g: number; r: string };
export type Problem = { text: string; lines: number[] };

export const MAX_ROWS = 6000;
export const MAX_AGE_DAYS = 366;
const MAX_G = 5_000_000;

const MONEY = /harga|\brp\b|rupiah|nilai|saldo|bayar|nominal/i;
const HEAD: Record<keyof Columns, RegExp[]> = {
  date: [/tanggal|\btgl\b/i, /\bdate\b|waktu|\bhari\b/i],
  kind: [/jenis/i, /nama sampah|^sampah$|material/i, /barang|\bitem\b|produk/i, /kategori/i],
  weight: [/berat|bobot|timbang/i, /\bkg\b|kilogram|\bgram\b/i, /\bqty\b|kuantitas|volume|jumlah/i],
  // Kolom "No" tidak dipakai: nomor urutnya bisa berubah setiap kali berkas diunduh.
  ref: [/transaksi|\bnota\b|struk/i, /nasabah|anggota|member|rekening/i, /^(id|kode|nama)\b/i],
};
const find = (names: string[], key: keyof Columns, taken: number[]) => {
  for (const re of HEAD[key]) {
    const i = names.findIndex((n, j) => !taken.includes(j) && re.test(n) && !(key === "weight" && MONEY.test(n)));
    if (i >= 0) return i;
  }
  return -1;
};

/** Urutan penting: yang tidak dibeli di CycleSale dulu, lalu dari yang paling khas ke yang paling umum. */
const WORDS: [RegExp, MaterialCode | null][] = [
  [/kaca|beling|jelantah|minyak goreng|elektronik|e ?waste|\baki\b|organik|kompos|karet|\bban\b|kain|baju|sepatu|\bkayu\b|\bb3\b|residu|tetra/, null],
  [/kardus|karton|\bdus\b|dupl?[ei][xk]s?|kertas|koran|\bhvs\b|majalah|\bbuku\b|arsip/, "KARDUS"],
  [/kaleng|alum[iu]n|besi|logam|tembaga|kuningan|\bseng\b|baja|metal|\bpanci\b/, "LOGAM"],
  [/hdpe|(j[eiu]?|di)rig[ea]n|j[ei]rik[ea]n|\bember\b|keras|\btutup\b|botol (sabun|sh?ampo+|susu|oli)|\bbak\b/, "HDPE"],
  [/(\bpet\b|botol).*(warna|hijau|cokelat|coklat|soda|teh|mix|campur)/, "PET_WARNA"],
  [/\bpet\b|botol.*(bening|mineral|air|aqua|putih|bersih|plastik)|^botol$|bodong/, "PET_BENING"],
  [/plastik|kresek|sas?ch?et|gelas|multi ?layer|\bpp\b|\bldpe\b|\bpvc\b|styro|mika|kemasan|bungkus/, "PLASTIK_CAMPUR"],
];
export function guessMaterial(name: string): MaterialCode | null {
  const s = name.toLowerCase().replace(/[_/().-]+/g, " ");
  return WORDS.find(([re]) => re.test(s))?.[1] ?? null;
}

const isKind = (n: string) => Boolean(n) && n.length < 40 && !MONEY.test(n) && !/jumlah|total/i.test(n) && guessMaterial(n) !== null;

/** Tabel tanpa baris judul, misalnya yang hanya disalin isinya: kolomnya dikenali dari isinya. */
function guessByContent(rows: string[][]): Columns {
  const body = rows.filter((r) => r.some(Boolean)).slice(0, 60);
  const width = Math.max(0, ...body.map((r) => r.length));
  const pick = (ok: (c: string) => boolean, taken: number[]) => {
    const share = Array.from({ length: width }, (_, j) => (taken.includes(j) ? 0 : body.filter((r) => ok(r[j] ?? "")).length / body.length));
    const top = Math.max(0, ...share);
    return top >= 0.6 ? share.indexOf(top) : -1;
  };
  const date = pick((c) => /\D/.test(c) && parseDate(c) !== null, []);
  const kind = pick((c) => guessMaterial(c) !== null, [date]);
  const weight = pick((c) => (parseNumber(c, false) ?? 0) > 0, [date, kind]);
  return { date, kind, weight, ref: -1 };
}

/** Mencari baris judul di bagian atas tabel, lalu menebak arti tiap kolomnya. */
export function guessLayout(rows: string[][]): Layout {
  let best: Layout | null = null, top = 0;
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    // Baris yang isinya angka bukan judul.
    if (rows[i].filter((c) => /^[\d.,/:-]+$/.test(c)).length > 1) continue;
    const kind = find(rows[i], "kind", []);
    const wide = rows[i].flatMap((n, j) => (isKind(n) ? [j] : []));
    const isWide = kind < 0 && new Set(wide.map((j) => guessMaterial(rows[i][j]))).size >= 2;
    // Judul dua tingkat: "Tanggal" ada satu baris di atas nama jenisnya.
    const names = isWide ? Array.from({ length: Math.max(rows[i].length, rows[i - 1]?.length ?? 0) }, (_, j) => rows[i][j] || rows[i - 1]?.[j] || "") : [...rows[i]];
    const date = find(names, "date", [kind, ...(isWide ? wide : [])]);
    const weight = find(names, "weight", [date, kind]);
    const tall = [date, kind, weight].filter((x) => x >= 0).length;
    const score = isWide ? wide.length + (date >= 0 ? 2 : 0) : tall;
    if (score > top && (isWide || tall >= 2)) {
      top = score;
      const cols = isWide ? { date, kind: -1, weight: -1, ref: find(names, "ref", [date, ...wide]) } : { date, kind, weight, ref: find(names, "ref", [date, kind, weight]) };
      best = { head: i, names, cols, wide: isWide ? wide : [], grams: false };
    }
  }
  if (!best) best = { head: -1, names: Array.from({ length: Math.max(0, ...rows.slice(0, 60).map((r) => r.length)) }, () => ""), cols: guessByContent(rows), wide: [], grams: false };
  best.names = Array.from(best.names, (n, j) => n || `Kolom ${j + 1}`);
  return { ...best, grams: guessGrams(rows, best) };
}

const cellsOf = (rows: string[][], l: Layout) => rows.slice(l.head + 1).flatMap((r) => (l.wide.length ? l.wide : [l.cols.weight]).map((c) => r[c] ?? "").filter(Boolean));

export function guessGrams(rows: string[][], l: Layout): boolean {
  const name = l.wide.length ? l.names.join(" ") : (l.names[l.cols.weight] ?? "");
  if (/\bkg\b|kilo/i.test(name)) return false;
  if (/\bgram\b|\bgr\b|\(g\)/i.test(name)) return true;
  const v = cellsOf(rows, l).map((c) => parseNumber(c, false) ?? 0).filter((x) => x > 0).sort((a, b) => a - b);
  // Setoran harian jarang di atas 400 kg per baris; kalau separuhnya lebih dari itu, satuannya gram.
  return v.length > 3 && v[v.length >> 1] > 400;
}

const MONTH: Record<string, number> = { jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };
function iso(y: number, m: number, d: number): string | null {
  const year = y < 100 ? 2000 + y : y;
  const t = new Date(Date.UTC(year, m - 1, d));
  return t.getUTCFullYear() === year && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}
export function parseDate(raw: string, monthFirst = false): string | null {
  const s = raw.trim().toLowerCase();
  // Waktu dengan zona, misalnya dari unduhan aplikasi web, dibaca sebagai WIB.
  if (/^\d{4}-\d\d-\d\dt\d\d:\d\d.*(z|[+-]\d\d:?\d\d)$/.test(s)) { const t = Date.parse(raw); return Number.isNaN(t) ? null : new Date(t + 7 * 3_600_000).toISOString().slice(0, 10); }
  // Excel menyimpan tanggal sebagai jumlah hari sejak 30 Desember 1899.
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Math.floor(Number(s) - 25569) * 86_400_000).toISOString().slice(0, 10);
  let m = /^(20\d{2})(\d{2})(\d{2})$/.exec(s) ?? /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /(?:^|[\s,])(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(s);
  if (m) return monthFirst ? iso(+m[3], +m[1], +m[2]) : iso(+m[3], +m[2], +m[1]);
  m = /(\d{1,2})[\s-]+([a-z]{3})[a-z]*\.?[\s,-]+(\d{4}|\d{2})(?!\d)/.exec(s);
  if (m) return iso(+m[3], MONTH[m[2]] ?? 0, +m[1]);
  m = /([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  return m ? iso(+m[3], MONTH[m[1]] ?? 0, +m[2]) : null;
}
/** Bulan ditulis dulu (gaya Amerika) hanya bila tidak mungkin dibaca sebaliknya. */
export function isMonthFirst(values: string[]): boolean {
  const parts = values.map((v) => /^\s*(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(v)).filter(Boolean) as RegExpExecArray[];
  return parts.some((p) => +p[2] > 12) && !parts.some((p) => +p[1] > 12);
}

/** Koma dipakai sebagai desimal (gaya Indonesia) bila ada angka seperti 1,5 atau 1.250,5. */
export function usesComma(values: string[]): boolean {
  const clean = values.map((v) => v.replace(/[^\d.,]/g, ""));
  const dot = clean.some((s) => /^\d{1,3}(,\d{3})+\.\d+$/.test(s) || /^\d*\.(\d{1,2}|\d{4,})$/.test(s));
  return !dot && clean.some((s) => /,\d+$/.test(s));
}
export function parseNumber(raw: string, comma: boolean): number | null {
  const s = raw.replace(/kg|gram|gr|g$/gi, "").replace(/\s/g, "");
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  // Titik atau koma hanya dianggap pemisah ribuan bila diikuti tepat tiga angka.
  const thousands = comma ? /^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/ : /^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/;
  const n = Number((thousands.test(s) ? s.replace(comma ? /\./g : /,/g, "") : s).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Sidik 32 bit (FNV-1a). Tidak bisa dikembalikan menjadi nama. */
function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

const dayBefore = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const SUM_ROW = /^\s*(sub\s*-?\s*)?(total|jumlah|rekap)\b/i;

/** Mengubah tabel menjadi baris setoran, dan mencatat baris yang tidak bisa dipakai beserta alasannya. */
export function readRows(rows: string[][], l: Layout, today: string): { rows: RawRow[]; problems: Problem[] } {
  const out: RawRow[] = [];
  const bad = new Map<string, number[]>();
  const fail = (text: string, line: number) => { (bad.get(text) ?? bad.set(text, []).get(text)!).push(line); };
  const body = rows.slice(l.head + 1);
  const oldest = dayBefore(today, MAX_AGE_DAYS);
  const monthFirst = isMonthFirst(body.map((r) => r[l.cols.date] ?? ""));
  const comma = usesComma(cellsOf(rows, l));
  // Sel tanggal dan nama yang digabung di Excel hanya terisi di baris pertamanya.
  let lastDate = "", lastRef = "";
  body.forEach((r, i) => {
    const line = l.head + i + 2;
    if (r.some((c) => SUM_ROW.test(c))) return;
    const rawDate = r[l.cols.date] || lastDate;
    if (r[l.cols.date]) { lastDate = r[l.cols.date]; lastRef = ""; }
    const ref = r[l.cols.ref] || lastRef;
    lastRef = ref;
    const cells: [string, string][] = l.wide.length ? l.wide.map((c) => [l.names[c], r[c] ?? ""]) : [[r[l.cols.kind] ?? "", r[l.cols.weight] ?? ""]];
    if (cells.every(([k, w]) => !w && (l.wide.length || !k))) return;
    const d = parseDate(rawDate, monthFirst);
    if (!d) return fail(rawDate ? "tanggal tidak terbaca" : "tanpa tanggal", line);
    if (d > today) return fail("tanggalnya belum terjadi", line);
    if (d < oldest) return fail("lebih dari setahun lalu", line);
    for (const [kind, w] of cells) {
      if (l.wide.length && !w) continue;
      if (!kind) { fail("tanpa jenis", line); continue; }
      const n = parseNumber(w, comma);
      if (n === null || n < 0) { fail(w ? "berat tidak terbaca" : "berat kosong", line); continue; }
      const g = Math.round(l.grams ? n : n * 1000);
      if (!g) { if (!l.wide.length) fail("berat kosong", line); continue; }
      if (g > MAX_G) { fail("berat di atas 5 ton", line); continue; }
      out.push({ line, d, kind, g, r: fingerprint(`${kind.toLowerCase()}|${ref.toLowerCase()}`) });
    }
  });
  return { rows: out, problems: [...bad].map(([text, lines]) => ({ text, lines })) };
}

export type Kind = { name: string; n: number; g: number; guess: MaterialCode | null };
/** Nama jenis yang dipakai berkasnya, dari yang terberat. */
export function kindsOf(rows: RawRow[]): Kind[] {
  const by = new Map<string, Kind>();
  for (const r of rows) {
    const k = by.get(r.kind) ?? by.set(r.kind, { name: r.kind, n: 0, g: 0, guess: guessMaterial(r.kind) }).get(r.kind)!;
    k.n++;
    k.g += r.g;
  }
  return [...by.values()].sort((a, b) => b.g - a.g);
}

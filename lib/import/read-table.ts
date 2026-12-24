/**
 * Membaca CSV, Excel (.xlsx), tabel HTML, atau tempelan dari Excel menjadi tabel teks.
 * Berjalan di peramban, jadi berkas nasabah tidak perlu dikirim ke server.
 */
export type SheetTable = { name: string; rows: string[][] };
export class TableError extends Error {}

const MAX_BYTES = 8_000_000;
const MAX_INFLATED = 60_000_000;
const MAX_LINES = 20_000;
const TOO_BIG = "Berkasnya terlalu besar. Pisahkan per bulan, lalu coba lagi.";

/** Baris kosong dipertahankan supaya nomor barisnya sama dengan yang terlihat di Excel. */
function checked(rows: string[][]): string[][] {
  if (rows.length > MAX_LINES) throw new TableError(TOO_BIG);
  return rows;
}

/** Pemisah yang jumlahnya ajek di setiap baris. Koma desimal tidak ikut terhitung karena tidak ada di baris judul. */
function separator(text: string): string {
  const lines = text.split(/\r?\n/, 12).filter((l) => l.trim()).map((l) => l.replace(/"[^"]*"/g, ""));
  const score = (s: string) => {
    const n = lines.map((l) => l.split(s).length - 1);
    return [n.filter((x) => x > 0 && x === n[n.length - 1]).length, Math.max(...n)];
  };
  return ["\t", ";", ",", "|"].map((s) => ({ s, v: score(s) })).sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1])[0].s;
}

export function parseDelimited(raw: string): string[][] {
  let text = raw.replace(/^\uFEFF/, "");
  const hint = /^sep=(.)\r?\n/i.exec(text);
  if (hint) text = text.slice(hint[0].length);
  const sep = hint?.[1] ?? separator(text);
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (ch === sep) { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return checked(rows);
}

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const unescape = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (ENTITY[name.toLowerCase()] ?? all)));
const plain = (s: string) => unescape(s.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

/** Banyak aplikasi lama mengunduh "Excel" yang isinya tabel HTML. */
const htmlRows = (html: string) => checked([...html.matchAll(/<tr[\s>][\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[dh](?:\s[^>]*)?>([\s\S]*?)<\/t[dh]>/gi)].map((c) => plain(c[1]))));

async function inflate(data: Uint8Array, budget: { left: number }): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > budget.left) { await reader.cancel(); throw new TableError(TOO_BIG); }
    parts.push(value);
  }
  budget.left -= size;
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Membuka isi ZIP lewat daftar isinya di akhir berkas. Hanya entri yang diminta yang dibongkar. */
function openZip(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new TableError("Berkas Excel ini rusak atau belum selesai diunduh.");
  const entries = new Map<string, { method: number; size: number; at: number }>();
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; n--) {
    const nameLen = v.getUint16(p + 28, true);
    entries.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const budget = { left: MAX_INFLATED };
  return async (name: string): Promise<string | null> => {
    const e = entries.get(name);
    if (!e) return null;
    const from = e.at + 30 + v.getUint16(e.at + 26, true) + v.getUint16(e.at + 28, true);
    const data = b.subarray(from, from + e.size);
    return new TextDecoder().decode(e.method === 0 ? data : await inflate(data, budget)).replace(/<(\/?)x:/g, "<$1");
  };
}

const attr = (tag: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];
const column = (letters: string) => [...letters].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

function sheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const r of xml.matchAll(/<row((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const row: string[] = [];
    let next = 0;
    for (const c of (r[2] ?? "").matchAll(/<c((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\sr="([A-Z]+)/.exec(c[1])?.[1], type = /\st="(\w+)"/.exec(c[1])?.[1], body = c[2] ?? "";
      const at = ref ? column(ref) : next;
      if (at > 200) break;
      const value = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
      row[at] = type === "s" ? (shared[Number(value)] ?? "") : type === "inlineStr" ? plain(body) : type === "e" ? "" : unescape(value).trim();
      next = at + 1;
    }
    if (row.some(Boolean)) rows[Number(/\sr="(\d+)"/.exec(r[1])?.[1] ?? rows.length + 1) - 1] = Array.from(row, (x) => x ?? "");
  }
  return Array.from(checked(rows), (x) => x ?? []);
}

async function readXlsx(b: Uint8Array): Promise<SheetTable[]> {
  const file = openZip(b);
  const book = await file("xl/workbook.xml");
  if (!book) throw new TableError("Isinya bukan lembar Excel.");
  const links = new Map([...((await file("xl/_rels/workbook.xml.rels")) ?? "").matchAll(/<Relationship\s[^>]*>/g)].map((m) => [attr(m[0], "Id"), attr(m[0], "Target") ?? ""]));
  const shared = [...((await file("xl/sharedStrings.xml")) ?? "").matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map((m) => plain(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, "")));
  const out: SheetTable[] = [];
  for (const m of book.matchAll(/<sheet\s[^>]*>/g)) {
    if (attr(m[0], "state")?.toLowerCase().includes("hidden")) continue;
    const target = links.get(attr(m[0], "r:id")) ?? "";
    const xml = await file(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    const rows = xml ? sheetRows(xml, shared) : [];
    if (rows.length) out.push({ name: unescape(attr(m[0], "name") ?? "Lembar"), rows });
  }
  return out;
}

function decode(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}

export async function readTables(name: string, b: Uint8Array): Promise<SheetTable[]> {
  if (b.length > MAX_BYTES) throw new TableError(TOO_BIG);
  let out: SheetTable[];
  if (b[0] === 0x50 && b[1] === 0x4b) out = await readXlsx(b);
  else if (b[0] === 0xd0 && b[1] === 0xcf) throw new TableError("Format .xls lama belum bisa dibaca. Simpan ulang sebagai .xlsx, atau salin isinya lalu tempel di sini.");
  else if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44) throw new TableError("Ini berkas PDF. Unduh ulang dari aplikasimu sebagai Excel atau CSV.");
  else {
    const text = decode(b);
    out = [{ name, rows: /<table[\s>]/i.test(text) ? htmlRows(text) : parseDelimited(text) }];
  }
  if (!out.some((t) => t.rows.some((r) => r.some(Boolean)))) throw new TableError("Berkas ini kosong.");
  return out;
}

import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { guessLayout, guessMaterial, isMonthFirst, kindsOf, parseDate, parseNumber, readRows, usesComma } from "@/lib/import/match";
import { parseDelimited, readTables, TableError } from "@/lib/import/read-table";
import { sampleFile } from "@/lib/import/sample";

const TODAY = "2026-12-24";
const bytes = (s: string) => new TextEncoder().encode(s);
const read = (rows: string[][]) => { const l = guessLayout(rows); return { l, ...readRows(rows, l, TODAY) }; };

/** ZIP kecil: cukup untuk membuat berkas .xlsx tiruan di dalam tes. */
function zip(files: Record<string, string>): Uint8Array {
  const parts: Buffer[] = [], list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(text), data = deflateRawSync(raw);
    const head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(at, 42);
    parts.push(head, n, data);
    list.push(entry, n);
    at += head.length + n.length + data.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, dir, end]));
}
const book = (sheets: Record<string, string>, shared: string[] = []) => zip({
  "xl/workbook.xml": `<workbook><sheets>${Object.keys(sheets).map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": `<Relationships>${Object.keys(sheets).map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
  "xl/sharedStrings.xml": `<sst>${shared.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`,
  ...Object.fromEntries(Object.values(sheets).map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, `<worksheet><sheetData>${x}</sheetData></worksheet>`])),
});

describe("membaca berkas", () => {
  it("mengenali titik koma, koma, dan tab sebagai pemisah", () => {
    expect(parseDelimited("Tanggal;Jenis;Berat\n03/12/2026;PET;1,5")).toEqual([["Tanggal", "Jenis", "Berat"], ["03/12/2026", "PET", "1,5"]]);
    expect(parseDelimited('Tanggal,Jenis,Berat\n2026-12-03,"PET, bening",1.5')[1]).toEqual(["2026-12-03", "PET, bening", "1.5"]);
    expect(parseDelimited("Tanggal\tJenis\tBerat\r\n3 Des 2026\tKardus\t12\r\n")[1]).toEqual(["3 Des 2026", "Kardus", "12"]);
    expect(parseDelimited('sep=;\nA;B\n"x ""y"" z";2')[1]).toEqual(['x "y" z', "2"]);
  });

  it("membaca .xlsx: teks bersama, angka, tanggal, dan baris kosong", async () => {
    const row = (n: number, cells: string) => `<row r="${n}">${cells}</row>`;
    const s = (ref: string, i: number) => `<c r="${ref}" t="s"><v>${i}</v></c>`;
    const file = book({ Desember: `${row(1, s("A1", 0))}<row r="2"/>${row(3, s("A3", 1) + s("B3", 2) + s("D3", 3))}${row(4, `<c r="A4" s="3"><v>46359.4</v></c>${s("B4", 4)}<c r="D4"><v>1.25</v></c>`)}${row(6, `<c r="A6"><v>46360</v></c><c r="B6" t="inlineStr"><is><t>Kardus &amp; dus</t></is></c><c r="C6"/><c r="D6"><v>12</v></c>`)}`, Kosong: "" }, ["Laporan setoran", "Tanggal", "Jenis Sampah", "Berat (kg)", "Botol PET bening"]);
    const tables = await readTables("laporan.xlsx", file);
    expect(tables.map((t) => t.name)).toEqual(["Desember"]);
    const { l, rows, problems } = read(tables[0].rows);
    expect(l.head).toBe(2);
    expect(rows.map((r) => [r.line, r.d, r.kind, r.g])).toEqual([[4, "2026-12-03", "Botol PET bening", 1250], [6, "2026-12-04", "Kardus & dus", 12000]]);
    expect(problems).toEqual([]);
  });

  it("membaca tabel HTML yang diberi nama .xls", async () => {
    const [t] = await readTables("laporan.xls", bytes("<html><table border=1><tr><th>Tgl</th><th>Jenis</th><th>Berat</th></tr><tr><td>03-12-2026</td><td><b>Kaleng</b></td><td>2</td></tr></table></html>"));
    expect(read(t.rows).rows[0]).toMatchObject({ d: "2026-12-03", kind: "Kaleng", g: 2000 });
  });

  it("menolak dengan kalimat yang jelas", async () => {
    await expect(readTables("a.xls", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).rejects.toThrow(/\.xlsx/);
    await expect(readTables("a.pdf", bytes("%PDF-1.7"))).rejects.toThrow(/PDF/);
    await expect(readTables("a.csv", bytes("\n \n"))).rejects.toThrow(TableError);
    await expect(readTables("a.xlsx", bytes("PK\u0003\u0004potong"))).rejects.toThrow(/rusak/);
  });
});

describe("mengenali isi", () => {
  it.each([["03/12/2026", "2026-12-03"], ["3-12-26", "2026-12-03"], ["2026-12-03 10:22:01", "2026-12-03"], ["Kamis, 3 Desember 2026", "2026-12-03"], ["3-Des-26", "2026-12-03"], ["Dec 3, 2026", "2026-12-03"], ["46359", "2026-12-03"], ["20261203", "2026-12-03"], ["2026-12-02T20:00:00.000Z", "2026-12-03"]])("tanggal %s", (raw, want) => expect(parseDate(raw)).toBe(want));
  it.each(["31/02/2026", "kemarin", "", "12"])("bukan tanggal: %s", (raw) => expect(parseDate(raw)).toBeNull());
  it("bulan di depan hanya bila terpaksa", () => {
    expect(isMonthFirst(["12/25/2026", "12/03/2026"])).toBe(true);
    expect(isMonthFirst(["03/12/2026", "25/12/2026"])).toBe(false);
  });

  it("angka gaya Indonesia dan gaya internasional", () => {
    expect(usesComma(["1,5", "1.250"])).toBe(true);
    expect(usesComma(["1.5", "1,250"])).toBe(false);
    expect([parseNumber("1.250", true), parseNumber("1,5 kg", true), parseNumber("0.5", true)]).toEqual([1250, 1.5, 0.5]);
    expect([parseNumber("1,250.5", false), parseNumber("1.250", false), parseNumber("1,5", false)]).toEqual([1250.5, 1.25, 1.5]);
    expect(parseNumber("lima", true)).toBeNull();
  });

  it.each([["Botol PET bening", "PET_BENING"], ["Botol Aqua bersih", "PET_BENING"], ["PET warna (hijau)", "PET_WARNA"], ["Jerigen", "HDPE"], ["Botol sampo", "HDPE"], ["Plastik keras", "HDPE"], ["Duplex", "KARDUS"], ["Kertas HVS", "KARDUS"], ["Kaleng alumunium", "LOGAM"], ["Besi", "LOGAM"], ["Gelas plastik", "PLASTIK_CAMPUR"], ["Kresek", "PLASTIK_CAMPUR"], ["Botol kaca", null], ["Minyak jelantah", null], ["Desember", null]])("%s", (name, want) => expect(guessMaterial(name)).toBe(want));
});

describe("menyusun setoran", () => {
  it("melewati judul laporan, baris total, dan kolom harga", () => {
    const { l, rows, problems } = read([["Laporan Setoran Bank Sampah"], [], ["No", "Tanggal", "Nama Nasabah", "Jenis Sampah", "Harga/kg", "Berat (kg)", "Total (Rp)"], ["1", "03/12/2026", "Contoh A", "Botol PET", "5.200", "1,5", "7.800"], ["2", "04/12/2026", "Contoh B", "Kardus", "2.100", "10", "21.000"], ["", "", "", "TOTAL", "", "11,5", "28.800"]]);
    expect(l.cols).toEqual({ date: 1, kind: 3, weight: 5, ref: 2 });
    expect(rows.map((r) => r.g)).toEqual([1500, 10000]);
    expect(problems).toEqual([]);
  });

  it("menjelaskan baris yang tidak bisa dipakai", () => {
    const { rows, problems } = read([["Tanggal", "Jenis", "Berat"], ["03/12/2026", "PET", "abc"], ["25/12/2026", "PET", "1"], ["01/01/2020", "PET", "1"], ["32/12/2026", "PET", "1"], ["03/12/2026", "", "1"], ["03/12/2026", "PET", "2"]]);
    expect(rows).toHaveLength(1);
    expect(problems.map((p) => [p.text, p.lines])).toEqual([["berat tidak terbaca", [2]], ["tanggalnya belum terjadi", [3]], ["lebih dari setahun lalu", [4]], ["tanggal tidak terbaca", [5]], ["tanpa jenis", [6]]]);
  });

  it("tanggal yang digabung selnya diteruskan ke bawah", () => {
    const { rows } = read([["Tanggal", "Jenis", "Berat"], ["03/12/2026", "PET", "1"], ["", "Kardus", "2"], ["04/12/2026", "PET", "3"]]);
    expect(rows.map((r) => r.d)).toEqual(["2026-12-03", "2026-12-03", "2026-12-04"]);
  });

  it("tabel melebar: satu kolom per jenis, judul dua tingkat", () => {
    const { l, rows } = read([["Tanggal", "Nama", "Berat (kg)", "", "", ""], ["", "", "Botol PET", "Kardus", "Kaleng", "Jumlah"], ["03/12/2026", "Contoh A", "1,5", "", "0,2", "1,7"], ["", "Contoh B", "", "4", "", "4"]]);
    expect(l.wide).toEqual([2, 3, 4]);
    expect(rows.map((r) => [r.d, r.kind, r.g])).toEqual([["2026-12-03", "Botol PET", 1500], ["2026-12-03", "Kaleng", 200], ["2026-12-03", "Kardus", 4000]]);
  });

  it("tempelan tanpa judul dikenali dari isinya", () => {
    const { l, rows } = read([["03/12/2026", "Botol PET", "1,5"], ["03/12/2026", "Kardus", "12"], ["04/12/2026", "Kaleng", "0,4"]]);
    expect(l.head).toBe(-1);
    expect(rows.map((r) => [r.line, r.g])).toEqual([[1, 1500], [2, 12000], [3, 400]]);
  });

  it("berat dalam gram", () => {
    expect(read([["Tanggal", "Jenis", "Berat (gram)"], ["03/12/2026", "PET", "1500"]]).rows[0].g).toBe(1500);
    expect(read([["Tanggal", "Jenis", "Berat"], ...[850, 1200, 2300, 640].map((n) => ["03/12/2026", "PET", String(n)])]).l.grams).toBe(true);
  });

  it("nama nasabah tidak ikut dalam hasil", () => {
    const { rows } = read([["Tanggal", "Nasabah", "Jenis", "Berat"], ["03/12/2026", "Siti Contoh", "PET", "1"], ["03/12/2026", "Budi Contoh", "PET", "1"]]);
    expect(JSON.stringify(rows)).not.toMatch(/siti|budi/i);
    expect(rows[0].r).not.toBe(rows[1].r);
  });

  it("berkas contoh terbaca seluruhnya", async () => {
    const [t] = await readTables("contoh.csv", bytes(sampleFile(new Date("2026-12-24T03:00:00Z"))));
    const { rows, problems } = read(t.rows);
    expect(problems).toEqual([]);
    expect(rows.length).toBe(t.rows.filter((r) => r.some(Boolean)).length - 1);
    expect(kindsOf(rows).filter((k) => !k.guess).map((k) => k.name)).toEqual(["Botol kaca"]);
  });
});

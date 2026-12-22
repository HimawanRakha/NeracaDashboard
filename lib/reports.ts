import { prisma } from "./db";
import { balanceRows } from "./balance";
import { monthRange, recentMonths } from "./period";

/** Rekap per unit per periode — kolom mengikuti kamus kategori CycleSale dan padanan SIPSN. */
export async function unitPeriodExport(opts: { from?: string; to?: string; includeTest?: boolean; unitId?: string | null }) {
  const months = recentMonths(12);
  const from = monthRange(opts.from ?? months[0]).start;
  const to = monthRange(opts.to ?? months[months.length - 1]).end;
  const [rows, units, cats] = await Promise.all([
    balanceRows({ unitId: opts.unitId ?? null, from, to, includeTest: opts.includeTest }),
    prisma.unit.findMany(),
    prisma.materialCategory.findMany(),
  ]);
  const unitBy = new Map(units.map((u) => [u.id, u]));
  const catBy = new Map(cats.map((c) => [c.code, c]));
  return rows.map((r) => {
    const u = unitBy.get(r.unitId);
    const c = catBy.get(r.categoryCode);
    return {
      periode: r.month,
      kode_unit: u?.code ?? r.unitId,
      nama_unit: u?.name ?? "",
      jenis_unit: u?.type ?? "",
      wilayah: u?.region ?? "",
      kode_kategori: r.categoryCode,
      nama_kategori: c?.name ?? "",
      kode_sipsn: c?.sipsnCode ?? "",
      masuk_kg: r.inG / 1000,
      keluar_kg: r.outG / 1000,
      selisih_kg: (r.inG - r.outG) / 1000,
    };
  });
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "\uFEFF";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\r\n") + "\r\n";
}

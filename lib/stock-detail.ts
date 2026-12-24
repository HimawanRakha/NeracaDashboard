import type { StockMove } from "@prisma/client";
import { prisma } from "./db";
import { priceRanges } from "./market";
import { stockBoard, type Share } from "./opname";
import type { MaterialCode } from "./materials";
import { dayKey } from "./period";

/** Isi halaman satu jenis stok: angka, profil mutu, pergerakan, dan riwayat sampel. */
export async function stockDetail(unitId: string, code: MaterialCode) {
  const [board, moves, checks, ranges] = await Promise.all([
    stockBoard(unitId),
    prisma.stockMove.findMany({ where: { unitId, materialCode: code }, orderBy: { id: "desc" }, take: 160 }),
    prisma.qualityCheck.findMany({ where: { unitId, materialCode: code, status: "SELESAI" }, orderBy: { finishedAt: "desc" }, take: 8, select: { id: true, tier: true, cleanPct: true, moisturePct: true, engine: true, corrected: true, itemCount: true, finishedAt: true, colors: true, brands: true, photos: { select: { id: true }, orderBy: { at: "asc" } } } }),
    priceRanges(),
  ]);
  return {
    item: board.items.find((i) => i.code === code)!,
    range: ranges.find((r) => r.code === code)!,
    moves: groupMoves(moves).slice(0, 14),
    checks: checks.map((c) => ({ ...c, photos: c.photos.map((p) => p.id), colors: (c.colors as Share[] | null) ?? [], brands: (c.brands as Share[] | null) ?? [] })),
  };
}
/** Setoran pada hari yang sama digabung jadi satu baris; kejadian lain ditulis satu per satu. */
function groupMoves(rows: StockMove[]) {
  type Row = { id: string; kind: string; deltaG: number; balanceG: number; weightSource: string; refType: string; refCode: string | null; note: string | null; at: Date; count: number };
  const out: Row[] = [];
  for (const m of rows) {
    const last = out[out.length - 1];
    if (last && m.kind === "SETORAN" && last.kind === "SETORAN" && dayKey(last.at) === dayKey(m.at)) {
      last.deltaG += m.deltaG;
      last.count++;
      last.refCode = null;
      if (m.weightSource !== "TIMBANGAN") last.weightSource = m.weightSource;
    } else out.push({ id: m.id.toString(), kind: m.kind, deltaG: m.deltaG, balanceG: m.balanceG, weightSource: m.weightSource, refType: m.refType, refCode: m.refCode, note: m.note, at: m.at, count: 1 });
  }
  return out;
}
export type StockDetail = Awaited<ReturnType<typeof stockDetail>>;

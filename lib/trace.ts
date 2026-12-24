import { prisma } from "./db";
import { material } from "./materials";

/**
 * Pelacakan resi publik. Tidak pernah memuat nama, nomor, atau jumlah setoran per nasabah:
 * asal barang hanya disebut sampai lembaga yang mencatat setorannya.
 */
export type Party = { code: string; name: string; type: string; district: string; lat: number; lng: number };
export type Origin = { unit: Party; source: string; sourceLabel: string | null; /** Kosong selama barang di jalan. */ grams: number | null; share: number; deposits: number; from: string; to: string };
export type TraceItem = { materialCode: string; name: string; orderedG: number; sentG: number | null; sentSource: string | null; receivedG: number | null; receivedSource: string | null; gapBp: number | null; toleranceBp: number; flagged: boolean };
export type TraceHop = { code: string; status: string; depth: number; from: Party; to: Party; createdAt: string; sentAt: string | null; receivedAt: string | null; items: TraceItem[]; /** Resi yang memakai barang dari resi ini. */ childCode: string | null; grams: number | null };
export type Trace = TraceHop & { orderStatus: string; /** Barang di jalan: berat kirim belum dibuka supaya penerima menimbang tanpa menyalin. */ blind: boolean; parents: TraceHop[]; children: { code: string; to: Party; sentAt: string | null; grams: number }[]; origins: Origin[]; totalG: number | null; scaleShare: number };

const party = (u: Party): Party => ({ code: u.code, name: u.name, type: u.type, district: u.district, lat: u.lat, lng: u.lng });
const UNIT = { select: { code: true, name: true, type: true, district: true, lat: true, lng: true } } as const;
const INCLUDE = { order: { include: { buyer: UNIT, seller: UNIT } }, items: { orderBy: { materialCode: "asc" as const }, include: { material: true } } };

async function loadHop(ids: { id: string } | { code: string }) {
  return prisma.shipment.findUnique({ where: ids, include: INCLUDE });
}
type Row = NonNullable<Awaited<ReturnType<typeof loadHop>>>;

const hop = (s: Row, depth: number, childCode: string | null, grams: number | null): TraceHop => ({
  code: s.code, status: s.status, depth, from: party(s.order.seller), to: party(s.order.buyer), createdAt: s.createdAt.toISOString(), sentAt: s.sentAt?.toISOString() ?? null, receivedAt: s.receivedAt?.toISOString() ?? null, childCode, grams,
  items: s.items.map((i) => ({ materialCode: i.materialCode, name: material(i.materialCode).name, orderedG: i.orderedG, sentG: s.status === "DIKIRIM" ? null : i.sentG, sentSource: i.sentSource, receivedG: i.receivedG, receivedSource: i.receivedSource, gapBp: i.gapBp, toleranceBp: i.material.toleranceBp, flagged: i.flagged })),
});

export async function traceShipment(code: string): Promise<Trace | null> {
  const root = await loadHop({ code });
  if (!root) return null;
  const blind = root.status === "DIKIRIM";
  const parents = new Map<string, TraceHop & { grams: number }>();
  const origins = new Map<string, Omit<Origin, "share"> & { grams: number; scaleG: number; seen: Set<string> }>();
  // Setiap langkah: bagian barang (gram) yang berasal dari satu baris resi. Naik sampai ke setoran pertama.
  let level = root.items.map((i) => ({ itemId: i.id, factor: 1, child: root.code }));
  for (let depth = 1; depth <= 8 && level.length; depth++) {
    const uses = await prisma.lotUse.findMany({
      where: { shipmentItemId: { in: level.map((l) => l.itemId) } },
      include: { lot: { include: { unit: UNIT, depositLine: { select: { deposit: { select: { id: true, source: true, sourceLabel: true, at: true } } } }, parentItem: { select: { id: true, shipmentId: true } } } } },
    });
    const next = new Map<string, { itemId: string; factor: number; child: string }>();
    for (const u of uses) {
      const l = level.find((x) => x.itemId === u.shipmentItemId)!;
      const grams = u.grams * l.factor;
      const lot = u.lot;
      if (lot.parentItem) {
        let p = parents.get(lot.parentItem.shipmentId);
        if (!p) {
          const s = await loadHop({ id: lot.parentItem.shipmentId });
          if (!s) continue;
          p = { ...hop(s, depth, l.child, 0), grams: 0 };
          parents.set(lot.parentItem.shipmentId, p);
        }
        p.grams += grams;
        // Satu baris resi hulu bisa dipakai beberapa kali; bagiannya dijumlahkan.
        const f = grams / lot.initialG;
        const old = next.get(lot.parentItem.id);
        if (old) old.factor += f;
        else next.set(lot.parentItem.id, { itemId: lot.parentItem.id, factor: f, child: p.code });
        continue;
      }
      const dep = lot.depositLine?.deposit;
      const source = dep?.source ?? "OPNAME";
      const key = `${lot.unit.code}|${source}|${dep?.sourceLabel ?? ""}`;
      const at = (dep?.at ?? lot.at).toISOString();
      const o = origins.get(key) ?? { unit: party(lot.unit), source, sourceLabel: dep?.sourceLabel ?? null, grams: 0, scaleG: 0, deposits: 0, from: at, to: at, seen: new Set<string>() };
      o.grams += grams;
      if (lot.weightSource === "TIMBANGAN") o.scaleG += grams;
      if (dep) o.seen.add(dep.id);
      if (at < o.from) o.from = at;
      if (at > o.to) o.to = at;
      origins.set(key, o);
    }
    level = [...next.values()];
  }
  const down = await prisma.lotUse.findMany({
    where: { lot: { parentItemId: { in: root.items.map((i) => i.id) } }, shipmentItemId: { not: null } },
    include: { shipmentItem: { include: { shipment: { include: { order: { include: { buyer: UNIT } } } } } } },
  });
  const children = new Map<string, Trace["children"][number]>();
  for (const u of down) {
    const s = u.shipmentItem!.shipment;
    const c = children.get(s.code) ?? { code: s.code, to: party(s.order.buyer), sentAt: s.sentAt?.toISOString() ?? null, grams: 0 };
    c.grams += u.grams;
    children.set(s.code, c);
  }
  const raw = [...origins.values()].sort((a, b) => b.grams - a.grams);
  const totalG = raw.reduce((a, o) => a + o.grams, 0);
  const scaleG = raw.reduce((a, o) => a + o.scaleG, 0);
  const list: Origin[] = raw.map((o) => ({ unit: o.unit, source: o.source, sourceLabel: o.sourceLabel, grams: blind ? null : Math.round(o.grams), share: totalG ? o.grams / totalG : 0, deposits: o.seen.size, from: o.from, to: o.to }));
  return {
    ...hop(root, 0, null, blind ? null : root.items.reduce((a, i) => a + (i.sentG ?? i.orderedG), 0)), orderStatus: root.order.status, blind,
    parents: [...parents.values()].sort((a, b) => a.depth - b.depth || b.grams - a.grams).map((p) => ({ ...p, grams: blind ? null : Math.round(p.grams) })),
    children: [...children.values()], origins: list, totalG: blind ? null : Math.round(totalG), scaleShare: totalG ? scaleG / totalG : 0,
  };
}

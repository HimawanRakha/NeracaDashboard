import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { normalizeQr } from "@/lib/qr";
import { qrSvg } from "@/lib/qr";
import { Terrazzo } from "@/components/brand/terrazzo";
import { kg, dateOnly } from "@/lib/format";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Cetak label" };

/**
 * Label QR dicetak dari peramban ke kertas stiker A4 (3 × 8 = 24 label, 70 × 37 mm).
 * Isi QR hanya kode NRC agar tetap dapat dipindai tanpa jaringan.
 */
export default async function LabelPage({ searchParams }: { searchParams: Promise<{ codes?: string; copies?: string }> }) {
  const sp = await searchParams;
  const codes = (sp.codes ?? "").split(",").map((c) => normalizeQr(c)).filter(Boolean).slice(0, 24);
  const copies = Math.min(24, Math.max(1, Number(sp.copies ?? 1)));
  const [batches, lots] = await Promise.all([
    prisma.batch.findMany({ where: { qrCode: { in: codes } }, include: { category: true, originUnit: true } }),
    prisma.lot.findMany({ where: { qrCode: { in: codes } }, include: { category: true, unit: true } }),
  ]);
  const items = [
    ...batches.map((b) => ({ code: b.qrCode, cat: b.categoryCode, title: b.category.localTerm ?? b.category.name, sub: `Grade ${b.grade}, ${kg(b.initialWeightG)} kg`, unit: b.originUnit.name, date: b.createdAt })),
    ...lots.map((l) => ({ code: l.qrCode, cat: l.categoryCode, title: `Lot ${l.category.localTerm ?? l.category.name}`, sub: `${kg(l.weightG)} kg`, unit: l.unit.name, date: l.createdAt })),
  ];
  const svgs = new Map(await Promise.all(items.map(async (i) => [i.code, await qrSvg(i.code)] as const)));
  const sheet = items.flatMap((i) => Array.from({ length: copies }, () => i)).slice(0, 24);

  return (
    <div className="flex flex-col gap-6 pt-6">
      <div className="flex flex-col gap-3 no-print">
        <h1 className="text-[26px] font-semibold uppercase">Cetak label</h1>
        <p className="text-graphite">Kertas stiker A4 isi 24 (70 × 37 mm). Pada dialog cetak pilih ukuran A4, skala 100%, tanpa margin tambahan.</p>
        <form className="flex items-end gap-3">
          <input type="hidden" name="codes" value={codes.join(",")} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Salinan per kode
            <input name="copies" type="number" min={1} max={24} defaultValue={copies} className="h-12 w-28 rounded-xl border border-line px-4" />
          </label>
          <button type="submit" className="h-12 cursor-pointer rounded-pill px-5 ring-1 ring-ink">
            Perbarui
          </button>
          <PrintButton />
        </form>
      </div>
      <style>{`@page { size: A4; margin: 10mm 0 0 0; } @media print { main { padding: 0 !important; max-width: none !important; } main > div { padding-top: 0 !important; gap: 0 !important; } }`}</style>
      {/* Lembar A4 lebih lebar dari kolom aplikasi operator: di ponsel digulir mendatar, di layar lebar keluar dari kolom dan dipusatkan. */}
      <div className="-mx-4 overflow-x-auto px-4 md:relative md:left-1/2 md:mx-0 md:w-[210mm] md:-translate-x-1/2 md:overflow-visible md:px-0 print:static print:mx-0 print:w-[210mm] print:translate-x-0 print:overflow-visible print:px-0">
      <div className="label-sheet grid w-[210mm] min-w-[210mm] grid-cols-3 bg-paper">
        {sheet.map((i, idx) => (
          <div key={`${i.code}-${idx}`} className="flex h-[37mm] w-[70mm] items-center gap-[2mm] overflow-hidden border border-dashed border-line p-[2.5mm] print:border-transparent">
            <div className="h-[30mm] w-[30mm] shrink-0 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svgs.get(i.code) ?? "" }} />
            <div className="flex min-w-0 flex-1 flex-col gap-[0.6mm] leading-tight">
              <Terrazzo seed={i.code} category={i.cat} width={100} height={22} className="h-[4mm] w-full" />
              <span className="text-[10.5pt] font-semibold">{i.code}</span>
              <span className="truncate text-[8pt]">{i.title}</span>
              <span className="text-[8pt]">{i.sub}</span>
              <span className="truncate text-[7pt] text-graphite">{i.unit}</span>
              <span className="text-[7pt] text-graphite">{dateOnly(i.date)}</span>
            </div>
          </div>
        ))}
      </div>
      </div>
      {items.length === 0 ? <p className="text-graphite">Tidak ada kode yang dikenali untuk dicetak.</p> : null}
    </div>
  );
}

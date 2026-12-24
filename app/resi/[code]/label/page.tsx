import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { PrintButton } from "@/components/ui/print-button";
import { baseUrl } from "@/lib/base-url";
import { normalizeResi, qrSvg } from "@/lib/codes";
import { dateOnly, kg } from "@/lib/format";
import { traceShipment } from "@/lib/trace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Label resi", robots: { index: false } };

/** Label kiriman ukuran A6 (105 × 148 mm). Ditempel di bal, karung, atau pintu truk. */
export default async function LabelResi({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeResi((await params).code);
  const t = code ? await traceShipment(code) : null;
  if (!t || !code) notFound();
  const qr = await qrSvg(`${await baseUrl()}/lacak/${code}`);
  return (
    <main className="flex min-h-dvh flex-col items-center gap-6 bg-mist px-4 py-8 print:block print:bg-white print:p-0">
      <style>{"@page { size: 105mm 148mm; margin: 0; }"}</style>
      <div className="tanpa-cetak flex w-full max-w-[105mm] items-center justify-between"><Link href={`/lacak/${code}`} className="flex min-h-11 items-center font-semibold">Kembali ke resi</Link><PrintButton label="Cetak" /></div>
      <article className="flex h-[148mm] w-[105mm] max-w-full flex-col bg-white p-[8mm] shadow-lift print:shadow-none">
        <div className="flex items-center justify-between"><Logo className="text-[16pt]" /><span className="text-[9pt]">{dateOnly(t.createdAt)}</span></div>
        <div className="mx-auto mt-[6mm] size-[52mm] [&_svg]:h-full [&_svg]:w-full" role="img" aria-label={`QR ${code}`} dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="num pt-[3mm] text-center text-[20pt] leading-none font-extrabold">{code}</p>
        <div className="mt-[5mm] flex flex-1 flex-col justify-between border-t-2 border-ink pt-[4mm]">
          <div className="text-[10pt] leading-tight"><p className="text-[8pt] text-slate">Dari</p><p className="font-bold">{t.from.name}, {t.from.district}</p><ArrowDown className="my-[1mm] size-[4mm]" aria-hidden /><p className="text-[8pt] text-slate">Ke</p><p className="font-bold">{t.to.name}, {t.to.district}</p></div>
          <ul className="num border-t border-line-strong pt-[2.5mm] text-[10.5pt]">{t.items.map((i) => <li key={i.materialCode} className="flex justify-between"><span>{i.name}</span><b>{kg(i.sentG ?? i.orderedG, 1)} kg</b></li>)}</ul>
        </div>
      </article>
    </main>
  );
}

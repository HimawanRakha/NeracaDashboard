import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Receipt } from "@/components/seller/receipt";
import { VoidDeposit } from "@/components/seller/void-deposit";
import { PrintButton } from "@/components/ui/print-button";
import { depositView } from "@/lib/deposits";
import { pageUnit } from "@/lib/page-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Struk", robots: { index: false } };

/** Struk 80 mm untuk printer kasir. Hanya bisa dibuka lembaga yang mencatatnya. */
export default async function Struk({ params }: { params: Promise<{ kode: string }> }) {
  const { unit } = await pageUnit("PEMASOK", "PENGEPUL");
  const d = await depositView((await params).kode, unit.id).catch(() => null);
  if (!d) notFound();
  const back = unit.type === "PENGEPUL" ? "/beli/jual-lagi/catat" : "/kelola/setoran";
  const canVoid = !d.voidedAt && !d.importCode && Date.now() - d.at.getTime() < 7 * 86_400_000;
  return (
    <main className="flex min-h-dvh flex-col items-center gap-5 bg-mist px-4 py-8 print:block print:min-h-0 print:bg-white print:p-0">
      <style>{"@page { size: 80mm auto; margin: 4mm; }"}</style>
      <div className="tanpa-cetak flex w-full max-w-[360px] items-center justify-between"><Link href={back} className="-ml-2 flex min-h-11 items-center gap-1 pr-3 font-semibold"><ChevronLeft className="size-5" aria-hidden />Kembali</Link><PrintButton label="Cetak" /></div>
      <h1 className="sr-only">Struk {d.code}</h1>
      <Receipt d={d} className="w-full max-w-[360px] rounded-[24px] bg-white p-6 shadow-lift print:max-w-none print:rounded-none print:p-0 print:shadow-none" />
      {canVoid ? <VoidDeposit id={d.id} purchase={d.source === "BELI_LUAR"} /> : null}
    </main>
  );
}

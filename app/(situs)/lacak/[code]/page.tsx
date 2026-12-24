import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import { PrintButton } from "@/components/ui/print-button";
import { TraceBox } from "@/components/site/trace-box";
import { TraceView } from "@/components/site/trace-view";
import { Empty } from "@/components/ui/bits";
import { normalizeResi, qrSvg } from "@/lib/codes";
import { baseUrl } from "@/lib/base-url";
import { traceShipment } from "@/lib/trace";

type P = { params: Promise<{ code: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: `Resi ${decodeURIComponent((await params).code).toUpperCase()}`, robots: { index: false } }; }

export default async function ResiPage({ params }: P) {
  const code = normalizeResi((await params).code);
  const t = code ? await traceShipment(code) : null;
  if (!t || !code) {
    return <div className="wadah flex flex-col items-center gap-8 pt-14"><Empty as="h1" icon={SearchX} title="Resi tidak ditemukan" className="w-full max-w-[640px]">Periksa lagi kodenya. Huruf O dan I tidak pernah dipakai di resi CycleSale.</Empty><TraceBox /></div>;
  }
  const qr = await qrSvg(`${await baseUrl()}/lacak/${code}`);
  return (
    <div className="wadah pt-8 sm:pt-12">
      <div className="flex flex-wrap items-center justify-between gap-6 pb-12">
        <div>
          <p className="text-[17px] text-slate">Resi kiriman</p>
          <h1 className="num judul-1 text-pine">{t.code}</h1>
        </div>
        <div className="flex items-center gap-4"><PrintButton href={`/resi/${code}/label`} /><div className="size-24 rounded-[20px] bg-white p-2.5 shadow-soft ring-1 ring-line [&_svg]:h-full [&_svg]:w-full" role="img" aria-label={`QR resi ${code}`} dangerouslySetInnerHTML={{ __html: qr }} /></div>
      </div>
      <TraceView t={t} />
    </div>
  );
}

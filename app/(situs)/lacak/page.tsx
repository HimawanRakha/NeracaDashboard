import type { Metadata } from "next";
import { PageHead } from "@/components/site/heads";
import { ScanToTrace } from "@/components/scan/scan-to-trace";
import { TraceBox } from "@/components/site/trace-box";
import { TraceJourney } from "@/components/site/trace-journey";
import { sampleTrace } from "@/lib/showcase";

export const metadata: Metadata = { title: "Lacak resi", description: "Periksa asal, berat, dan perjalanan satu kiriman lewat kode resi. Tanpa akun." };

export default async function LacakPage() {
  const trace = await sampleTrace();
  return (
    <>
      <PageHead title="Lacak resi">Pindai QR di kiriman, atau ketik kodenya.</PageHead>
      <div className="wadah flex flex-col items-center gap-8">
        <TraceBox example={trace?.code} />
        <ScanToTrace />
      </div>
      {trace ? <section className="wadah pt-20"><h2 className="judul-3 pb-5">Contoh perjalanan</h2><div className="rounded-[36px] bg-mist p-3 sm:p-6"><TraceJourney trace={trace} /></div></section> : null}
    </>
  );
}

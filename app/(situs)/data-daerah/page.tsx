import type { Metadata } from "next";
import { Download } from "lucide-react";
import { DistrictBubbles } from "@/components/charts/district-bubbles";
import { PriceTrend } from "@/components/charts/price-trend";
import { StackedMonths } from "@/components/charts/stacked-months";
import { ClosingCta } from "@/components/site/heads";
import { SampleBadge } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { CountUp, Reveal } from "@/components/ui/reveal";
import { monthName } from "@/lib/format";
import { hasSampleData } from "@/lib/live";
import { publicRegion } from "@/lib/showcase";

export const metadata: Metadata = { title: "Data daerah", description: "Aliran sampah terpilah di Surabaya per bulan, per jenis, dan per kecamatan. Bisa diunduh." };

const ton = (g: number) => (g >= 1e6 ? { value: g / 1e6, digits: 1, suffix: " ton" } : { value: g / 1000, digits: 0, suffix: " kg" });

export default async function DataDaerah() {
  const [{ months, sum }, sample] = await Promise.all([publicRegion(), hasSampleData()]);
  const span = `${monthName(months[0])} sampai ${monthName(months[months.length - 1])}`;
  return (
    <>
      <div className="wadah flex animate-naik flex-wrap items-end justify-between gap-6 pt-10 pb-12 sm:pt-16">
        <div className="flex flex-col gap-3"><h1 className="judul-1 text-pine">Data daerah</h1><p className="flex flex-wrap items-center gap-3 text-[17px] text-slate">Kota Surabaya, {span}{sample ? <SampleBadge /> : null}</p></div>
        <ButtonLink href="/api/v1/data-terbuka" variant="gelap" icon={Download} download>Unduh CSV</ButtonLink>
      </div>

      <section aria-label="Angka utama" className="wadah">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-9 border-y border-line py-9 lg:grid-cols-4">
          {[["Dicatat dari setoran", sum.totalG], ["Terjual ke pembeli", sum.soldG], ["Sampai di pabrik daur ulang", sum.factoryG]].map(([label, g]) => <div key={label as string} className="flex flex-col-reverse justify-end"><dt className="text-[15px] text-slate">{label}</dt><dd className="text-[clamp(1.8rem,3.4vw,2.9rem)] leading-tight font-bold tracking-[-0.05em]"><CountUp {...ton(g as number)} /></dd></div>)}
          <div className="flex flex-col-reverse justify-end"><dt className="text-[15px] text-slate">Ditimbang alat terhubung</dt><dd className="text-[clamp(1.8rem,3.4vw,2.9rem)] leading-tight font-bold tracking-[-0.05em]"><CountUp value={Math.round(sum.scaleShare * 100)} suffix="%" /></dd></div>
        </dl>
      </section>

      <section className="wadah pt-20"><Reveal><h2 className="judul-2 pb-8">Setoran per bulan</h2><StackedMonths rows={sum.byMonth} months={months} /></Reveal></section>
      <section className="wadah pt-24"><Reveal><h2 className="judul-2 pb-6">Setoran per kecamatan</h2><DistrictBubbles rows={sum.districts} /></Reveal></section>

      <section className="wadah pt-24">
        <h2 className="judul-2 pb-6">Harga rata-rata per kilogram</h2>
        <PriceTrend months={months} demand={sum.demand} />
        <p className="max-w-[78ch] pt-6 text-[15px] text-slate">Dihitung dari setoran, pesanan, dan resi yang tercatat di CycleSale. Berkas unduhan berisi jumlah per bulan, kecamatan, dan jenis, tanpa data nasabah. Kelompok dengan kurang dari 3 setoran tidak ditampilkan di berkas.</p>
      </section>
      <ClosingCta image="kota" title="Butuh rinciannya untuk laporan dinas?" action={<ButtonLink href="/daftar/pemerintah" size="l" arrow>Minta akses dasbor</ButtonLink>} />
    </>
  );
}

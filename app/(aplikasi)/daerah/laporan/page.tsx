import type { Metadata } from "next";
import { Banknote, Boxes, Building2, Download, FileSpreadsheet, FlaskConical, Printer, ScanLine, Scale, type LucideIcon } from "lucide-react";
import { AppHead, Section } from "@/components/app/app-head";
import { FilterBar } from "@/components/region/filter-bar";
import { ButtonLink } from "@/components/ui/button";
import { monthName } from "@/lib/format";
import { regionPage } from "@/lib/region-access";
import { regionSearch } from "@/lib/region-query";

export const metadata: Metadata = { title: "Laporan dan ekspor" };

const FILES: { kind: string; icon: LucideIcon; name: string; sub: string }[] = [
  { kind: "setoran", icon: Scale, name: "Setoran per pemasok", sub: "Berat per bulan dan jenis, beserta porsi dari timbangan" },
  { kind: "resi", icon: ScanLine, name: "Resi dan selisih berat", sub: "Setiap kiriman, berat kirim, berat terima, dan tandanya" },
  { kind: "permintaan", icon: Banknote, name: "Permintaan dan harga", sub: "Berat dipesan dan harga rata-rata per bulan" },
  { kind: "stok", icon: Boxes, name: "Stok dan kualitas", sub: "Keadaan saat ini di setiap pemasok" },
  { kind: "pemasok", icon: Building2, name: "Daftar pemasok", sub: "Keandalan, setoran 30 hari, dan porsi timbangan" },
  { kind: "uji", icon: FlaskConical, name: "Hasil uji sistem", sub: "Semua kasus uji dan hasilnya" },
];

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { q, filter, options } = await regionPage(searchParams);
  const s = regionSearch(q);
  const span = filter.months.length > 1 ? `${monthName(filter.months[0])} sampai ${monthName(filter.months[filter.months.length - 1])}` : monthName(filter.months[0]);
  return (
    <>
      <AppHead title="Laporan dan ekspor">{span}{q.kecamatan ? `, ${q.kecamatan}` : ""}. Tanpa data nasabah.</AppHead>
      <FilterBar q={q} options={options} />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-8 rounded-[32px] rounded-tr-[96px] bg-lime-soft p-6 sm:p-8">
          <div><span className="grid size-13 place-items-center rounded-full bg-white shadow-soft"><FileSpreadsheet className="size-6 text-leaf" aria-hidden /></span><h2 className="judul-3 pt-5">Bahan isian SIPSN</h2><p className="max-w-[38ch] pt-1.5 text-slate">Sampah masuk, terkelola, dan komposisinya per fasilitas. Cocokkan dulu dengan formulir SIPSN yang dipakai dinas.</p></div>
          <ButtonLink href={`/api/v1/ekspor/sipsn?${s}`} size="l" icon={Download} download className="self-start">Unduh CSV</ButtonLink>
        </div>
        <div className="flex flex-col justify-between gap-8 rounded-[32px] bg-mist p-6 sm:p-8">
          <div><span className="grid size-13 place-items-center rounded-full bg-white shadow-soft"><Printer className="size-6 text-leaf" aria-hidden /></span><h2 className="judul-3 pt-5">Laporan siap cetak</h2><p className="max-w-[38ch] pt-1.5 text-slate">Ringkasan ukuran A4 untuk lampiran surat atau bahan rapat.</p></div>
          <ButtonLink href={`/cetak/daerah?${s}`} size="l" variant="gelap" icon={Printer} className="self-start">Buka dan cetak</ButtonLink>
        </div>
      </div>
      <Section title="Data rinci" className="pt-14">
        <ul className="border-t border-line">
          {FILES.map((f) => (
            <li key={f.kind} className="border-b border-line">
              <a href={`/api/v1/ekspor/${f.kind}?${s}`} download className="group -mx-3 flex items-center gap-4 rounded-[24px] px-3 py-3.5 transition-colors hover:bg-mist">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mint text-leaf"><f.icon className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">{f.name}</span><span className="block text-[14.5px] text-slate">{f.sub}</span></span>
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mist transition-colors group-hover:bg-leaf group-hover:text-white"><Download className="size-5" aria-hidden /></span>
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

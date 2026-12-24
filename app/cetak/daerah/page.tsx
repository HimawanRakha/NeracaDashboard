import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { SampleBadge } from "@/components/ui/bits";
import { PrintButton } from "@/components/ui/print-button";
import { dateOnly, gapText, kg, monthName, rupiah, share } from "@/lib/format";
import { UNIT_TYPE_LABEL } from "@/lib/labels";
import { hasSampleData } from "@/lib/live";
import { MATERIALS, material } from "@/lib/materials";
import { gapReport, regionSummary, suppliersNow } from "@/lib/region";
import { regionPage } from "@/lib/region-access";
import { regionSearch } from "@/lib/region-query";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Laporan aliran sampah terpilah", robots: { index: false } };

const ton = (g: number) => (g / 1e6).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TH = "border-b border-ink/60 py-1.5 pr-3 text-left font-semibold";
const TD = "border-b border-line py-1.5 pr-3";

/** Laporan A4 untuk dinas. Semua angkanya dihitung ulang dari catatan setiap kali dibuka. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { q, filter, region } = await regionPage(searchParams);
  const [sum, gaps, suppliers, sample] = await Promise.all([regionSummary(filter), gapReport(filter), suppliersNow(filter), hasSampleData()]);
  const span = filter.months.length > 1 ? `${monthName(filter.months[0])} sampai ${monthName(filter.months[filter.months.length - 1])}` : monthName(filter.months[0]);
  const mats = MATERIALS.filter((m) => !filter.materialCode || m.code === filter.materialCode).map((m) => {
    const dep = sum.byMonth.filter((d) => d.code === m.code), dem = sum.demand.filter((d) => d.code === m.code), pts = gaps.points.filter((p) => p.code === m.code);
    const g = dep.reduce((a, d) => a + d.grams, 0), o = dem.reduce((a, d) => a + d.grams, 0);
    return { m, g, scale: g ? dep.reduce((a, d) => a + d.scaleG, 0) / g : 0, price: o ? dem.reduce((a, d) => a + d.grams * d.priceRp, 0) / o : 0, ordered: o, resi: pts.length, bad: pts.filter((p) => p.flagged).length };
  });
  const places = sum.districts.filter((d) => !filter.district || d.district === filter.district);
  const own = suppliers.filter((s) => s.type !== "PENGEPUL" && s.status === "AKTIF").sort((a, b) => b.monthG - a.monthG);
  const block = "break-inside-avoid pt-7";
  return (
    <main className="min-h-dvh bg-mist px-4 py-8 print:bg-white print:p-0">
      <style>{"@page { size: A4; margin: 16mm 15mm; }"}</style>
      <div className="tanpa-cetak mx-auto flex w-full max-w-[794px] items-center justify-between pb-5"><Link href={`/daerah/laporan?${regionSearch(q)}`} className="-ml-2 flex min-h-11 items-center gap-1 pr-3 font-semibold"><ChevronLeft className="size-5" aria-hidden />Kembali</Link><PrintButton label="Cetak" /></div>
      <article className="num mx-auto w-full max-w-[794px] bg-white p-6 text-[13.5px] leading-relaxed shadow-lift sm:p-12 print:max-w-none print:p-0 print:text-[11.5px] print:shadow-none">
        <header className="flex flex-wrap-reverse items-start justify-between gap-x-6 gap-y-4 border-b-2 print:flex-nowrap border-ink pb-5">
          <div><h1 className="text-[24px] leading-tight font-bold tracking-[-0.03em]">Laporan aliran sampah terpilah</h1><p className="pt-1 text-slate">{region}{q.kecamatan ? `, Kecamatan ${q.kecamatan}` : ""}{filter.materialCode ? `, ${material(filter.materialCode).name}` : ""}. {span}.</p></div>
          <div className="flex shrink-0 flex-col items-end gap-2"><Logo />{sample ? <SampleBadge /> : null}</div>
        </header>
        <dl className="grid grid-cols-2 gap-4 py-6 sm:grid-cols-4 print:grid-cols-4">{[[`${ton(sum.totalG)} ton`, "dicatat dari setoran"], [`${ton(sum.soldG)} ton`, "terjual ke pembeli"], [`${ton(sum.factoryG)} ton`, "sampai di pabrik"], [share(sum.scaleShare), "berat dari timbangan"]].map(([v, l]) => <div key={l}><dd className="text-[19px] font-bold tracking-[-0.03em]">{v}</dd><dt className="text-slate">{l}</dt></div>)}</dl>

        <section className="break-inside-avoid"><h2 className="pb-2 text-[16px] font-bold">1. Per jenis material</h2>
          <div className="overflow-x-auto print:overflow-visible"><table className="w-full min-w-[560px] border-collapse print:min-w-0"><thead><tr>{["Jenis", "Setoran (ton)", "Dari timbangan", "Dipesan (ton)", "Harga rata-rata", "Resi", "Ditandai"].map((h, i) => <th key={h} className={`${TH} ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>{mats.map((r) => <tr key={r.m.code}><td className={TD}>{r.m.name}</td><td className={`${TD} text-right`}>{ton(r.g)}</td><td className={`${TD} text-right`}>{share(r.scale)}</td><td className={`${TD} text-right`}>{ton(r.ordered)}</td><td className={`${TD} text-right`}>{r.price ? rupiah(Math.round(r.price)) : "–"}</td><td className={`${TD} text-right`}>{r.resi}</td><td className={`${TD} text-right`}>{r.bad}</td></tr>)}</tbody></table></div>
        </section>

        <section className={block}><h2 className="pb-2 text-[16px] font-bold">2. Per kecamatan</h2>
          <div className="overflow-x-auto print:overflow-visible"><table className="w-full min-w-[560px] border-collapse print:min-w-0"><thead><tr>{["Kecamatan", "Setoran (ton)", "Dari timbangan", "Lembaga mencatat"].map((h, i) => <th key={h} className={`${TH} ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>{places.map((d) => <tr key={d.district}><td className={TD}>{d.district}</td><td className={`${TD} text-right`}>{ton(d.grams)}</td><td className={`${TD} text-right`}>{share(d.scaleShare)}</td><td className={`${TD} text-right`}>{d.units}</td></tr>)}</tbody></table></div>
        </section>

        <section className={block}><h2 className="pb-2 text-[16px] font-bold">3. Pemasok aktif</h2>
          <div className="overflow-x-auto print:overflow-visible"><table className="w-full min-w-[560px] border-collapse print:min-w-0"><thead><tr>{["Lembaga", "Jenis", "Kecamatan", "30 hari (kg)", "Stok (kg)", "Timbangan", "Keandalan"].map((h, i) => <th key={h} className={`${TH} ${i > 2 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>{own.map((s) => <tr key={s.id} className="break-inside-avoid"><td className={TD}>{s.name}</td><td className={`${TD} whitespace-nowrap`}>{UNIT_TYPE_LABEL[s.type]}</td><td className={`${TD} whitespace-nowrap`}>{s.district}</td><td className={`${TD} text-right`}>{kg(s.monthG, 0)}</td><td className={`${TD} text-right`}>{kg(s.stockG, 0)}</td><td className={`${TD} text-right`}>{share(s.scaleShare)}</td><td className={`${TD} text-right`}>{s.reliability}</td></tr>)}</tbody></table></div>
        </section>

        <section className={block}><h2 className="pb-2 text-[16px] font-bold">4. Selisih dan peringatan</h2>
          <p>{sum.shipments} resi diterima pada periode ini, {sum.flagged} di antaranya melewati batas selisih. {sum.openFlags} peringatan belum selesai ditindaklanjuti.</p>
          {gaps.flags.some((f) => f.status !== "SELESAI") ? <div className="mt-2 overflow-x-auto print:overflow-visible"><table className="w-full min-w-[560px] border-collapse print:min-w-0"><thead><tr>{["Tanggal", "Lembaga", "Peringatan", "Selisih"].map((h, i) => <th key={h} className={`${TH} ${i === 3 ? "text-right" : ""}`}>{h}</th>)}</tr></thead><tbody>{gaps.flags.filter((f) => f.status !== "SELESAI").slice(0, 12).map((f) => <tr key={f.id} className="break-inside-avoid"><td className={`${TD} whitespace-nowrap`}>{dateOnly(f.createdAt)}</td><td className={TD}>{f.unit.name}</td><td className={TD}>{f.message}</td><td className={`${TD} text-right`}>{f.valueBp != null ? gapText(f.valueBp) : ""}</td></tr>)}</tbody></table></div> : null}
        </section>

        <section className={block}><h2 className="pb-2 text-[16px] font-bold">Cara membaca</h2>
          <p>Setoran adalah berat sampah terpilah yang dicatat bank sampah dan TPS3R. Terjual dan dipesan dihitung dari pemasok pertama, jadi barang yang dijual lagi oleh pengepul tidak dihitung dua kali. Berat dari timbangan berasal dari timbangan yang terhubung ke sistem, sisanya diketik petugas. Selisih adalah berat terima dibanding berat kirim. Laporan ini tidak memuat data nasabah.</p>
        </section>
        <footer className="mt-8 border-t border-line pt-3 text-[12px] text-slate">Dibuat dari CycleSale pada {new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" })} WIB</footer>
      </article>
    </main>
  );
}

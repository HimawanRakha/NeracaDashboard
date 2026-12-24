import type { Metadata } from "next";
import { Building2, ChartNoAxesColumn, CircleAlert, ClipboardCheck, FileSpreadsheet, KeyRound, LayoutDashboard, LockKeyhole, Route, ShieldCheck, Store } from "lucide-react";
import { ClosingCta, GhostHead } from "@/components/site/heads";
import { IconPoints, MiniSteps } from "@/components/site/icon-points";
import { IntegrationMap } from "@/components/site/integration-map";
import { RegionPreview } from "@/components/site/region-preview";
import { RoleHero } from "@/components/site/role-hero";
import { ButtonLink } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { sipsnPreview } from "@/lib/showcase";

export const metadata: Metadata = { title: "Untuk pemerintah daerah", description: "Pantau aliran sampah terpilah per jenis tanpa input ulang, tinjau selisih, dan ekspor bahan laporan SIPSN." };

export default async function UntukPemerintah() {
  const t = await sipsnPreview();
  return (
    <>
      <RoleHero eyebrow="Untuk pemerintah daerah" title="Lihat aliran sampah kota, tanpa input ulang" image="kota" action={<><ButtonLink href="/daftar/pemerintah" size="l" arrow>Minta akses dasbor</ButtonLink><ButtonLink href="/data-daerah" size="l" variant="putih">Lihat data daerah</ButtonLink></>}>
        Angkanya datang dari meja setoran dan resi kiriman. DLH tinggal membaca, meninjau, dan mengekspor.
      </RoleHero>

      <section className="wadah grid gap-12 pt-24 sm:pt-32 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
        <Reveal><RegionPreview /></Reveal>
        <Reveal delay={80}>
          <h2 className="judul-2 pb-8">Lima menu, semuanya tinggal dibaca</h2>
          <IconPoints cols="grid-cols-1" className="gap-y-5" items={[
            { icon: LayoutDashboard, title: "Ringkasan daerah" },
            { icon: Route, title: "Aliran per jenis, dari pemasok ke pembeli" },
            { icon: Store, title: "Pemasok dan stok" },
            { icon: CircleAlert, title: "Selisih dan peringatan" },
            { icon: FileSpreadsheet, title: "Laporan dan ekspor" },
          ]} />
        </Reveal>
      </section>

      <section className="mt-24 bg-mist sm:mt-32">
        <div className="wadah py-20">
          <GhostHead ghost="Laporan" title="Bahan isian SIPSN, satu ketukan">Per fasilitas: sampah masuk, sampah terkelola, dan komposisinya. Susunan kolomnya rancangan awal yang dicocokkan lagi dengan formulir DLH.</GhostHead>
          <Reveal className="mt-10 overflow-hidden rounded-[28px] bg-white shadow-soft">
            <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4"><p className="flex items-center gap-2.5 font-semibold"><FileSpreadsheet className="size-5 text-leaf" aria-hidden />bahan-sipsn.csv</p><p className="text-[14px] text-slate">{t.period}, data contoh</p></div>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Contoh isi berkas SIPSN">
              <table className="num w-full min-w-[720px] text-[15px]"><thead><tr className="text-left text-slate">{t.head.map((h, i) => <th key={h} className={`px-6 py-3 font-medium whitespace-nowrap ${i > 2 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
                <tbody>{t.rows.map((r) => <tr key={String(r[0])} className="border-t border-line">{r.map((c, i) => <td key={i} className={`px-6 py-3.5 whitespace-nowrap ${i > 2 ? "text-right" : ""} ${i === 0 ? "font-semibold" : ""}`}>{typeof c === "number" ? c.toLocaleString("id-ID", { maximumFractionDigits: 0 }) : c}</td>)}</tr>)}</tbody></table>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="wadah pt-24 sm:pt-32">
        <GhostHead ghost="Integrasi" title="Tersambung dengan yang sudah ada">Bank sampah tidak perlu ganti aplikasi, dan DLH tidak perlu mengetik ulang.</GhostHead>
        <IntegrationMap className="mt-12 rounded-[32px] rounded-tr-[72px] bg-mist p-5 sm:rounded-tr-[110px] sm:p-10" />
      </section>

      <section className="wadah pt-24 sm:pt-28">
        <h2 className="judul-2 pb-12">Angkanya bisa diperiksa</h2>
        <IconPoints items={[
          { icon: ClipboardCheck, title: "Asal berat selalu tertulis", text: "Timbangan terhubung atau diketik, per pemasok dan per kecamatan." },
          { icon: CircleAlert, title: "Selisih ditandai otomatis", text: "Batas tiap jenis ditetapkan bersama DLH." },
          { icon: ShieldCheck, title: "Catatan tidak bisa dihapus", text: "Yang keliru dikoreksi, dan jejak lamanya tetap ada." },
          { icon: LockKeyhole, title: "Tanpa data pribadi nasabah", text: "Dasbor dan ekspor hanya memuat data lembaga." },
          { icon: ChartNoAxesColumn, title: "Data terbuka per kecamatan", text: "Agregat bulanan bisa diunduh siapa saja." },
          { icon: Store, title: "Lembaga diverifikasi", text: "Hanya lembaga terverifikasi yang tampil di pasar." },
        ]} />
      </section>

      <section className="wadah pt-24 sm:pt-32">
        <h2 className="judul-2 pb-12">Cara mendapat akses</h2>
        <MiniSteps items={[
          { icon: Building2, title: "Isi instansi", text: "Nama dinas, alamat, dan penanggung jawabnya." },
          { icon: ShieldCheck, title: "Diverifikasi", text: "Admin memastikan akunnya milik instansi." },
          { icon: Route, title: "Wilayah diatur", text: "Dasbor dibuka untuk wilayah kerjamu." },
          { icon: KeyRound, title: "Masuk", text: "Lihat dasbor dan ekspor laporan." },
        ]} />
      </section>

      <ClosingCta image="kota" title="Pantau kotamu dari satu layar" action={<ButtonLink href="/daftar/pemerintah" size="l" arrow>Minta akses dasbor</ButtonLink>} />
    </>
  );
}

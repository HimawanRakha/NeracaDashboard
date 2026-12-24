import type { Metadata } from "next";
import Image from "next/image";
import { BadgeCheck, Bell, Boxes, Building2, Droplets, FileText, HandCoins, Landmark, PencilLine, PiggyBank, QrCode, Scale, Sparkles, Store } from "lucide-react";
import { ClosingCta, GhostHead } from "@/components/site/heads";
import { IconPoints, MiniSteps } from "@/components/site/icon-points";
import { NameMatch } from "@/components/site/name-match";
import { PriceCalculator } from "@/components/site/price-calculator";
import { RoleHero } from "@/components/site/role-hero";
import { SourceTag } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { GAMBAR } from "@/lib/gambar";
import { publicPrices } from "@/lib/showcase";

export const metadata: Metadata = { title: "Untuk bank sampah dan TPS3R", description: "Catat setoran nasabah, lihat stok per jenis, dan jual ke pengepul atau recycler dengan harga yang terbuka." };

export default async function UntukPemasok() {
  const prices = await publicPrices();
  const tray = GAMBAR.baki;
  return (
    <>
      <RoleHero eyebrow="Untuk bank sampah dan TPS3R" title="Stokmu rapi, pembelinya datang sendiri" image="langkah/stok" action={<><ButtonLink href="/daftar/pemasok" size="l" arrow>Daftarkan bank sampah</ButtonLink><ButtonLink href="#harga" size="l" variant="putih">Cek harga stok</ButtonLink></>}>
        Catat setoran, stok bertambah sendiri, lalu tampil di pasar yang dilihat pengepul dan recycler.
      </RoleHero>

      <section id="harga" className="mt-20 scroll-mt-20 bg-mist sm:mt-28">
        <div className="wadah grid gap-10 py-20 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <Reveal className="flex flex-col gap-4"><h2 className="judul-2">Cek dulu harganya, tanpa daftar</h2><p className="max-w-[42ch] text-[17px] text-slate">Rentangnya dihitung dari transaksi yang sudah selesai di Surabaya.</p></Reveal>
          <Reveal delay={90} className="rounded-[32px] bg-white p-5 shadow-soft sm:p-8"><PriceCalculator prices={prices} /></Reveal>
        </div>
      </section>

      <section className="wadah pt-24 sm:pt-28">
        <h2 className="judul-2 pb-12">Mulai dalam satu hari</h2>
        <MiniSteps items={[
          { icon: Building2, title: "Daftar", text: "Isi nama lembaga dan geser penanda lokasinya di peta." },
          { icon: BadgeCheck, title: "Verifikasi", text: "Admin memeriksa data. Setoran sudah bisa dicatat sambil menunggu." },
          { icon: Scale, title: "Setoran pertama", text: "Pilih nasabah, pilih jenis, timbang, simpan. Struknya langsung jadi." },
          { icon: Store, title: "Tampil di pasar", text: "Stok dan harganya bisa dilihat semua pembeli." },
        ]} />
      </section>

      <section className="wadah pt-24 sm:pt-32">
        <GhostHead ghost="Meja setoran" title="Timbangan boleh menyusul">Beratnya bisa diketik dari timbangan yang sudah ada. Kalau nanti memakai timbangan terhubung, angkanya masuk sendiri dan nilai keandalanmu naik.</GhostHead>
        <Reveal className="mt-12 grid items-center gap-10 lg:grid-cols-2">
          <Image src={GAMBAR["langkah/timbang"].src} width={GAMBAR["langkah/timbang"].width} height={GAMBAR["langkah/timbang"].height} alt="" sizes="(min-width:1024px) 540px, 90vw" className="paralaks-balik mx-auto h-auto max-h-[460px] w-auto" />
          <ul className="flex flex-col gap-4">
            <li className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[28px] bg-mist p-6"><PencilLine className="size-7 shrink-0 text-slate" aria-hidden /><div className="min-w-40 flex-1"><p className="text-[18px] font-semibold">Mulai dengan mengetik</p><p className="text-slate">Tanpa alat baru</p></div><SourceTag source="DIKETIK" /></li>
            <li className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[28px] bg-lime-soft p-6"><Scale className="size-7 shrink-0 text-leaf" aria-hidden /><div className="min-w-40 flex-1"><p className="text-[18px] font-semibold">Pasang timbangan terhubung</p><p className="text-slate">Angka masuk tanpa salah ketik</p></div><SourceTag source="TIMBANGAN" /></li>
            <li className="flex items-center gap-5 rounded-[28px] bg-mist p-6"><Droplets className="size-7 shrink-0 text-blue" aria-hidden /><div className="flex-1"><p className="text-[18px] font-semibold">Tambah sensor kadar air</p><p className="text-slate">Untuk kardus dan kertas</p></div></li>
          </ul>
        </Reveal>
        <div className="mt-14 grid gap-x-10 gap-y-8 border-t border-line pt-10 lg:grid-cols-[1fr_1.6fr]">
          <div><h3 className="judul-3">Paket timbangan dan sensor</h3><p className="pt-2 text-slate">Masih disiapkan. Tarif sewanya belum ditetapkan.</p></div>
          <IconPoints cols="sm:grid-cols-2" items={[
            { icon: HandCoins, title: "Sewa", text: "Dibayar pemasok selama alatnya dipakai." },
            { icon: Landmark, title: "Hibah pemda", text: "Dibiayai pemda untuk bank sampah di wilayahnya." },
          ]} />
        </div>
      </section>

      <section className="mt-24 bg-mist sm:mt-32">
        <div className="wadah grid items-center gap-x-14 gap-y-12 py-20 lg:grid-cols-[0.75fr_1.25fr]">
          <Reveal className="flex flex-col gap-4"><h2 className="judul-2">Sudah punya aplikasi? Tetap pakai.</h2><p className="max-w-[42ch] text-[17px] text-slate">Unduh catatannya sebagai Excel atau CSV, lalu masukkan ke sini. Nama jenisnya dicocokkan otomatis.</p></Reveal>
          <NameMatch />
        </div>
      </section>

      <section className="wadah pt-24 sm:pt-32">
        <GhostHead ghost="Mutu stok" title="Foto satu sampel, AI menilai mutunya">Sebarkan contoh barang di baki, lalu foto dari atas. Hasilnya tampil di pasar supaya pembeli tahu apa yang dibeli.</GhostHead>
        <Reveal className="mt-10 grid items-center gap-10 lg:grid-cols-[1.25fr_1fr]">
          <Image src={tray.src} width={tray.width} height={tray.height} alt="" sizes="(min-width:1024px) 640px, 92vw" className="paralaks mx-auto h-auto w-full max-w-[640px]" />
          <IconPoints cols="grid-cols-1" items={[
            { icon: Sparkles, title: "Bersih, cukup bersih, atau campur", text: "Tiga tingkat yang sama untuk semua pemasok." },
            { icon: Boxes, title: "Warna dan merek terbanyak", text: "Dibaca dari label botolnya." },
            { icon: BadgeCheck, title: "Petugas tetap memutuskan", text: "Hasil AI bisa dikoreksi, dan keduanya tersimpan." },
          ]} />
        </Reveal>
      </section>

      <section className="wadah pt-24 sm:pt-32">
        <h2 className="judul-2 pb-12">Yang kamu dapat di aplikasi</h2>
        <IconPoints items={[
          { icon: PiggyBank, title: "Tabungan nasabah", text: "Saldo bertambah dari setoran dan berkurang saat ditarik." },
          { icon: Boxes, title: "Stok per jenis", text: "Setoran dikurangi penjualan, dengan opname berkala." },
          { icon: Bell, title: "Pesanan masuk", text: "Setujui atau tolak dengan satu tombol." },
          { icon: QrCode, title: "Pindai resi kirim", text: "Timbang di gerbang, kirim dengan satu QR." },
          { icon: Sparkles, title: "Nilai keandalan", text: "Naik kalau berat dan mutunya cocok." },
          { icon: FileText, title: "Laporan bulanan", text: "Siap dibuka dan diekspor kapan saja." },
        ]} />
      </section>

      <ClosingCta image="langkah/timbang" title="Stok pertamamu bisa tampil hari ini" action={<ButtonLink href="/daftar/pemasok" size="l" arrow>Daftarkan bank sampah</ButtonLink>}>Gratis untuk bank sampah dan TPS3R.</ClosingCta>
    </>
  );
}

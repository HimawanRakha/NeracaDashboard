import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Boxes, Camera, CircleAlert, CircleCheck, ClipboardList, Droplets, Factory, FlaskConical, History, Link2, Palette, QrCode, Recycle, Scale, ScanLine, Sparkles, Tag as TagIcon, Warehouse, type LucideIcon } from "lucide-react";
import { ClosingCta, GhostHead, PageHead } from "@/components/site/heads";
import { IconPoints } from "@/components/site/icon-points";
import { StepsScroll } from "@/components/site/steps";
import { Tag } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { dateOnly } from "@/lib/format";
import { GAMBAR } from "@/lib/gambar";
import { TEST_LABEL } from "@/lib/labels";
import { latestTests, sampleTrace } from "@/lib/showcase";

export const metadata: Metadata = { title: "Cara kerja", description: "Dari meja timbang bank sampah sampai pabrik daur ulang, dengan satu resi untuk setiap kiriman." };

function Chain({ items }: { items: { icon: LucideIcon; name: string; note: string; code?: string }[] }) {
  return (
    <ol className="flex flex-col gap-0 lg:flex-row">
      {items.map((x, i) => (
        <li key={x.name} className="relative flex flex-1 gap-5 pb-10 lg:flex-col lg:items-center lg:pb-0 lg:text-center">
          {i < items.length - 1 ? <><span aria-hidden className="absolute top-16 bottom-0 left-8 w-0.5 bg-line-strong lg:top-8 lg:bottom-auto lg:left-1/2 lg:h-0.5 lg:w-full" />{items[i].code ? <span className="num absolute bottom-3 left-14 z-10 rounded-full bg-lime px-3 py-1 text-[13px] font-bold whitespace-nowrap lg:top-[18px] lg:bottom-auto lg:left-full lg:-translate-x-1/2">{items[i].code}</span> : null}</> : null}
          <span className="z-10 grid size-16 shrink-0 place-items-center rounded-full bg-ink text-white"><x.icon className="size-7" aria-hidden /></span>
          <div><p className="text-[19px] font-semibold tracking-[-0.02em]">{x.name}</p><p className="text-slate">{x.note}</p></div>
        </li>
      ))}
    </ol>
  );
}

export default async function CaraKerja() {
  const [tests, trace] = await Promise.all([latestTests(), sampleTrace()]);
  const tray = GAMBAR.baki;
  const parent = trace?.parents[0];
  return (
    <>
      <PageHead title="Satu catatan dari setoran sampai pabrik">Setoran menjadi stok, stok menjadi pesanan, dan pesanan berangkat dengan satu resi.</PageHead>
      <section className="wadah"><h2 className="sr-only">Empat langkah</h2><StepsScroll /></section>

      <section className="mt-24 bg-mist">
        <div className="wadah py-24">
          <GhostHead ghost="Jual lagi" title="Barang berpindah tangan, jejaknya ikut">Pengepul menjual lagi ke recycler dengan resi baru. Resi baru itu merujuk ke resi pembeliannya, jadi asalnya tetap terbaca.</GhostHead>
          <Reveal className="mt-14 rounded-[36px] bg-white px-6 py-10 shadow-soft sm:px-10 sm:py-14">
            <Chain items={[
              { icon: Recycle, name: "Bank sampah", note: parent ? parent.from.name : "Setoran nasabah", code: parent?.code ?? "Resi pertama" },
              { icon: Warehouse, name: "Pengepul", note: trace ? trace.from.name : "Membeli lalu menjual lagi", code: trace?.code ?? "Resi kedua" },
              { icon: Factory, name: "Recycler", note: trace ? trace.to.name : "Bahan baku pabrik" },
            ]} />
          </Reveal>
          {trace ? <p className="pt-6 text-center"><Link href={`/lacak/${trace.code}`} className="inline-flex min-h-11 items-center gap-2 font-semibold text-leaf underline-offset-4 hover:underline">Buka contoh resi ini<ArrowRight className="size-4" aria-hidden /></Link></p> : null}
        </div>
      </section>

      <section className="wadah pt-24 sm:pt-28">
        <GhostHead ghost="AI & sensor" title="Menilai sampel, bukan menebak karung">Sampel disebar di baki dan difoto saat stok siap dijual. Kadar air diukur sensor karena kamera tidak bisa melihatnya.</GhostHead>
        <Reveal className="mt-10 grid items-center gap-12 lg:grid-cols-[1.25fr_1fr]">
          <Image src={tray.src} width={tray.width} height={tray.height} alt="" sizes="(min-width:1024px) 640px, 92vw" className="paralaks mx-auto h-auto w-full max-w-[660px]" />
          <ul className="flex flex-col">
            {([[Camera, "Jenis dan tingkat kotor", "Kamera"], [Palette, "Warna botol", "Kamera"], [TagIcon, "Merek terbanyak", "Kamera"], [Droplets, "Kadar air kardus dan kertas", "Sensor"], [Scale, "Berat", "Timbangan"]] as [LucideIcon, string, string][]).map(([Icon, name, by]) => (
              <li key={name} className="flex items-center gap-4 border-b border-line py-4 last:border-0"><Icon className="size-6 shrink-0 text-leaf" aria-hidden /><span className="flex-1 text-[17px] font-medium">{name}</span><Tag tone={by === "Kamera" ? "limau" : by === "Sensor" ? "biru" : "hijau"}>{by}</Tag></li>
            ))}
          </ul>
        </Reveal>
        <Reveal className="mt-14 flex flex-wrap items-center gap-x-8 gap-y-5 rounded-[28px] bg-mist px-7 py-7">
          <p className="flex min-w-[240px] flex-1 items-center gap-4 text-[17px] font-semibold"><Sparkles className="size-7 shrink-0 text-leaf" aria-hidden />AI kedua memilihkan pemasok untuk pembeli</p>
          <ul className="flex flex-wrap gap-2"><li><Tag icon={Boxes} className="h-9 bg-white px-3.5">Gabungan termurah</Tag></li><li><Tag icon={History} className="h-9 bg-white px-3.5">Perkiraan stok masuk</Tag></li><li><Tag icon={BadgeCheck} className="h-9 bg-white px-3.5">Nilai keandalan</Tag></li></ul>
          <ButtonLink href="/rekomendasi" variant="gelap" arrow>Coba</ButtonLink>
        </Reveal>
      </section>

      <section className="wadah pt-24 sm:pt-32">
        <h2 className="judul-2 pb-12">Kenapa angkanya bisa dipercaya</h2>
        <IconPoints items={[
          { icon: Boxes, title: "Neraca stok", text: "Tidak bisa menjual lebih banyak dari yang tercatat masuk." },
          { icon: QrCode, title: "Resi dua pihak", text: "Ditimbang pengirim dan penerima. Selisih besar langsung ditandai." },
          { icon: Link2, title: "Resi berantai", text: "Barang yang dijual lagi tetap terlacak ke asalnya." },
          { icon: Scale, title: "Asal berat tertulis", text: "Setiap kilogram berlabel timbangan terhubung atau diketik." },
          { icon: ClipboardList, title: "Opname beralasan", text: "Koreksi stok wajib memilih susut, mengering, atau salah catat." },
          { icon: ScanLine, title: "Jejak audit", text: "Siapa mengubah apa dan kapan. Tidak ada yang dihapus." },
        ]} />
      </section>

      {tests.length ? (
        <section className="wadah pt-24 sm:pt-32">
          <GhostHead ghost="Diuji" title="Hasil ujinya terbuka">Uji memakai fungsi yang sama dengan aplikasinya. Yang belum diukur di lapangan ditulis belum diuji.</GhostHead>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tests.map((t, i) => (
              <Reveal as="li" key={t.kind} delay={i * 70} className="flex flex-col gap-4 rounded-[28px] bg-mist p-7">
                <div className="flex items-start justify-between gap-3"><FlaskConical className="size-7 text-leaf" aria-hidden />{t.passed == null ? <Tag>Belum diuji</Tag> : t.passed ? <Tag tone="hijau" icon={CircleCheck}>Lulus</Tag> : <Tag tone="merah" icon={CircleAlert}>Belum lulus</Tag>}</div>
                <div><p className="num text-[34px] leading-none font-bold tracking-[-0.05em]">{t.headline}</p><p className="pt-2 text-[17px] font-semibold">{TEST_LABEL[t.kind]}</p><p className="text-[15px] text-slate">{t.note}{t.at ? `, ${dateOnly(t.at)}` : ""}</p></div>
              </Reveal>
            ))}
          </ul>
        </section>
      ) : null}

      <ClosingCta image="langkah/resi" title="Siap mencoba?" action={<><ButtonLink href="/daftar" size="l" arrow>Daftarkan lembagamu</ButtonLink><ButtonLink href="/pasar" size="l" variant="putih">Lihat pasar stok</ButtonLink></>} />
    </>
  );
}

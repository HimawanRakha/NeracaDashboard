import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHead } from "@/components/site/heads";
import { Reveal } from "@/components/ui/reveal";
import { GAMBAR, type NamaGambar } from "@/lib/gambar";

export const metadata: Metadata = { title: "Daftar", description: "Daftarkan bank sampah, TPS3R, pengepul, recycler, atau instansi pemerintah daerah." };

const ROLES: { href: string; title: string; text: string; img: NamaGambar }[] = [
  { href: "/daftar/pemasok", title: "Bank sampah atau TPS3R", text: "Catat setoran dan jual stok", img: "langkah/timbang" },
  { href: "/daftar/pengepul", title: "Pengepul", text: "Beli dan jual lagi", img: "truk" },
  { href: "/daftar/recycler", title: "Recycler", text: "Beli bahan baku untuk pabrik", img: "langkah/resi" },
  { href: "/daftar/pemerintah", title: "Pemerintah daerah", text: "Pantau dan ekspor laporan", img: "kota" },
];

export default function DaftarPage() {
  return (
    <>
      <PageHead title="Kamu dari mana?">Pilih satu. Pendaftarannya gratis.</PageHead>
      <ul className="wadah grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r, i) => {
          const g = GAMBAR[r.img];
          return (
            <Reveal as="li" key={r.href} delay={i * 70}>
              <Link href={r.href} className="group flex h-full flex-col items-center rounded-[32px] bg-mist px-5 pt-6 pb-7 text-center transition-colors hover:bg-lime-soft">
                <span className="grid h-[190px] w-full place-items-center"><Image src={g.src} width={g.width} height={g.height} alt="" sizes="280px" className="max-h-[190px] w-auto object-contain transition-transform duration-500 ease-out-soft group-hover:scale-105" /></span>
                <span className="judul-3 pt-5">{r.title}</span>
                <span className="pt-1 text-slate">{r.text}</span>
                <span className="mt-5 grid size-11 place-items-center rounded-full bg-ink text-white transition-transform group-hover:translate-x-1"><ArrowRight className="size-5" aria-hidden /></span>
              </Link>
            </Reveal>
          );
        })}
      </ul>
    </>
  );
}

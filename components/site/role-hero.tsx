import Image from "next/image";
import { GAMBAR, type NamaGambar } from "@/lib/gambar";

/** Kepala halaman peran: judul kiri, benda 3D kanan tanpa bingkai. */
export function RoleHero({ eyebrow, title, children, action, image, note }: { eyebrow: string; title: string; children: React.ReactNode; action: React.ReactNode; image: NamaGambar; note?: React.ReactNode }) {
  const g = GAMBAR[image];
  return (
    <section className="wadah grid items-center gap-8 pt-6 sm:pt-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
      <div className="flex animate-naik flex-col items-start gap-5">
        <p className="font-semibold text-leaf">{eyebrow}</p>
        <h1 className="judul-1 text-pine">{title}</h1>
        <p className="max-w-[48ch] text-[17px] text-slate sm:text-[18px]">{children}</p>
        <div className="flex flex-wrap gap-3 pt-2">{action}</div>
        {note}
      </div>
      <Image src={g.src} width={g.width} height={g.height} alt="" priority sizes="(min-width:1024px) 600px, 92vw" className="mx-auto h-auto max-h-[520px] w-full animate-naik object-contain [animation-delay:120ms]" />
    </section>
  );
}

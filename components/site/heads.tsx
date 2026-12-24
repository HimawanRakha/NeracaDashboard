import Image from "next/image";
import { cn } from "@/lib/cn";
import { GAMBAR, type NamaGambar } from "@/lib/gambar";
import { Reveal } from "@/components/ui/reveal";

/** Angka limau dan kata bayangan besar, keterangan pendek di kanan. */
export function GhostHead({ no, ghost, title, children, action, as: H = "h2", className }: { no?: string; ghost: string; title: string; children?: React.ReactNode; action?: React.ReactNode; as?: "h1" | "h2" | "h3"; className?: string }) {
  return (
    <Reveal className={cn("grid items-start gap-x-12 gap-y-5 lg:grid-cols-[1.1fr_1fr]", className)}>
      <p aria-hidden className="judul-bayang flex gap-[0.28em] text-ghost select-none">{no ? <span className="text-lime">{no}</span> : null}<span>{ghost}</span></p>
      <div className="flex flex-col gap-3 lg:pt-2">
        <H className="judul-2">{title}</H>
        {children ? <div className="max-w-[52ch] text-[17px] text-slate">{children}</div> : null}
        {action ? <div className="pt-3">{action}</div> : null}
      </div>
    </Reveal>
  );
}

/** Kepala halaman dalam: judul di tengah, satu kalimat, lalu isi. */
export function PageHead({ title, children, action, className }: { title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("wadah flex animate-naik flex-col items-center gap-4 pt-10 pb-10 text-center sm:pt-16", className)}>
      <h1 className="judul-1 max-w-[18ch] text-pine">{title}</h1>
      {children ? <p className="max-w-[56ch] text-[17px] text-slate sm:text-[18px]">{children}</p> : null}
      {action ? <div className="flex flex-wrap justify-center gap-3 pt-3">{action}</div> : null}
    </div>
  );
}

/** Penutup setiap halaman publik dengan satu ajakan sesuai peran. */
export function ClosingCta({ title, children, action, image }: { title: string; children?: React.ReactNode; action: React.ReactNode; image?: NamaGambar }) {
  const g = image ? GAMBAR[image] : null;
  return (
    <section className="wadah pt-24">
      <Reveal className="relative overflow-hidden rounded-[32px] rounded-tr-[120px] bg-lime-soft px-7 py-14 sm:px-14 sm:py-20">
        {g ? <Image src={g.src} width={g.width} height={g.height} alt="" sizes="460px" className="absolute right-8 bottom-4 hidden h-[calc(100%-2rem)] w-[min(40%,460px)] object-contain object-right-bottom lg:block" /> : null}
        <div className="relative flex max-w-[600px] flex-col items-start gap-5">
          <h2 className="judul-2 text-pine">{title}</h2>
          {children ? <p className="text-[17px] text-slate">{children}</p> : null}
          <div className="flex flex-wrap gap-3 pt-2">{action}</div>
        </div>
      </Reveal>
    </section>
  );
}

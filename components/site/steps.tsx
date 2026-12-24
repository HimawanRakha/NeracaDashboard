"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { GAMBAR } from "@/lib/gambar";

export const STEPS = [
  { ghost: "Setor", title: "Setor di meja timbang", text: "Timbangan mengirim beratnya sendiri. Petugas cukup memilih jenis.", img: "langkah/timbang" },
  { ghost: "Stok", title: "Stok terkumpul per jenis", text: "Setoran menambah stok, penjualan menguranginya. Foto sampel dinilai AI.", img: "langkah/stok" },
  { ghost: "Pesan", title: "Pesan lewat rekomendasi", text: "Pembeli menulis kebutuhan. Sistem memilih pemasok dan rute termurah.", img: "langkah/rute" },
  { ghost: "Kirim", title: "Kirim dengan satu resi QR", text: "Ditimbang saat dikirim dan saat diterima. Selisihnya langsung kelihatan.", img: "langkah/resi" },
] as const;

/** Empat langkah: gambar menetap di layar dan berganti saat digulir. Di HP menjadi daftar biasa. */
export function StepsScroll() {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const els = [...(root.current?.querySelectorAll<HTMLElement>("[data-langkah]") ?? [])];
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setAt(Number((e.target as HTMLElement).dataset.langkah))), { rootMargin: "-48% 0px -48% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return (
    <div ref={root} className="grid lg:grid-cols-2 lg:gap-10">
      <ol className="flex flex-col">
        {STEPS.map((s, i) => {
          const g = GAMBAR[s.img];
          return (
            <li key={s.ghost} data-langkah={i} className="flex flex-col justify-center py-10 lg:min-h-[78vh] lg:py-0">
              <div>
                <Image src={g.src} width={g.width} height={g.height} alt="" sizes="(min-width:1024px) 1px, 80vw" className="mx-auto mb-4 h-[270px] w-auto object-contain lg:hidden" />
                <p aria-hidden className="judul-bayang flex gap-[0.25em] text-leaf select-none"><span className={cn("text-lime transition-colors duration-500", at !== i && "lg:text-leaf/30")}>0{i + 1}</span><span>{s.ghost}</span></p>
                <h3 className={cn("pt-5 text-[26px] leading-tight font-semibold tracking-[-0.03em] transition-colors duration-500", at !== i && "lg:text-slate")}>{s.title}</h3>
                <p className="max-w-[38ch] pt-2 text-[17px] text-slate">{s.text}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="hidden lg:block">
        <div className="sticky top-[72px] grid h-[calc(100vh-72px)] place-items-center">
          {STEPS.map((s, i) => {
            const g = GAMBAR[s.img];
            return <Image key={s.img} src={g.src} width={g.width} height={g.height} alt="" sizes="560px" className={cn("col-start-1 row-start-1 h-auto max-h-[70vh] w-[min(560px,100%)] object-contain transition-all ease-out-soft", at === i ? "opacity-100 delay-150 duration-700" : i < at ? "-translate-y-10 scale-95 opacity-0 duration-200" : "translate-y-10 scale-95 opacity-0 duration-200")} />;
          })}
          <div className="absolute right-0 flex flex-col gap-2" aria-hidden>{STEPS.map((s, i) => <span key={s.ghost} className={cn("w-1.5 rounded-full transition-all duration-500", at === i ? "h-8 bg-brand" : "h-1.5 bg-line-strong")} />)}</div>
        </div>
      </div>
    </div>
  );
}

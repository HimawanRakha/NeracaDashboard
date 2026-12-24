import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Reveal } from "@/components/ui/reveal";

export type Point = { icon: LucideIcon; title: string; text?: string };

/** Deret ikon dengan judul pendek. Dipakai untuk menjelaskan tanpa paragraf panjang. */
export function IconPoints({ items, className, cols = "sm:grid-cols-2 lg:grid-cols-3" }: { items: Point[]; className?: string; cols?: string }) {
  return (
    <ul className={cn("grid gap-x-10 gap-y-9", cols, className)}>
      {items.map((p, i) => (
        <Reveal as="li" key={p.title} delay={(i % 3) * 70} className={cn("flex gap-4", p.text ? "items-start" : "items-center")}>
          <span className="grid size-13 shrink-0 place-items-center rounded-full bg-lime-soft text-leaf"><p.icon className="size-6" aria-hidden /></span>
          <div className={cn("min-w-0", p.text && "pt-0.5")}><h3 className="text-[18px] leading-snug font-semibold tracking-[-0.02em]">{p.title}</h3>{p.text ? <p className="pt-1 text-[15.5px] text-slate">{p.text}</p> : null}</div>
        </Reveal>
      ))}
    </ul>
  );
}

/** Langkah bernomor tipis, mendatar di layar lebar. */
export function MiniSteps({ items, className }: { items: { icon: LucideIcon; title: string; text: string }[]; className?: string }) {
  return (
    <ol className={cn("grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0", className)}>
      {items.map((s, i) => (
        <Reveal as="li" key={s.title} delay={i * 80} className="relative lg:pr-8">
          {i < items.length - 1 ? <span aria-hidden className="absolute top-7 right-0 left-14 hidden h-0.5 bg-line-strong lg:block" /> : null}
          <span className="relative z-10 grid size-14 place-items-center rounded-full bg-ink text-white"><s.icon className="size-6" aria-hidden /></span>
          <h3 className="pt-4 text-[19px] font-semibold tracking-[-0.02em]"><span className="num pr-1.5 text-leaf">{i + 1}</span>{s.title}</h3>
          <p className="max-w-[30ch] pt-1 text-[15.5px] text-slate">{s.text}</p>
        </Reveal>
      ))}
    </ol>
  );
}

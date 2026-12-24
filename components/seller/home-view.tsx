import Image from "next/image";
import Link from "next/link";
import { Camera, ChevronRight, CircleCheck, ClipboardList, FileUp, Scale, Tag as PriceTag, Truck, type LucideIcon } from "lucide-react";
import { DayBars } from "@/components/charts/day-bars";
import { MaterialImage, ScoreRing } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { dateOnly, kg, rpShort, tonOrKg } from "@/lib/format";
import { GAMBAR } from "@/lib/gambar";
import type { SellerHome, Todo } from "@/lib/seller-home";
import { Section } from "@/components/app/app-head";

const TODO_ICON: Record<Todo["icon"], LucideIcon> = { pesanan: ClipboardList, kirim: Truck, mutu: Camera, harga: PriceTag, opname: Scale, impor: FileUp };

/** Hal yang menunggu dikerjakan, satu ketukan ke halamannya. */
export function TodoList({ items }: { items: Todo[] }) {
  if (!items.length) return <p className="flex items-center gap-3 rounded-[24px] bg-mint px-5 py-5 font-semibold text-leaf-deep"><CircleCheck className="size-6" aria-hidden />Semua sudah beres</p>;
  return (
    <ul className="flex flex-col gap-2">
      {items.map((t) => {
        const Icon = TODO_ICON[t.icon];
        return (
          <li key={t.key}>
            <Link href={t.href} className={cn("group flex min-h-18 items-center gap-4 rounded-[24px] px-3.5 py-3 transition-colors", t.count ? "bg-lime hover:bg-lime-deep/80" : "bg-mist hover:bg-ghost")}>
              <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", t.count ? "bg-ink text-white" : "bg-white text-leaf")}><Icon className="size-5.5" aria-hidden /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{t.title}</span><span className={cn("block truncate text-[14.5px]", t.count ? "text-ink/75" : "text-slate")}>{t.text}</span></span>
              {t.count ? <span className="num text-[26px] font-bold tracking-[-0.04em]">{t.count}</span> : null}
              <ChevronRight className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Deret stok bergambar, satu baris per jenis di layar lebar. */
export function StockStrip({ items, base }: { items: SellerHome["stock"]; base: string }) {
  return (
    <ul className="grid grid-cols-3 gap-x-3 gap-y-7 sm:grid-cols-6">
      {items.map((s) => (
        <li key={s.code} className="min-w-0">
          <Link href={`${base}/stok/${s.slug}`} className="group flex flex-col items-center rounded-3xl text-center">
            <span className="h-18 w-full sm:h-22"><MaterialImage code={s.code} sizes="170px" className={cn("transition-transform duration-300 group-hover:-translate-y-1", s.grams < 1000 && "opacity-35 grayscale")} /></span>
            <span className="num pt-2 text-[19px] font-bold tracking-[-0.035em]">{tonOrKg(s.grams)}</span>
            <span className="text-[14px] text-slate">{s.short}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SellerHomeView({ h, name, base }: { h: SellerHome; name: string; base: string }) {
  const g = GAMBAR["langkah/timbang"];
  const hour = new Date(Date.now() + 7 * 3_600_000).getUTCHours();
  const hello = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
  return (
    <>
      <div className="relative overflow-hidden rounded-[32px] rounded-tr-[96px] bg-lime-soft">
        <Image src={g.src} width={g.width} height={g.height} alt="" priority sizes="(max-width: 767px) 190px, 340px" className="absolute -right-7 bottom-0 h-[58%] w-auto max-w-none object-contain object-bottom sm:right-8 sm:h-[94%]" />
        <div className="relative flex min-h-[330px] flex-col items-start justify-between gap-8 p-6 sm:min-h-[300px] sm:p-9">
          <div className="max-w-[440px]"><p className="text-[16px] text-slate">{hello}</p><h1 className="text-[clamp(1.8rem,3.4vw,2.6rem)] leading-[1.1] font-semibold tracking-[-0.042em] text-pine">{name}</h1></div>
          <div className="flex flex-col items-start gap-6">
            <dl className="flex gap-x-8 gap-y-3 max-sm:flex-col">
              <div className="flex flex-col-reverse"><dt className="text-[14.5px] text-slate">masuk hari ini</dt><dd className="num text-[34px] leading-none font-bold tracking-[-0.05em]">{kg(h.today.grams, 1)}<span className="text-[18px]"> kg</span></dd></div>
              <div className="flex flex-col-reverse"><dt className="text-[14.5px] text-slate">setoran</dt><dd className="num text-[34px] leading-none font-bold tracking-[-0.05em]">{h.today.count}</dd></div>
              {h.today.rp ? <div className="flex flex-col-reverse max-sm:hidden"><dt className="text-[14.5px] text-slate">dibayar</dt><dd className="num text-[34px] leading-none font-bold tracking-[-0.05em]">{rpShort(h.today.rp)}</dd></div> : null}
            </dl>
            <ButtonLink href={`${base}/setoran`} size="l" icon={Scale}>Timbang setoran</ButtonLink>
          </div>
        </div>
      </div>

      <div className="grid gap-x-14 gap-y-12 pt-12 lg:grid-cols-2">
        <Section title="Perlu dikerjakan"><TodoList items={h.todo} /></Section>
        <Section title="7 hari terakhir" className="first:pt-0 max-lg:pt-0 lg:pt-0"><DayBars height={210} data={h.week.map((d) => ({ label: d.date.toLocaleDateString("id-ID", { weekday: "short", timeZone: "Asia/Jakarta" }), full: d.date.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" }), value: d.grams }))} /></Section>
      </div>

      <Section title="Stok sekarang" action={<span className="num text-slate">{tonOrKg(h.stockG)}</span>} className="pt-16"><StockStrip items={h.stock} base={base} /></Section>

      <Section title="Nilai keandalan" className="pt-16">
        <div className="grid items-center gap-x-12 gap-y-6 sm:grid-cols-[auto_minmax(0,1fr)]">
          <ScoreRing score={h.reliability.score} size={124} className="max-sm:mx-auto" />
          <ul className="grid gap-x-12 gap-y-4 sm:grid-cols-2">
            {h.reliability.parts.map((p) => (
              <li key={p.key}>
                <p className="flex justify-between gap-3 font-semibold">{p.label}<span className="num">{p.points}<span className="font-normal text-slate">/{p.max}</span></span></p>
                <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-ghost"><span className="block h-full rounded-full bg-brand" style={{ width: `${(p.points / p.max) * 100}%` }} /></span>
                <p className="pt-1 text-[14px] text-slate">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </Section>
      <p className="sr-only">Diperbarui {dateOnly(new Date())}</p>
    </>
  );
}

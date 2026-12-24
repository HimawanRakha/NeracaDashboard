import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CircleAlert, CircleCheck, Hourglass, Scale, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { AppHead, Figure, Section } from "@/components/app/app-head";
import { StackedMonths } from "@/components/charts/stacked-months";
import { DistrictPick } from "@/components/region/district-pick";
import { FilterBar } from "@/components/region/filter-bar";
import { cn } from "@/lib/cn";
import { monthName, share, tonOrKg } from "@/lib/format";
import { depositChange, districtTotals, regionSummary, suppliersNow } from "@/lib/region";
import { regionPage } from "@/lib/region-access";

export const metadata: Metadata = { title: "Ringkasan daerah" };

const QUIET_MS = 14 * 86_400_000;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { q, filter, options, region } = await regionPage(searchParams);
  const [sum, change, all, suppliers] = await Promise.all([regionSummary(filter), depositChange(filter), districtTotals(filter), suppliersNow(filter)]);
  const own = suppliers.filter((s) => s.type !== "PENGEPUL" && s.status === "AKTIF");
  const quiet = own.filter((s) => !s.lastDepositAt || Date.now() - s.lastDepositAt.getTime() > QUIET_MS).length;
  const noScale = own.filter((s) => !s.stations).length;
  const todo: { icon: LucideIcon; tone: string; text: string; sub: string; href: string }[] = [
    ...(sum.openFlags ? [{ icon: CircleAlert, tone: "bg-red-soft text-red", text: `${sum.openFlags} peringatan belum selesai`, sub: "Selisih berat, koreksi stok, dan keluhan mutu", href: "/daerah/selisih" }] : []),
    ...(quiet ? [{ icon: Hourglass, tone: "bg-amber-soft text-amber", text: `${quiet} pemasok diam lebih dari 14 hari`, sub: "Tidak ada setoran yang dicatat", href: "/daerah/pemasok?urut=diam" }] : []),
    ...(noScale ? [{ icon: Scale, tone: "bg-mist text-ink", text: `${noScale} pemasok belum punya timbangan terhubung`, sub: "Beratnya masih diketik petugas", href: "/daerah/pemasok?urut=timbangan" }] : []),
  ];
  const Trend = (change ?? 0) >= 0 ? TrendingUp : TrendingDown;
  const span = filter.months.length > 1 ? `${monthName(filter.months[0])} sampai ${monthName(filter.months[filter.months.length - 1])}` : monthName(filter.months[0]);
  return (
    <>
      <AppHead title="Ringkasan daerah">{q.kecamatan ? `Kecamatan ${q.kecamatan}` : region}, {span}</AppHead>
      <FilterBar q={q} options={options} />
      <dl className="grid grid-cols-2 gap-x-8 gap-y-7 border-y border-line py-8 lg:grid-cols-4">
        <Figure value={tonOrKg(sum.totalG)} label="dicatat dari setoran" sub={change != null ? <span className="num inline-flex items-center gap-1.5"><Trend className="size-4" aria-hidden />{change >= 0 ? "naik" : "turun"} {share(Math.abs(change))} dari periode sebelumnya</span> : null} />
        <Figure value={tonOrKg(sum.soldG)} label="terjual ke pembeli" sub={sum.totalG ? `${share(sum.soldG / sum.totalG)} dari setoran` : null} />
        <Figure value={tonOrKg(sum.factoryG)} label="sampai di pabrik daur ulang" sub={sum.factoryG > sum.soldG ? "termasuk stok lama dan beli di luar" : `${sum.shipments} resi diterima`} />
        <Figure value={share(sum.scaleShare)} label="ditimbang alat terhubung" sub={<span className="mt-1 flex h-2 max-w-40 gap-0.5 overflow-hidden rounded-full" aria-hidden><span className="bg-brand" style={{ width: share(sum.scaleShare) }} /><span className="flex-1 bg-ghost" /></span>} />
      </dl>

      <Section title="Perlu dilihat" className="pt-12 first:pt-12">
        {todo.length ? (
          <ul className={cn("grid gap-2.5", todo.length === 3 ? "lg:grid-cols-3" : todo.length === 2 ? "lg:grid-cols-2" : "")}>
            {todo.map((t) => <li key={t.href}><Link href={t.href} className="group flex h-full items-center gap-4 rounded-[26px] bg-white p-4 shadow-soft ring-1 ring-line transition-shadow hover:shadow-lift"><span className={`grid size-12 shrink-0 place-items-center rounded-full ${t.tone}`}><t.icon className="size-5.5" aria-hidden /></span><span className="min-w-0 flex-1"><span className="block leading-snug font-semibold">{t.text}</span><span className="block pt-0.5 text-[14.5px] leading-snug text-slate">{t.sub}</span></span><ChevronRight className="size-5 shrink-0 text-slate transition-transform group-hover:translate-x-0.5" aria-hidden /></Link></li>)}
          </ul>
        ) : <p className="flex items-center gap-3 rounded-[26px] bg-mint px-5 py-4 font-semibold text-leaf-deep"><CircleCheck className="size-5.5" aria-hidden />Tidak ada yang perlu ditindaklanjuti</p>}
      </Section>

      <Section title="Setoran per bulan" className="pt-16">{sum.totalG ? <StackedMonths rows={sum.byMonth} months={filter.months} /> : <p className="text-slate">Belum ada setoran pada pilihan ini.</p>}</Section>
      <Section title="Setoran per kecamatan" className="pt-16"><DistrictPick rows={all} q={q} /></Section>
    </>
  );
}

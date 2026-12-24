import type { Metadata } from "next";
import { Scale } from "lucide-react";
import { AppHead, Figure, Section } from "@/components/app/app-head";
import { GapStrip } from "@/components/charts/gap-strip";
import { FilterBar } from "@/components/region/filter-bar";
import { FlagList } from "@/components/region/flag-list";
import { Empty } from "@/components/ui/bits";
import { gapText, share } from "@/lib/format";
import { gapReport } from "@/lib/region";
import { regionPage } from "@/lib/region-access";

export const metadata: Metadata = { title: "Selisih dan peringatan" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { q, filter, options } = await regionPage(searchParams);
  const g = await gapReport(filter);
  const resi = new Set(g.points.map((p) => p.resi)).size, bad = new Set(g.points.filter((p) => p.flagged).map((p) => p.resi)).size;
  const sorted = g.points.map((p) => Math.abs(p.gapBp)).sort((a, b) => a - b);
  return (
    <>
      <AppHead title="Selisih dan peringatan">Berat kirim dibandingkan dengan berat terima</AppHead>
      <FilterBar q={q} options={options} />
      <dl className="grid grid-cols-2 gap-x-8 gap-y-7 border-y border-line py-8 lg:grid-cols-4">
        <Figure value={resi} label="resi diterima" />
        <Figure value={resi ? share((resi - bad) / resi) : "–"} label="dalam batas wajar" />
        <Figure value={sorted.length ? gapText(sorted[Math.floor(sorted.length / 2)]).replace("+", "") : "–"} label="selisih yang biasa terjadi" sub="nilai tengah semua resi" />
        <Figure value={g.flags.filter((f) => f.status !== "SELESAI").length} label="peringatan belum selesai" />
      </dl>
      <Section title="Sebaran selisih per jenis" className="pt-12 first:pt-12">{g.points.length ? <GapStrip points={g.points} tolerance={g.tolerance} /> : <Empty icon={Scale} title="Belum ada resi yang diterima pada pilihan ini" />}</Section>
      <Section title="Peringatan" className="pt-16"><FlagList flags={g.flags} /></Section>
    </>
  );
}

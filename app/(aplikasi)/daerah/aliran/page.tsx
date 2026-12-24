import type { Metadata } from "next";
import { Waypoints } from "lucide-react";
import { AppHead, Figure, Section } from "@/components/app/app-head";
import { FlowSankey, type FlowLink, type FlowNode } from "@/components/charts/flow-sankey";
import { PriceTrend } from "@/components/charts/price-trend";
import { FilterBar } from "@/components/region/filter-bar";
import { Empty } from "@/components/ui/bits";
import { rpShort, share, tonOrKg } from "@/lib/format";
import { UNIT_TYPE_LABEL } from "@/lib/labels";
import { demand, flows, outsideBought } from "@/lib/region";
import { regionPage } from "@/lib/region-access";

export const metadata: Metadata = { title: "Aliran material" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { q, filter, options } = await regionPage(searchParams);
  const [f, d, out] = await Promise.all([flows(filter), demand(filter), outsideBought(filter)]);
  const type = new Map(f.units.map((u) => [u.id, u.type]));
  const pair = new Map<string, FlowLink>();
  for (const l of f.links) {
    const k = `${l.from}|${l.to}`, x = pair.get(k) ?? { from: l.from, to: l.to, grams: 0, shipments: 0 };
    x.grams += l.grams; x.shipments += l.shipments;
    pair.set(k, x);
  }
  for (const o of out) if (type.has(o.unit)) { const k = `luar|${o.unit}`, x = pair.get(k) ?? { from: "luar", to: o.unit, grams: 0, shipments: 0 }; x.grams += o.grams; pair.set(k, x); }
  const links = [...pair.values()];
  const nodes: FlowNode[] = [
    ...f.units.map((u) => ({ id: u.id, name: u.name, sub: `${UNIT_TYPE_LABEL[u.type]}, ${u.district}`, col: (u.type === "RECYCLER" ? 2 : u.type === "PENGEPUL" ? 1 : 0) as 0 | 1 | 2 })),
    ...(links.some((l) => l.from === "luar") ? [{ id: "luar", name: "Dibeli di luar", sub: "Asal dicatat pengepul", col: 0 as const }] : []),
  ];
  const first = f.links.filter((l) => type.get(l.from) !== "PENGEPUL"), sold = first.reduce((a, l) => a + l.grams, 0);
  const direct = first.filter((l) => type.get(l.to) === "RECYCLER").reduce((a, l) => a + l.grams, 0);
  const factory = f.links.filter((l) => type.get(l.to) === "RECYCLER").reduce((a, l) => a + l.grams, 0);
  return (
    <>
      <AppHead title="Aliran material">Dari pemasok, ke pengepul, sampai pabrik daur ulang</AppHead>
      <FilterBar q={q} options={options} />
      {links.length ? (
        <>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-7 border-y border-line py-8 lg:grid-cols-4">
            <Figure value={tonOrKg(sold)} label="keluar dari pemasok" />
            <Figure value={share(sold ? direct / sold : 0)} label="langsung ke pabrik" sub={`sisanya lewat ${f.units.filter((u) => u.type === "PENGEPUL").length} pengepul`} />
            <Figure value={tonOrKg(factory)} label="sampai di pabrik" sub={factory > sold ? "termasuk stok lama dan beli di luar" : null} />
            <Figure value={rpShort(first.reduce((a, l) => a + l.valueRp, 0))} label="nilai jual pemasok" />
          </dl>
          <Section title="Siapa mengirim ke mana" className="pt-12 first:pt-12"><FlowSankey nodes={nodes} links={links} /></Section>
        </>
      ) : <Empty icon={Waypoints} title="Belum ada kiriman pada pilihan ini" />}
      {d.length ? <Section title="Permintaan dan harga" className="pt-16"><PriceTrend months={filter.months} demand={d} /></Section> : null}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Download, Footprints } from "lucide-react";
import { AppHead, Figure, Section } from "@/components/app/app-head";
import { TabNav } from "@/components/app/tab-nav";
import { OriginMap } from "@/components/charts/origin-map";
import { Empty, MaterialImage, Tag } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { dateOnly, gapText, kg, share, tonOrKg } from "@/lib/format";
import { material, materialBySlug, MATERIALS } from "@/lib/materials";
import { originReport } from "@/lib/origins";
import { pageUnit } from "@/lib/page-user";
import { reportMonths } from "@/lib/unit-report";

export const metadata: Metadata = { title: "Asal material" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bulan?: string; jenis?: string }> }) {
  const { unit } = await pageUnit("PENGEPUL", "RECYCLER");
  const q = await searchParams;
  const period = q.bulan === "1" || q.bulan === "6" ? q.bulan : "3";
  const m = materialBySlug(q.jenis);
  const r = await originReport(unit.id, reportMonths(period), m?.code);
  const link = (p: { bulan?: string; jenis?: string | null }) => { const jenis = p.jenis === undefined ? m?.slug : p.jenis; return `/beli/asal?bulan=${p.bulan ?? period}${jenis ? `&jenis=${jenis}` : ""}`; };
  return (
    <>
      <AppHead title="Asal material" action={<ButtonLink href={`/api/v1/asal?bulan=${period}${m ? `&jenis=${m.slug}` : ""}`} variant="gelap" icon={Download} download>Unduh bukti CSV</ButtonLink>} />
      <div className="flex flex-wrap items-center gap-3 pb-8">
        <TabNav label="Periode" current={period} items={[{ key: "1", href: link({ bulan: "1" }), label: "Bulan ini" }, { key: "3", href: link({ bulan: "3" }), label: "3 bulan" }, { key: "6", href: link({ bulan: "6" }), label: "6 bulan" }]} />
        <nav aria-label="Jenis" className="tanpa-bilah -mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
          <ul className="flex gap-1.5">
            <li><Link href={link({ jenis: null })} aria-current={!m ? "page" : undefined} className={cn("flex h-13 items-center rounded-full px-5 text-[15px] font-semibold", !m ? "bg-ink text-white" : "bg-mist hover:bg-ghost")}>Semua</Link></li>
            {MATERIALS.map((x) => <li key={x.code}><Link href={link({ jenis: x.slug })} aria-label={x.name} title={x.name} aria-current={m?.code === x.code ? "page" : undefined} className={cn("grid h-13 w-16 place-items-center rounded-full p-1.5", m?.code === x.code ? "bg-lime ring-2 ring-lime-deep ring-inset" : "bg-mist hover:bg-ghost")}><MaterialImage code={x.code} sizes="60px" /></Link></li>)}
          </ul>
        </nav>
      </div>
      {!r.receipts.length ? <Empty icon={Footprints} title="Belum ada barang diterima" action={<ButtonLink href="/beli">Cari stok</ButtonLink>}>Asalnya muncul di sini setelah Anda memindai resi terima.</Empty> : (
        <>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-7 border-y border-line py-8 lg:grid-cols-4">
            <Figure value={tonOrKg(r.totalG)} label={m ? `${m.short} diterima` : "diterima"} />
            <Figure value={share(r.tracedShare)} label="terlacak sampai asalnya" />
            <Figure value={r.unitCount} label="lembaga asal" />
            <Figure value={share(r.scaleShare)} label="dari timbangan terhubung" />
          </dl>
          <div className="pt-10"><OriginMap origins={r.origins} totalG={r.totalG} to={{ lat: unit.lat, lng: unit.lng, label: unit.name }} /></div>
          <Section title="Resi yang diterima" className="pt-16">
            <ul className="border-t border-line">
              {r.receipts.slice(0, 20).map((x) => (
                <li key={x.code} className="border-b border-line">
                  <Link href={`/lacak/${x.code}`} className="group -mx-3 grid grid-cols-[72px_minmax(0,1fr)_auto_20px] items-center gap-x-4 gap-y-1 rounded-[24px] px-3 py-3.5 transition-colors hover:bg-mist md:grid-cols-[84px_minmax(0,1.3fr)_minmax(0,1fr)_110px_72px_20px]">
                    <span className="h-13"><MaterialImage code={x.items[0].code} sizes="84px" /></span>
                    <span className="min-w-0"><span className="block truncate font-semibold">{x.seller.name}</span><span className="num block truncate text-[14.5px] text-slate">{x.code}<span className="max-sm:hidden">, {dateOnly(x.at)}</span></span></span>
                    <span className="hidden truncate text-[15px] text-slate md:block">{x.origins > 1 ? `Dari ${x.origins} lembaga asal` : "Langsung dari asalnya"}</span>
                    <b className="num text-right text-[17px]">{kg(x.items.reduce((a, i) => a + i.grams, 0), 0)} kg</b>
                    <span className="hidden justify-end md:flex">{(() => { const w = [...x.items].sort((a, b) => Math.abs(b.gapBp ?? 0) - Math.abs(a.gapBp ?? 0))[0]; return <Tag tone={w.flagged ? "merah" : "hijau"} title={`Selisih ${material(w.code).short}`}>{gapText(w.gapBp ?? 0)}</Tag>; })()}</span>
                    <ChevronRight className="size-5 text-slate transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            {r.receipts.length > 20 ? <p className="pt-4 text-[15px] text-slate">20 dari {r.receipts.length} resi. Semuanya ada di berkas CSV.</p> : null}
          </Section>
        </>
      )}
    </>
  );
}

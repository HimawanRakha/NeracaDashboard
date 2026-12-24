import { ClipboardList, Download, Repeat2, Scale } from "lucide-react";
import { AppHead, Figure, Section } from "@/components/app/app-head";
import { TabNav } from "@/components/app/tab-nav";
import { Sparkline } from "@/components/charts/sparkline";
import { StackedMonths } from "@/components/charts/stacked-months";
import { Empty, MaterialImage } from "@/components/ui/bits";
import { UNIT_ICON } from "@/components/site/trace-journey";
import { rpShort, rupiah, share, tonOrKg } from "@/lib/format";
import { UNIT_TYPE_LABEL } from "@/lib/labels";
import { material } from "@/lib/materials";
import type { UnitReport } from "@/lib/unit-report";

const PERIODS = [["1", "Bulan ini"], ["3", "3 bulan"], ["6", "6 bulan"]] as const;

export function ReportView({ r, period, path, title = "Laporan" }: { r: UnitReport; period: string; path: string; title?: string }) {
  const files = [{ key: "setoran", label: "Barang masuk", icon: Scale }, { key: "penjualan", label: "Penjualan", icon: ClipboardList }, { key: "stok", label: "Pergerakan stok", icon: Repeat2 }];
  return (
    <>
      <AppHead title={title} action={<TabNav label="Periode" current={period} items={PERIODS.map(([k, l]) => ({ key: k, href: `${path}?bulan=${k}`, label: l }))} />} />
      <dl className="grid grid-cols-2 gap-x-8 gap-y-7 border-b border-line pb-10 lg:grid-cols-4">
        <Figure value={tonOrKg(r.inG)} label="barang masuk" sub={r.inG ? `${share(r.scaleShare)} dari timbangan terhubung` : null} />
        <Figure value={tonOrKg(r.soldG)} label="terjual" />
        <Figure value={rpShort(r.revenueRp)} label="nilai penjualan" />
        <Figure value={rpShort(r.paidRp)} label="dibayar untuk barang masuk" />
      </dl>
      <Section title="Barang masuk per jenis" className="pt-10 first:pt-10">{r.inG ? <StackedMonths rows={r.byMonth} months={r.months} /> : <p className="text-slate">Belum ada barang masuk pada periode ini.</p>}</Section>
      <Section title="Penjualan per jenis" className="pt-16">
        {r.materials.length ? (
          <ul className="border-t border-line">
            {r.materials.map((m) => (
              <li key={m.code} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 border-b border-line py-4 md:grid-cols-[88px_minmax(0,1.4fr)_minmax(0,1fr)_170px_120px]">
                <span className="h-14 md:h-16"><MaterialImage code={m.code} sizes="96px" /></span>
                <span className="min-w-0"><span className="block font-semibold">{material(m.code).name}</span><span className="num block text-[14.5px] text-slate md:hidden">{tonOrKg(m.soldG)} terjual</span></span>
                <span className="num hidden md:block"><b className="block text-[18px] tracking-[-0.03em]">{tonOrKg(m.soldG)}</b><span className="text-[14.5px] text-slate">dari {tonOrKg(m.inG)} masuk</span></span>
                <span className="hidden items-center gap-3 md:flex">{m.prices.length > 1 ? <><Sparkline values={m.prices} label={`Harga ${material(m.code).short} per bulan`} w={80} className="w-20" /><span className="num text-[14.5px] text-slate">{rupiah(m.prices[m.prices.length - 1])}</span></> : null}</span>
                <span className="num text-right text-[17px] font-bold">{rpShort(m.rp)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty icon={ClipboardList} title="Belum ada penjualan" />}
        {r.materials.some((m) => m.prices.length > 1) ? <p className="pt-3 text-[14px] text-slate max-md:hidden">Garis kecil: harga jual rata-rata 6 bulan terakhir.</p> : null}
      </Section>
      <div className="grid gap-x-14 lg:grid-cols-2">
        <Section title="Pembeli terbesar" className="pt-16 first:pt-16">
          <ul className="border-t border-line">{r.buyers.map((b) => { const Icon = UNIT_ICON[b.type]; return <li key={b.code} className="flex min-h-18 items-center gap-4 border-b border-line py-3"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white"><Icon className="size-5" aria-hidden /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{b.name}</span><span className="num block text-[14.5px] text-slate">{UNIT_TYPE_LABEL[b.type]}, {b.n} pesanan</span></span><b className="num">{rpShort(b.rp)}</b></li>; })}</ul>
          {r.buyers.length ? null : <p className="pt-3 text-slate">Belum ada pembeli pada periode ini.</p>}
        </Section>
        <Section title="Unduh untuk pembukuan" className="pt-16 first:pt-16">
          <ul className="flex flex-col gap-2">{files.map((f) => <li key={f.key}><a href={`/api/v1/laporan/${f.key}?bulan=${period}`} download className="group flex min-h-17 items-center gap-4 rounded-[24px] bg-mist px-4 py-3 transition-colors hover:bg-ghost"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-leaf"><f.icon className="size-5" aria-hidden /></span><span className="flex-1 font-semibold">{f.label}</span><span className="text-[14px] text-slate">CSV</span><Download className="size-5 transition-transform group-hover:translate-y-0.5" aria-hidden /></a></li>)}</ul>
          <p className="pt-3 text-[14px] text-slate">Nama nasabah tidak ikut di dalam berkas.</p>
        </Section>
      </div>
    </>
  );
}

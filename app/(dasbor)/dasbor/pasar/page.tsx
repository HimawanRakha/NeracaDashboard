import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Section, Notice } from "@/components/ui/misc";
import { BuyerBars, CameraBars, DeltaHistogram, OrderFunnel, PriceGrid, SoldChart, StockBars } from "@/components/charts/market-charts";
import { marketStats } from "@/lib/market/stats";
import { hours, kg, rpShort, rupiah, tonOrKg, UNIT_TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Pasar" };
export const dynamic = "force-dynamic";

const RANGES = [4, 8, 12];

function changeText(pct: number | null, weeks: number) {
  if (pct === null) return null;
  if (Math.abs(pct) < 1) return `sama dengan ${weeks} minggu sebelumnya`;
  return `${pct > 0 ? "naik" : "turun"} ${Math.abs(pct).toLocaleString("id-ID", { maximumFractionDigits: 0 })}% dari ${weeks} minggu sebelumnya`;
}

function InlineBar({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div className="flex items-center justify-end gap-2.5">
      <span className="num whitespace-nowrap">{label}</span>
      <span className="hidden h-[10px] w-[72px] shrink-0 md:block" aria-hidden="true">
        <span className="block h-full rounded-r-[3px] bg-ink" style={{ width: `${max ? Math.max(value ? 4 : 0, (value / max) * 100) : 0}%` }} />
      </span>
    </div>
  );
}

export default async function PasarDasbor({ searchParams }: { searchParams: Promise<{ weeks?: string }> }) {
  const sp = await searchParams;
  const weeks = RANGES.includes(Number(sp.weeks)) ? Number(sp.weeks) : 8;
  const s = await marketStats(weeks);
  const k = s.kpi;

  const facts = [
    { label: "Nilai transaksi", value: rpShort(k.valueRp), sub: changeText(k.valueChange, weeks) ?? `${k.ordersDone} pesanan selesai` },
    { label: "Berat terjual", value: tonOrKg(k.soldG), sub: changeText(k.soldChange, weeks) ?? `${k.weighed} karung ditimbang ulang` },
    { label: "Stok di toko sekarang", value: tonOrKg(k.stockG), sub: `${k.stockCount} karung, nilai ${rpShort(k.stockRp)}` },
    { label: "Timbang ulang sesuai", value: k.okPct === null ? "–" : `${k.okPct}%`, sub: k.medianDeltaPct === null ? "belum ada timbang ulang" : `umumnya selisih ${k.medianDeltaPct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` },
    { label: "Waktu konfirmasi toko", value: hours(k.confirmMedianH), sub: "umumnya, sejak pembeli memesan" },
    { label: "Jenis dicek kamera", value: k.cameraPct === null ? "–" : `${k.cameraPct}%`, sub: `dari ${k.listedCount} barang dipasang` },
  ];
  const maxStock = Math.max(0, ...s.stores.map((r) => r.stockG));
  const maxSold = Math.max(0, ...s.stores.map((r) => r.soldG));

  return (
    <>
      <PageHeader
        title="Pasar"
        lede={`Jual beli di peta pasar, ${s.rangeLabel}. Berat terjual diambil dari timbang ulang di kasir, bukan dari berat saat dipasang. Toko uji tidak dihitung.`}
        actions={
          <nav aria-label="Rentang waktu" className="flex rounded-pill bg-concrete p-1">
            {RANGES.map((w) => (
              <Link key={w} href={`/dasbor/pasar?weeks=${w}`} aria-current={w === weeks ? "true" : undefined} className={cn("rounded-pill px-3.5 py-1.5 text-sm", w === weeks ? "bg-ink text-paper" : "text-graphite hover:text-ink")}>
                {w} mgg
              </Link>
            ))}
          </nav>
        }
      />

      <dl className="grid grid-cols-2 gap-px border-y border-line bg-line md:grid-cols-3 xl:grid-cols-6">
        {facts.map((f) => (
          <div key={f.label} className="flex flex-col gap-1 bg-paper px-4 py-5 md:px-5">
            <dt className="text-[13px] text-graphite">{f.label}</dt>
            <dd className="text-[26px] leading-tight font-semibold">{f.value}</dd>
            <dd className="text-[13px] text-graphite">{f.sub}</dd>
          </div>
        ))}
      </dl>

      <Section title="Terjual per minggu" description="Berat dan nilai barang yang selesai diambil pembeli, menurut jenisnya. Nilai memakai harga yang dikunci saat pembeli memesan.">
        <SoldChart weekly={s.weekly} />
      </Section>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section title="Harga per kg" description="Harga rata-rata barang yang dipasang tiap minggu, disetarakan ke mutu Cukup bersih supaya campuran mutu tidak terbaca sebagai naik turun harga.">
          <PriceGrid prices={s.prices} />
        </Section>
        <Section title="Stok di toko sekarang" description="Barang yang masih dijual di semua toko, siap dipesan.">
          <StockBars rows={s.stockByCat} />
        </Section>
      </div>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section title="Timbang ulang di kasir" description={`Selisih berat saat diambil dibanding saat dipasang. Batas toleransinya ${s.tolerance.min.toLocaleString("id-ID")}–${s.tolerance.max.toLocaleString("id-ID")}% tergantung jenis; karung biasanya sedikit lebih ringan karena mengering.`}>
          <DeltaHistogram bins={s.bins} />
        </Section>
        <Section title="Perjalanan pesanan" description="Pesanan yang dibuat dalam rentang ini, dari dipesan sampai diambil.">
          <OrderFunnel f={s.funnel} confirmH={k.confirmMedianH} />
        </Section>
      </div>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section title="Pembeli" description="Berat yang dibeli tiap pengepul dan recycler, menurut jenis.">
          <BuyerBars buyers={s.buyers} />
        </Section>
        <Section title="Cek kamera per jenis" description="Barang yang jenisnya dikenali kamera dengan yakin dan cocok dengan pilihan operator. Sisanya dipilih operator sendiri dan tetap bisa dibeli.">
          <div className="flex flex-col gap-4">
            <CameraBars rows={s.camera} />
            {k.cameraSample > 0 ? (
              <Notice tone="info" title="Skor kamera di data contoh">
                {k.cameraSample === k.listedCount ? "Semua" : `${k.cameraSample} dari ${k.listedCount}`} barang di grafik ini memakai skor kamera ilustrasi karena model kamera belum dipasang. Angkanya akan berasal dari kamera sungguhan setelah model aktif.
              </Notice>
            ) : null}
          </div>
        </Section>
      </div>

      <Section title="Toko" description="Diurutkan dari yang paling banyak terjual. Timbang sesuai adalah bagian karung yang beratnya masih dalam batas toleransi saat diambil.">
        <div className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
          <table className="w-full min-w-[860px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2.5 pr-4 font-normal">Toko</th>
                <th className="py-2.5 pr-4 text-right font-normal">Stok sekarang</th>
                <th className="py-2.5 pr-4 text-right font-normal">Terjual</th>
                <th className="py-2.5 pr-4 text-right font-normal">Nilai</th>
                <th className="py-2.5 pr-4 text-right font-normal">Pesanan</th>
                <th className="py-2.5 pr-4 text-right font-normal">Timbang sesuai</th>
                <th className="py-2.5 text-right font-normal">Konfirmasi</th>
              </tr>
            </thead>
            <tbody>
              {s.stores.map((r) => (
                <tr key={r.code} className="border-b border-line">
                  <td className="py-3 pr-4">
                    <Link href={`/toko/${r.code}`} className="font-medium underline-offset-4 hover:underline">
                      {r.name}
                    </Link>
                    <span className="block text-[13px] text-graphite">{UNIT_TYPE_LABEL[r.type] ?? r.type}</span>
                  </td>
                  <td className="py-3 pr-4">
                    <InlineBar value={r.stockG} max={maxStock} label={`${kg(r.stockG, 0)} kg`} />
                  </td>
                  <td className="py-3 pr-4">
                    <InlineBar value={r.soldG} max={maxSold} label={`${kg(r.soldG, 0)} kg`} />
                  </td>
                  <td className="num py-3 pr-4 text-right">{r.soldRp ? rupiah(r.soldRp) : "–"}</td>
                  <td className="num py-3 pr-4 text-right">{r.orders || "–"}</td>
                  <td className="num py-3 pr-4 text-right">{r.okPct === null ? "–" : `${r.okPct}%`}</td>
                  <td className="num py-3 text-right whitespace-nowrap">{hours(r.confirmH)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

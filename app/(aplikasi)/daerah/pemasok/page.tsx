import type { Metadata } from "next";
import { AppHead, Figure } from "@/components/app/app-head";
import { FilterBar } from "@/components/region/filter-bar";
import { SupplierBoard } from "@/components/region/supplier-board";
import { share, tonOrKg } from "@/lib/format";
import { suppliersNow } from "@/lib/region";
import { regionPage } from "@/lib/region-access";

export const metadata: Metadata = { title: "Pemasok dan stok" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { q, raw, filter, options } = await regionPage(searchParams);
  const rows = (await suppliersNow(filter)).filter((s) => s.status !== "DITOLAK").map((s) => {
    const stocks = s.stocks.filter((x) => !filter.materialCode || x.code === filter.materialCode);
    return { ...s, stocks, stockG: stocks.reduce((a, x) => a + x.grams, 0) };
  });
  const own = rows.filter((s) => s.type !== "PENGEPUL");
  const stock = own.reduce((a, s) => a + s.stockG, 0);
  const checked = own.flatMap((s) => s.stocks).filter((x) => x.tier).reduce((a, x) => a + x.grams, 0);
  const sort = raw.urut === "diam" || raw.urut === "timbangan" ? raw.urut : "stok";
  return (
    <>
      <AppHead title="Pemasok dan stok">Keadaan saat ini, langsung dari catatan pemasok</AppHead>
      <FilterBar q={q} options={options} hidePeriod />
      <dl className="mb-10 grid grid-cols-2 gap-x-8 gap-y-7 border-y border-line py-8 lg:grid-cols-4">
        <Figure value={own.filter((s) => s.status === "AKTIF").length} label="bank sampah dan TPS3R aktif" />
        <Figure value={tonOrKg(stock)} label="stok di pemasok" sub={`${tonOrKg(rows.filter((s) => s.type === "PENGEPUL").reduce((a, s) => a + s.stockG, 0))} lagi di pengepul`} />
        <Figure value={share(stock ? checked / stock : 0)} label="stok yang mutunya sudah dinilai" />
        <Figure value={own.filter((s) => s.stations).length} label="punya timbangan terhubung" sub={`dari ${own.length} lembaga`} />
      </dl>
      <SupplierBoard rows={rows} initialSort={sort} />
    </>
  );
}

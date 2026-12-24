import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { StockBoardList } from "@/components/seller/stock-board";
import { tonOrKg } from "@/lib/format";
import { stockBoard } from "@/lib/opname";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Stok dan kualitas" };

export default async function Page() {
  const { unit } = await pageUnit("PEMASOK");
  const b = await stockBoard(unit.id);
  return (
    <>
      <AppHead title="Stok">{tonOrKg(b.items.reduce((a, s) => a + s.stockG, 0))} di gudang</AppHead>
      <StockBoardList items={b.items} base="/kelola" />
    </>
  );
}

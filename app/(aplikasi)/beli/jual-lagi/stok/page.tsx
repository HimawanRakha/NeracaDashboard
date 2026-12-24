import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { StockBoardList } from "@/components/seller/stock-board";
import { tonOrKg } from "@/lib/format";
import { stockBoard } from "@/lib/opname";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Jual lagi" };

export default async function Page() {
  const { unit } = await pageUnit("PENGEPUL");
  const b = await stockBoard(unit.id);
  return (
    <>
      <AppHead title="Stok saya">{tonOrKg(b.items.reduce((a, s) => a + s.stockG, 0))} siap dijual lagi, asalnya tetap terlacak</AppHead>
      <StockBoardList items={b.items} base="/beli/jual-lagi" />
    </>
  );
}

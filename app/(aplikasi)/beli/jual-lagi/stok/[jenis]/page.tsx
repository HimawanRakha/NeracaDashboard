import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StockDetailView } from "@/components/seller/stock-detail-view";
import { materialBySlug } from "@/lib/materials";
import { pageUnit } from "@/lib/page-user";
import { stockDetail } from "@/lib/stock-detail";

type P = { params: Promise<{ jenis: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: materialBySlug((await params).jenis)?.name ?? "Stok" }; }

export default async function Page({ params }: P) {
  const { unit } = await pageUnit("PENGEPUL");
  const m = materialBySlug((await params).jenis);
  if (!m) notFound();
  return <StockDetailView d={await stockDetail(unit.id, m.code)} code={m.code} base="/beli/jual-lagi" showBuy={false} />;
}

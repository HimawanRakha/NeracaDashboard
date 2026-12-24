import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { MarketBrowser } from "@/components/market/market-browser";
import { prisma } from "@/lib/db";
import { material } from "@/lib/materials";
import { pageUnit } from "@/lib/page-user";
import { publicOffers } from "@/lib/showcase";
import { viewerOf } from "@/lib/viewer";

export const metadata: Metadata = { title: "Cari stok" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user, unit } = await pageUnit("PENGEPUL", "RECYCLER");
  const [q, offers, viewer, usual] = await Promise.all([searchParams, publicOffers(), viewerOf(user), prisma.orderItem.groupBy({ by: ["materialCode"], where: { order: { buyerId: unit.id } }, _sum: { weightG: true }, orderBy: { _sum: { weightG: "desc" } }, take: 1 })]);
  // Dibuka langsung pada jenis yang paling sering dibeli lembaga ini.
  const jenis = q.jenis ?? (usual[0] ? material(usual[0].materialCode).slug : undefined);
  return <><AppHead title="Cari stok" className="pb-5" /><MarketBrowser offers={offers} viewer={viewer} initial={{ jenis, dekat: q.dekat, urut: q.urut }} recommendHref="/beli/rekomendasi" /></>;
}

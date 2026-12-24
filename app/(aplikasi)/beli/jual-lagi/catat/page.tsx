import type { Metadata } from "next";
import { AppHead, Section } from "@/components/app/app-head";
import { DepositDesk } from "@/components/seller/deposit-desk";
import { RecentDeposits } from "@/components/seller/recent-deposits";
import { prisma } from "@/lib/db";
import { recentDeposits } from "@/lib/deposits";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Catat beli dari luar" };

export default async function Page() {
  const { unit } = await pageUnit("PENGEPUL");
  const [stocks, recent, labels] = await Promise.all([
    prisma.stock.findMany({ where: { unitId: unit.id }, select: { materialCode: true, buyPriceRp: true } }),
    recentDeposits(unit.id, 8),
    prisma.deposit.findMany({ where: { unitId: unit.id, source: "BELI_LUAR", sourceLabel: { not: null } }, distinct: ["sourceLabel"], select: { sourceLabel: true }, take: 12 }),
  ]);
  return (
    <>
      <AppHead title="Beli dari luar">Barang yang dibeli di luar CycleSale dicatat dengan asalnya</AppHead>
      <DepositDesk unitType="PENGEPUL" prices={Object.fromEntries(stocks.map((s) => [s.materialCode, s.buyPriceRp]))} labels={labels.map((l) => l.sourceLabel!)} />
      {recent.length ? <Section title="Catatan terakhir" className="pt-16 first:pt-16"><RecentDeposits items={recent} /></Section> : null}
    </>
  );
}

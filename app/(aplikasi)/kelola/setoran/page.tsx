import type { Metadata } from "next";
import { FileUp } from "lucide-react";
import { AppHead, Section } from "@/components/app/app-head";
import { DepositDesk } from "@/components/seller/deposit-desk";
import { RecentDeposits } from "@/components/seller/recent-deposits";
import { ButtonLink } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { recentDeposits } from "@/lib/deposits";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Meja setoran" };

export default async function Page() {
  const { unit } = await pageUnit("PEMASOK");
  const [stocks, recent] = await Promise.all([prisma.stock.findMany({ where: { unitId: unit.id }, select: { materialCode: true, buyPriceRp: true } }), recentDeposits(unit.id, 8)]);
  return (
    <>
      <AppHead title="Meja setoran" action={<ButtonLink href="/kelola/setoran/impor" variant="halus" icon={FileUp}>Impor</ButtonLink>} />
      <DepositDesk unitType={unit.type} prices={Object.fromEntries(stocks.map((s) => [s.materialCode, s.buyPriceRp]))} />
      {recent.length ? <Section title="Setoran terakhir" className="pt-16 first:pt-16"><RecentDeposits items={recent} /></Section> : null}
    </>
  );
}

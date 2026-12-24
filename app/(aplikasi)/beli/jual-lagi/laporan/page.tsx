import type { Metadata } from "next";
import { ReportView } from "@/components/seller/report-view";
import { pageUnit } from "@/lib/page-user";
import { reportMonths, unitReport } from "@/lib/unit-report";

export const metadata: Metadata = { title: "Laporan penjualan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const { unit } = await pageUnit("PENGEPUL");
  const raw = (await searchParams).bulan;
  const period = raw === "1" || raw === "6" ? raw : "3";
  return <ReportView r={await unitReport(unit.id, reportMonths(period))} period={period} path="/beli/jual-lagi/laporan" title="Laporan penjualan" />;
}

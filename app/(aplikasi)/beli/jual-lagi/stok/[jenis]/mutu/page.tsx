import type { Metadata } from "next";
import { QualityPage } from "@/components/quality/quality-page";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Foto sampel" };

export default async function Page({ params }: { params: Promise<{ jenis: string }> }) {
  const { unit } = await pageUnit("PENGEPUL");
  return <QualityPage unitId={unit.id} slug={(await params).jenis} base="/beli/jual-lagi" />;
}

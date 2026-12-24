import type { Metadata } from "next";
import { Download } from "lucide-react";
import { TestCenter, TestHistory } from "@/components/admin/test-center";
import { AppHead, Section } from "@/components/app/app-head";
import { ButtonLink } from "@/components/ui/button";
import { listStations } from "@/lib/stations";
import { testOverview } from "@/lib/testing";

export const metadata: Metadata = { title: "Pusat uji" };

export default async function Page() {
  const [runs, stations] = await Promise.all([testOverview(), listStations()]);
  return (
    <>
      <AppHead title="Pusat uji" action={<ButtonLink href="/api/v1/ekspor/uji" variant="halus" icon={Download} download>CSV</ButtonLink>}>Lima uji yang bisa diulang kapan saja</AppHead>
      <TestCenter runs={runs} stations={stations.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, unit: s.unit.name }))} />
      {runs.length ? <Section title="Riwayat uji" className="pt-16"><TestHistory runs={runs} /></Section> : null}
    </>
  );
}

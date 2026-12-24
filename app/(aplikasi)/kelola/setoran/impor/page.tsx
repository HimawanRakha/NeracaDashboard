import type { Metadata } from "next";
import { AppHead, Section } from "@/components/app/app-head";
import { ImportDesk } from "@/components/seller/import-desk";
import { ImportHistory } from "@/components/seller/import-history";
import { recentImports } from "@/lib/import/save";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Impor setoran" };

export default async function Page() {
  const { unit } = await pageUnit("PEMASOK");
  const items = await recentImports(unit.id);
  return (
    <>
      <AppHead title="Impor setoran" back={{ href: "/kelola/setoran", label: "Meja setoran" }}>Catatan dari aplikasi lain langsung jadi stok.</AppHead>
      <ImportDesk />
      {items.length ? <Section title="Riwayat impor" className="pt-16 first:pt-16"><ImportHistory items={items} /></Section> : null}
    </>
  );
}

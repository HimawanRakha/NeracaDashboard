import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { ShipmentDesk } from "@/components/ship/shipment-desk";
import { pageUnit } from "@/lib/page-user";
import { pendingShipments } from "@/lib/shipments";

export const metadata: Metadata = { title: "Pindai resi kirim" };

export default async function Page({ searchParams }: { searchParams: Promise<{ resi?: string }> }) {
  const { unit } = await pageUnit("PENGEPUL");
  const resi = (await searchParams).resi ?? null;
  return <><AppHead title="Kirim barang" /><ShipmentDesk key={resi} mode="kirim" pending={await pendingShipments(unit.id, "kirim")} initial={resi} /></>;
}

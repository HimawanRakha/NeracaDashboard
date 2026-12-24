import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { ShipmentDesk } from "@/components/ship/shipment-desk";
import { pageUnit } from "@/lib/page-user";
import { pendingShipments } from "@/lib/shipments";

export const metadata: Metadata = { title: "Pindai resi terima" };

export default async function Page({ searchParams }: { searchParams: Promise<{ resi?: string }> }) {
  const { unit } = await pageUnit("PENGEPUL", "RECYCLER");
  const resi = (await searchParams).resi ?? null;
  return <><AppHead title="Terima barang" /><ShipmentDesk key={resi} mode="terima" pending={await pendingShipments(unit.id, "terima")} initial={resi} /></>;
}

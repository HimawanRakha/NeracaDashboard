import type { Metadata } from "next";
import { StationBoard } from "@/components/admin/station-board";
import { AppHead, Figure } from "@/components/app/app-head";
import { prisma } from "@/lib/db";
import { listStations } from "@/lib/stations";

export const metadata: Metadata = { title: "Timbangan" };

export default async function Page() {
  const [rows, units] = await Promise.all([listStations(), prisma.unit.findMany({ where: { type: { not: "PEMERINTAH" }, status: { not: "DITOLAK" } }, select: { id: true, name: true }, orderBy: { name: "asc" } })]);
  return (
    <>
      <AppHead title="Timbangan">Alat yang mengirim angka langsung ke CycleSale</AppHead>
      <dl className="mb-8 grid grid-cols-2 gap-x-8 gap-y-7 border-y border-line py-8 lg:grid-cols-4">
        <Figure value={rows.filter((s) => s.active).length} label="timbangan aktif" />
        <Figure value={rows.filter((s) => s.online).length} label="tersambung sekarang" />
        <Figure value={rows.filter((s) => s.hasMoisture).length} label="punya sensor kadar air" />
        <Figure value={rows.filter((s) => s.calibratedAt).length} label="sudah dikalibrasi" />
      </dl>
      <StationBoard rows={rows} units={units} />
    </>
  );
}

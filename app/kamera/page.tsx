import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PhoneCamera } from "./phone-camera";

export const metadata: Metadata = { title: "Kamera timbangan" };
export const dynamic = "force-dynamic";

/** HP sebagai kamera timbangan: dibuka dari QR di layar kasir (/kamera?station=TPS-01). */
export default async function KameraPage({ searchParams }: { searchParams: Promise<{ station?: string }> }) {
  const { station } = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(`/kamera${station ? `?station=${station}` : ""}`)}`);
  const where = user.role === "OPERATOR" ? { unitId: user.unitId ?? "-" } : {};
  const stations = await prisma.station.findMany({ where, select: { id: true, unit: { select: { name: true } } }, orderBy: { id: "asc" } });
  const options = stations.map((s) => ({ id: s.id, unitName: s.unit.name }));
  const initial = options.find((s) => s.id === station)?.id ?? options[0]?.id ?? null;
  return <PhoneCamera stations={options} initialStation={initial} />;
}

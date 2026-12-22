import type { Metadata } from "next";
import Link from "next/link";
import { Wifi, WifiOff, Cpu } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { PageHeader, Section } from "@/components/ui/misc";
import { kg, relative, dateTime, timeOnly } from "@/lib/format";
import { cn } from "@/lib/cn";
import { RegisterStation, AutoRefresh } from "./register-station";

export const metadata: Metadata = { title: "Perangkat" };
export const dynamic = "force-dynamic";

const ONLINE_MS = 5 * 60_000;

export default async function Perangkat({ searchParams }: { searchParams: Promise<{ stasiun?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  const [stations, counts, today, rejected, dups, units] = await Promise.all([
    prisma.station.findMany({ include: { unit: { select: { code: true, name: true, isTest: true } } }, orderBy: [{ isSimulator: "asc" }, { id: "asc" }] }),
    prisma.reading.groupBy({ by: ["stationId"], _count: { _all: true } }),
    prisma.reading.groupBy({ by: ["stationId"], where: { receivedAt: { gte: new Date(Date.now() - 86_400_000) } }, _count: { _all: true } }),
    prisma.auditLog.groupBy({ by: ["actorId"], where: { action: "reading.rejected", actorType: "STATION" }, _count: { _all: true } }),
    prisma.auditLog.groupBy({ by: ["actorId"], where: { action: "reading.duplicate", actorType: "STATION" }, _count: { _all: true } }),
    prisma.unit.findMany({ orderBy: [{ isTest: "asc" }, { code: "asc" }], select: { id: true, name: true, isTest: true } }),
  ]);
  const by = <T extends Record<string, unknown>>(rows: T[], k: keyof T) => new Map(rows.map((r) => [String(r[k]), (r as unknown as { _count: { _all: number } })._count._all]));
  const cAll = by(counts, "stationId");
  const c24 = by(today, "stationId");
  const cRej = by(rejected, "actorId");
  const cDup = by(dups, "actorId");
  const selected = stations.find((s) => s.id === sp.stasiun) ?? stations.find((s) => !s.isSimulator) ?? stations[0];
  const recent = selected ? await prisma.reading.findMany({ where: { stationId: selected.id }, orderBy: { id: "desc" }, take: 25 }) : [];
  const now = Date.now();

  return (
    <>
      <PageHeader
        title="Perangkat"
        lede="Stasiun timbang ESP32 dan simulator. Berat hanya masuk lewat API perangkat dengan kunci per stasiun; operator tidak pernah mengetik angka."
        actions={<AutoRefresh />}
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-[14px]">
          <thead>
            <tr className="border-b border-line text-left text-graphite">
              <th className="py-2.5 pr-4 font-normal">Stasiun</th>
              <th className="py-2.5 pr-4 font-normal">Unit</th>
              <th className="py-2.5 pr-4 text-right font-normal">Kapasitas</th>
              <th className="py-2.5 pr-4 font-normal">Koneksi</th>
              <th className="py-2.5 pr-4 text-right font-normal">Bacaan 24 jam</th>
              <th className="py-2.5 pr-4 text-right font-normal">Total</th>
              <th className="py-2.5 pr-4 text-right font-normal">Ditolak V5</th>
              <th className="py-2.5 text-right font-normal">Duplikat</th>
            </tr>
          </thead>
          <tbody>
            {stations.map((s) => {
              const online = s.lastSeenAt && now - s.lastSeenAt.getTime() < ONLINE_MS;
              return (
                <tr key={s.id} className={cn("border-b border-line", selected?.id === s.id && "bg-concrete")}>
                  <td className="py-2.5 pr-4">
                    <Link href={`/dasbor/perangkat?stasiun=${s.id}`} className="flex items-center gap-2 font-medium hover:underline">
                      <Cpu aria-hidden="true" className="h-4 w-4 text-graphite" />
                      {s.id}
                      {s.isSimulator ? <span className="rounded-pill bg-concrete-2 px-2 py-0.5 text-[12px] font-normal">simulator</span> : null}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-4">
                    {s.unit.name}
                    {s.unit.isTest ? <span className="text-graphite"> (uji)</span> : null}
                  </td>
                  <td className="num py-2.5 pr-4 text-right">{kg(s.capacityG, 0)} kg</td>
                  <td className="py-2.5 pr-4">
                    <span className={cn("inline-flex items-center gap-1.5", online ? "text-ok" : "text-graphite")}>
                      {online ? <Wifi aria-hidden="true" className="h-4 w-4" /> : <WifiOff aria-hidden="true" className="h-4 w-4" />}
                      {online ? "Terhubung" : "Tidak aktif"}, {relative(s.lastSeenAt)}
                    </span>
                  </td>
                  <td className="num py-2.5 pr-4 text-right">{c24.get(s.id) ?? 0}</td>
                  <td className="num py-2.5 pr-4 text-right">{cAll.get(s.id) ?? 0}</td>
                  <td className={cn("num py-2.5 pr-4 text-right", (cRej.get(s.id) ?? 0) > 0 && "text-bad")}>{cRej.get(s.id) ?? 0}</td>
                  <td className="num py-2.5 text-right">{cDup.get(s.id) ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-x-12 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Section title={selected ? `Bacaan terbaru ${selected.id}` : "Bacaan terbaru"} description="25 bacaan terakhir. Kolom dipakai menunjukkan transaksi yang mengunci bacaan (V6).">
          {recent.length === 0 ? (
            <p className="text-graphite">Stasiun ini belum mengirim bacaan.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-[14px]">
                <thead>
                  <tr className="border-b border-line text-left text-graphite">
                    <th className="py-2 pr-3 font-normal">Seq</th>
                    <th className="py-2 pr-3 text-right font-normal">Berat (kg)</th>
                    <th className="py-2 pr-3 font-normal">Stabil</th>
                    <th className="py-2 pr-3 font-normal">Diukur</th>
                    <th className="py-2 pr-3 font-normal">Diterima</th>
                    <th className="py-2 font-normal">Dipakai</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((r) => (
                    <tr key={r.id.toString()} className="border-b border-line">
                      <td className="num py-1.5 pr-3">{r.seq}</td>
                      <td className="num py-1.5 pr-3 text-right">{kg(r.weightG, 3)}</td>
                      <td className="py-1.5 pr-3">{r.stable ? "Ya" : "Tidak"}</td>
                      <td className="num py-1.5 pr-3 text-graphite">{r.measuredAt ? timeOnly(r.measuredAt) : "jam belum sinkron"}</td>
                      <td className="num py-1.5 pr-3">{timeOnly(r.receivedAt)}</td>
                      <td className="py-1.5 text-[13px]">{r.usedBy ? `${r.usedBy.toLowerCase()}, ${timeOnly(r.usedAt)}` : <span className="text-graphite">belum</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {recent[0] ? <p className="pt-2 text-[13px] text-graphite">Terakhir diterima {dateTime(recent[0].receivedAt)}.</p> : null}
            </div>
          )}
        </Section>

        <Section title="Kontrak API perangkat" description="Firmware dan simulator memakai kontrak yang sama.">
          <pre className="overflow-x-auto rounded-2xl bg-ink p-4 text-[13px] leading-relaxed text-paper">
            {`POST /api/v1/devices/readings
Authorization: Bearer <API_KEY stasiun>
Content-Type: application/json

{ "station_id": "BS-01", "seq": 1042,
  "weight_g": 12850, "stable": true,
  "measured_at": "2026-12-22T03:14:07Z" }

Atau array berisi hingga 50 objek (antrean offline).

201  bacaan baru tersimpan
200  seq sudah pernah diterima (duplikat, aman)
400  isi tidak valid atau V5 (berat ≤ 0 / > kapasitas)
401  kunci salah
5xx  coba lagi dengan jeda bertambah`}
          </pre>
        </Section>
      </div>

      {user?.role === "ADMIN" ? (
        <Section title="Daftarkan stasiun" description="Kunci API dibuat sekali dan disimpan sebagai hash bcrypt.">
          <RegisterStation units={units} />
        </Section>
      ) : null}
    </>
  );
}

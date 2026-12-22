import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { TEST_KINDS } from "@/lib/testing/kinds";
import { PageHeader, Section } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/status";
import { dateTime } from "@/lib/format";
import { OpenRun } from "./open-run";

export const metadata: Metadata = { title: "Pusat uji" };
export const dynamic = "force-dynamic";

const HOW_LABEL = { manual: "Direkam manual", auto: "Skenario otomatis", upload: "Unggah foto berlabel" } as const;

export default async function PusatUji() {
  const [runs, stations] = await Promise.all([
    prisma.testRun.findMany({ include: { startedBy: { select: { name: true } }, _count: { select: { records: true } } }, orderBy: { startedAt: "desc" }, take: 200 }),
    prisma.station.findMany({ include: { unit: { select: { name: true } } }, orderBy: [{ isSimulator: "asc" }, { id: "asc" }] }),
  ]);
  const busy = runs.filter((r) => r.state === "RUNNING" && r.stationId).map((r) => r.stationId!);
  const lastByKind = new Map<string, (typeof runs)[number]>();
  for (const r of runs) if (!lastByKind.has(r.kind)) lastByKind.set(r.kind, r);
  const tables = [...new Set(TEST_KINDS.map((k) => k.table))];
  const stationOpts = stations.map((s) => ({ id: s.id, isSimulator: s.isSimulator, unit: s.unit.name }));

  return (
    <>
      <PageHeader
        title="Pusat uji"
        lede="Setiap uji punya kode, konfigurasi, dan rekaman per baris yang tidak dapat diubah setelah ditutup. Hasilnya diekspor langsung sebagai tabel Lampiran."
      />
      {tables.map((t) => (
        <Section key={t} title={t}>
          <ul className="flex flex-col divide-y divide-line">
            {TEST_KINDS.filter((k) => k.table === t).map((k) => {
              const last = lastByKind.get(k.kind);
              return (
                <li key={k.kind} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:items-center">
                  <div className="flex flex-col gap-1">
                    <p className="flex flex-wrap items-baseline gap-x-3">
                      <span className="text-[17px] font-medium">{k.title}</span>
                      <span className="num text-[13px] text-graphite">UJI-{k.codePrefix}-NN</span>
                      <span className="text-[13px] text-graphite">{HOW_LABEL[k.how]}</span>
                    </p>
                    <p className="max-w-[68ch] text-[14px] text-graphite">{k.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
                    {last ? (
                      <Link href={`/dasbor/uji/${last.id}`} className="flex items-center gap-2 text-[14px] hover:underline">
                        <span className="num">{last.code}</span>
                        <StatusBadge status={last.state} />
                      </Link>
                    ) : (
                      <span className="text-[14px] text-graphite">Belum pernah dijalankan</span>
                    )}
                    <OpenRun kind={k.kind} needsStation={Boolean(k.needsStation)} stations={stationOpts} busyStations={busy} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      ))}

      <Section title={`Riwayat uji (${runs.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2.5 pr-4 font-normal">Kode</th>
                <th className="py-2.5 pr-4 font-normal">Judul</th>
                <th className="py-2.5 pr-4 font-normal">Stasiun</th>
                <th className="py-2.5 pr-4 text-right font-normal">Baris</th>
                <th className="py-2.5 pr-4 font-normal">Status</th>
                <th className="py-2.5 pr-4 font-normal">Dibuka</th>
                <th className="py-2.5 font-normal">Oleh</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-b border-line">
                  <td className="py-2 pr-4">
                    <Link href={`/dasbor/uji/${r.id}`} className="num font-medium hover:underline">
                      {r.code}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{r.title}</td>
                  <td className="py-2 pr-4">{r.stationId ?? "–"}</td>
                  <td className="num py-2 pr-4 text-right">{r._count.records}</td>
                  <td className="py-2 pr-4">
                    <StatusBadge status={r.state} />
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">{dateTime(r.startedAt)}</td>
                  <td className="py-2">{r.startedBy.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

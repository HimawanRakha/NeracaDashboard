import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Download, FileJson, Landmark, PackageCheck, Recycle, Truck } from "lucide-react";
import { prisma } from "@/lib/db";
import { balanceRows, stockRows } from "@/lib/balance";
import { monthRange, recentMonths } from "@/lib/period";
import { FlowChart, type FlowPoint } from "@/components/charts/flow-chart";
import { Section } from "@/components/ui/misc";
import { kg, pct, tonOrKg, UNIT_TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Capaian daerah" };
export const dynamic = "force-dynamic";

const PERIODS = [3, 6, 12] as const;
/** Unit sumber: tempat material pertama kali ditimbang dan dijual. */
const SOURCE_TYPES = new Set(["BANK_SAMPAH", "TPS3R"]);
const TYPE_ORDER = ["TPS3R", "BANK_SAMPAH", "PENGEPUL", "RECYCLER"];

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part * 10_000) / whole) : 0);

function monthLabel(key: string, style: "short" | "long") {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  return style === "short"
    ? d.toLocaleDateString("id-ID", { month: "short", timeZone: "UTC" })
    : d.toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * Dasbor pemerintah daerah (DLH): berapa material terpilah yang tercatat di TPS dan bank sampah,
 * berapa yang tersalurkan ke pengepul dan recycler, dan berapa yang sudah terverifikasi.
 * Angka diambil dari neraca massa yang sama dengan rekap SIPSN, tanpa data uji.
 */
export default async function CapaianDaerah({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const sp = await searchParams;
  const n = PERIODS.includes(Number(sp.bulan) as (typeof PERIODS)[number]) ? Number(sp.bulan) : 6;
  const months = recentMonths(n);
  const from = monthRange(months[0]).start;
  const to = monthRange(months[months.length - 1]).end;
  const batchWhere = { testRunId: null, createdAt: { gte: from, lt: to }, originUnit: { isTest: false } };

  const [rows, units, cats, verified, claimed, activeSources, stock] = await Promise.all([
    balanceRows({ from, to }),
    prisma.unit.findMany({ where: { isTest: false } }),
    prisma.materialCategory.findMany({ orderBy: { name: "asc" } }),
    prisma.batch.aggregate({ where: { ...batchWhere, status: "VERIFIED" }, _sum: { initialWeightG: true } }),
    prisma.claim.aggregate({ where: { testRunId: null, status: "ACTIVE", purpose: "CAPAIAN_DAERAH", createdAt: { gte: from, lt: to } }, _sum: { amountG: true } }),
    prisma.batch.groupBy({ by: ["originUnitId"], where: batchWhere, _count: { _all: true } }),
    stockRows({}),
  ]);

  const unitBy = new Map(units.map((u) => [u.id, u]));
  const sourceRows = rows.filter((r) => SOURCE_TYPES.has(unitBy.get(r.unitId)?.type ?? ""));
  const totalIn = sourceRows.reduce((a, r) => a + r.inG, 0);
  const totalOut = sourceRows.reduce((a, r) => a + r.outG, 0);
  const verifiedG = verified._sum.initialWeightG ?? 0;
  const claimedG = claimed._sum.amountG ?? 0;
  const sourceUnits = units.filter((u) => SOURCE_TYPES.has(u.type));
  const sackCount = activeSources.reduce((a, g) => a + g._count._all, 0);
  const activeCount = activeSources.filter((g) => SOURCE_TYPES.has(unitBy.get(g.originUnitId)?.type ?? "")).length;

  // Wilayah yang paling banyak punya TPS/bank sampah, untuk judul.
  const regionCount = new Map<string, number>();
  for (const u of sourceUnits) regionCount.set(u.region, (regionCount.get(u.region) ?? 0) + 1);
  const region = [...regionCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "daerah";

  const points: FlowPoint[] = months.map((m) => {
    const r = sourceRows.filter((x) => x.month === m);
    return { label: monthLabel(m, "short"), range: monthLabel(m, "long"), inG: r.reduce((a, x) => a + x.inG, 0), outG: r.reduce((a, x) => a + x.outG, 0) };
  });

  const byCat = cats
    .map((c) => {
      const r = sourceRows.filter((x) => x.categoryCode === c.code);
      return { ...c, inG: r.reduce((a, x) => a + x.inG, 0), outG: r.reduce((a, x) => a + x.outG, 0) };
    })
    .filter((c) => c.inG > 0 || c.outG > 0)
    .sort((a, b) => b.inG - a.inG);

  const stockBy = new Map<string, number>();
  for (const s of stock) stockBy.set(s.unitId, (stockBy.get(s.unitId) ?? 0) + s.stockG);
  const byUnit = units
    .map((u) => {
      const r = rows.filter((x) => x.unitId === u.id);
      return { unit: u, inG: r.reduce((a, x) => a + x.inG, 0), outG: r.reduce((a, x) => a + x.outG, 0), stockG: Math.max(0, stockBy.get(u.id) ?? 0) };
    })
    .filter((x) => x.inG > 0 || x.outG > 0 || x.stockG > 0)
    .sort((a, b) => TYPE_ORDER.indexOf(a.unit.type) - TYPE_ORDER.indexOf(b.unit.type) || b.inG - a.inG);

  const outShare = share(totalOut, totalIn);
  const exportQs = `from=${months[0]}&to=${months[months.length - 1]}`;
  const periodText = `${monthLabel(months[0], "long")} – ${monthLabel(months[months.length - 1], "long")}`;

  const kpis = [
    { icon: Recycle, label: "Tercatat di sumber", value: tonOrKg(totalIn), sub: `${sackCount.toLocaleString("id-ID")} karung; ${activeCount} dari ${sourceUnits.length} TPS & bank sampah aktif` },
    { icon: Truck, label: "Tersalurkan", value: tonOrKg(totalOut), sub: `${pct(outShare)} dari yang tercatat, ke pengepul & recycler` },
    { icon: BadgeCheck, label: "Terverifikasi dua ujung", value: tonOrKg(verifiedG), sub: `${pct(share(verifiedG, totalIn))} dari yang tercatat; sah dihitung sebagai pengurangan` },
    { icon: PackageCheck, label: "Diklaim capaian daerah", value: tonOrKg(claimedG), sub: "klaim aktif di registri, tidak bisa dihitung ganda" },
  ];

  return (
    <div className="flex flex-col gap-8 pt-8 md:pt-10">
      {/* Kepala: angka utama dan unduhan rekap */}
      <section className="panel-forest relative overflow-hidden rounded-[32px] p-6 md:p-10">
        <svg aria-hidden="true" className="pointer-events-none absolute -right-10 -bottom-16 h-72 w-72 opacity-[0.1]" viewBox="0 0 200 200" fill="none">
          <path d="M30 170C30 90 80 40 170 30c-4 88-56 142-140 140Z" fill="#e3ef26" />
        </svg>
        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex max-w-2xl flex-col gap-3">
            <p className="flex items-center gap-2 text-[14px] font-medium text-lime">
              <Landmark aria-hidden="true" className="h-4 w-4" /> Capaian pengurangan sampah · {region}
            </p>
            <h1 className="text-[30px] leading-tight font-semibold md:text-[42px]">
              <span className="num text-lime">{tonOrKg(totalIn)}</span> material terpilah tercatat, <span className="num text-lime">{Math.round(outShare / 100)}%</span> sudah tersalurkan.
            </h1>
            <p className="text-[15px] text-[#b9d3c6]">
              {periodText}. Dihitung dari timbangan pintar di TPS dan bank sampah, bukan dari laporan isian. Data uji laboratorium tidak dihitung.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
            <nav aria-label="Rentang waktu" className="flex rounded-pill bg-white/10 p-1">
              {PERIODS.map((p) => (
                <Link
                  key={p}
                  href={`/dasbor/daerah?bulan=${p}`}
                  aria-current={p === n ? "true" : undefined}
                  className={cn("flex-1 rounded-pill px-4 py-2 text-center text-sm whitespace-nowrap transition-colors", p === n ? "bg-lime font-medium text-forest" : "text-[#d6e6dd] hover:bg-white/10")}
                >
                  {p} bulan
                </Link>
              ))}
            </nav>
            <div className="flex gap-2">
              <a href={`/api/v1/reports/export?format=csv&${exportQs}`} download className="flex h-11 flex-1 items-center justify-center gap-2 rounded-pill bg-paper px-5 text-[15px] font-medium whitespace-nowrap text-forest hover:bg-mint">
                <Download aria-hidden="true" className="h-4 w-4" /> Rekap SIPSN (CSV)
              </a>
              <a href={`/api/v1/reports/export?format=json&${exportQs}`} download aria-label="Unduh rekap JSON" className="flex h-11 w-11 items-center justify-center rounded-pill ring-1 ring-white/30 hover:bg-white/10">
                <FileJson aria-hidden="true" className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="card flex flex-col gap-3 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-mint text-leaf">
              <k.icon aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[14px] text-graphite">{k.label}</dt>
              <dd className="num text-[28px] leading-tight font-semibold">{k.value}</dd>
              <dd className="text-[13px] leading-snug text-graphite">{k.sub}</dd>
            </div>
          </div>
        ))}
      </dl>

      <div className="card px-5 md:px-7">
        <Section title="Tercatat dan tersalurkan per bulan" description="Tercatat: berat karung saat ditimbang di TPS dan bank sampah. Tersalurkan: berat saat diserahkan ke pengepul atau recycler." className="border-t-0 pb-6">
          <FlowChart
            data={points}
            labels={{
              inLegend: "Tercatat di TPS & bank sampah",
              outLegend: "Tersalurkan ke pengepul & recycler",
              inShort: "Tercatat",
              outShort: "Tersalurkan",
              period: "Bulan",
              aria: "Grafik batang tonase tercatat dan tersalurkan per bulan",
            }}
          />
        </Section>
      </div>

      <div className="grid gap-8 xl:grid-cols-[1fr_1.15fr]">
        <div className="card px-5 md:px-7">
          <Section title="Per jenis material" description="Padanan kode SIPSN dipakai di rekap unduhan." className="border-t-0 pb-6">
            {byCat.length === 0 ? (
              <p className="text-graphite">Belum ada material tercatat di periode ini.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {byCat.map((c) => {
                  const s = share(c.outG, c.inG);
                  return (
                    <li key={c.code} className="flex flex-col gap-2 py-3.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="flex min-w-0 items-baseline gap-2">
                          <span className="truncate text-[15px] font-medium">{c.localTerm ?? c.name}</span>
                          {c.sipsnCode ? <span className="shrink-0 rounded-pill bg-concrete px-2 py-0.5 text-[11px] font-medium tracking-wide text-graphite">SIPSN {c.sipsnCode}</span> : null}
                        </span>
                        <span className="num shrink-0 text-[15px] font-medium">{kg(c.inG, 1)} kg</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-pill bg-concrete-2" role="img" aria-label={`${pct(s)} tersalurkan`}>
                        <div className="h-full rounded-pill bg-leaf" style={{ width: `${Math.min(100, s / 100)}%` }} />
                      </div>
                      <p className="num text-[13px] text-graphite">
                        Tersalurkan {kg(c.outG, 1)} kg ({pct(s)})
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        </div>

        <div className="card px-5 md:px-7">
          <Section title="Per unit" description="Stok adalah sisa di unit sampai hari ini." className="border-t-0 pb-6">
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[520px] text-[14px]">
                <thead>
                  <tr className="border-b border-line text-left text-[13px] text-graphite">
                    <th className="py-2 pr-3 pl-1 font-normal">Unit</th>
                    <th className="py-2 pr-3 text-right font-normal">Masuk</th>
                    <th className="py-2 pr-3 text-right font-normal">Keluar</th>
                    <th className="py-2 pr-1 text-right font-normal">Stok</th>
                  </tr>
                </thead>
                <tbody>
                  {byUnit.map(({ unit, inG, outG, stockG }) => (
                    <tr key={unit.id} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-3 pl-1">
                        <span className="flex flex-col leading-snug">
                          <span className="font-medium">{unit.name}</span>
                          <span className="text-[12px] text-graphite">
                            {UNIT_TYPE_LABEL[unit.type]} · {unit.region}
                          </span>
                        </span>
                      </td>
                      <td className="num py-2.5 pr-3 text-right">{kg(inG, 1)}</td>
                      <td className="num py-2.5 pr-3 text-right">{kg(outG, 1)}</td>
                      <td className="num py-2.5 pr-1 text-right">{kg(stockG, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="pt-2 pl-1 text-[12px] text-graphite">Dalam kg.</p>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <Link href="/dasbor/neraca" className="text-leaf underline underline-offset-4 hover:text-forest">
                Neraca per bulan
              </Link>
              <Link href="/dasbor/klaim" className="text-leaf underline underline-offset-4 hover:text-forest">
                Ajukan klaim capaian daerah
              </Link>
              <Link href="/peta" className="text-leaf underline underline-offset-4 hover:text-forest">
                Lihat semua TPS
              </Link>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}

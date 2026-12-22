import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { PageHeader, Section } from "@/components/ui/misc";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { FlowChart, type FlowPoint } from "@/components/charts/flow-chart";
import { reviewQueue } from "@/lib/reviews";
import { stockRows } from "@/lib/balance";
import { median } from "@/lib/testing/summaries";
import { kg, tonOrKg, pct, dateOnly, UNIT_TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Ringkasan" };
export const dynamic = "force-dynamic";

const WEEK = 7 * 86_400_000;
const OFFSET = 7 * 3_600_000;

/** Awal minggu (Senin 00:00 WIB) dalam UTC. */
function weekStart(d: Date) {
  const local = new Date(d.getTime() + OFFSET);
  const day = (local.getUTCDay() + 6) % 7;
  const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - day);
  return new Date(start - OFFSET);
}

export default async function Ringkasan({ searchParams }: { searchParams: Promise<{ weeks?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  const weeks = [4, 8, 12, 26].includes(Number(sp.weeks)) ? Number(sp.weeks) : 8;
  const end = new Date();
  const start = new Date(weekStart(end).getTime() - (weeks - 1) * WEEK);

  const [batches, recyclerIn, received, open, stock, units, categories] = await Promise.all([
    prisma.batch.findMany({ where: { testRunId: null, createdAt: { gte: start } }, select: { createdAt: true, initialWeightG: true, status: true } }),
    prisma.handoff.findMany({
      where: { testRunId: null, receivedAt: { gte: start }, toUnit: { type: "RECYCLER", isTest: false } },
      select: { receivedAt: true, receiveReading: { select: { weightG: true } } },
    }),
    prisma.handoff.findMany({ where: { testRunId: null, receivedAt: { gte: start } }, select: { id: true } }),
    reviewQueue({ resolved: false, limit: 6 }),
    stockRows({}),
    prisma.unit.findMany({ where: { isTest: false } }),
    prisma.materialCategory.findMany(),
  ]);
  const v1 = received.length
    ? await prisma.checkResult.findMany({ where: { ruleCode: "V1", objectType: "HANDOFF", objectId: { in: received.map((h) => h.id) } }, select: { detail: true } })
    : [];
  const openCount = await prisma.checkResult.count({ where: { status: "NEEDS_REVIEW", resolvedAt: null, testRunId: null } });

  const points: FlowPoint[] = Array.from({ length: weeks }, (_, i) => {
    const s = new Date(start.getTime() + i * WEEK);
    const e = new Date(s.getTime() + WEEK);
    const inG = batches.filter((b) => b.createdAt >= s && b.createdAt < e).reduce((a, b) => a + b.initialWeightG, 0);
    const outG = recyclerIn.filter((h) => h.receivedAt! >= s && h.receivedAt! < e).reduce((a, h) => a + (h.receiveReading?.weightG ?? 0), 0);
    const label = new Date(s.getTime() + OFFSET).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
    return { label, range: `${dateOnly(s)} – ${dateOnly(new Date(e.getTime() - 1))}`, inG, outG };
  });
  const totalIn = points.reduce((a, p) => a + p.inG, 0);
  const totalOut = points.reduce((a, p) => a + p.outG, 0);
  const verifiedPct = batches.length ? Math.round((batches.filter((b) => b.status === "VERIFIED").length / batches.length) * 100) : 0;
  const deltas = v1.map((c) => (c.detail as { deltaBp: number; deltaG: number }));
  const medBp = median(deltas.map((d) => Math.abs(d.deltaBp)));
  const medG = median(deltas.map((d) => Math.abs(d.deltaG)));

  const unitBy = new Map(units.map((u) => [u.id, u]));
  const catBy = new Map(categories.map((c) => [c.code, c]));
  const stockByUnit = new Map<string, { total: number; parts: { code: string; g: number }[] }>();
  for (const s of stock) {
    if (!unitBy.has(s.unitId) || s.stockG < 100) continue; // sisa susut di bawah 0,1 kg tidak ditampilkan
    const cur = stockByUnit.get(s.unitId) ?? { total: 0, parts: [] };
    cur.total += s.stockG;
    cur.parts.push({ code: s.categoryCode, g: s.stockG });
    stockByUnit.set(s.unitId, cur);
  }

  const facts = [
    { label: "Masuk sebagai setoran", value: tonOrKg(totalIn), sub: `${batches.length} batch` },
    { label: "Diterima recycler", value: tonOrKg(totalOut), sub: `${recyclerIn.length} serah terima` },
    { label: "Batch terverifikasi", value: `${verifiedPct}%`, sub: "ditimbang di kedua ujung" },
    { label: "Median selisih kirim–terima", value: medBp === null ? "–" : pct(medBp), sub: medG === null ? "belum ada serah terima" : `${medG < 1000 ? `${Math.round(medG).toLocaleString("id-ID")} g` : `${kg(medG, 1)} kg`} per serah terima` },
  ];

  return (
    <>
      <PageHeader
        title="Ringkasan"
        lede={`Aliran material ${weeks} minggu terakhir di seluruh unit pilot. Data uji laboratorium tidak dihitung.`}
        actions={
          <>
            <nav aria-label="Rentang waktu" className="flex rounded-pill bg-concrete p-1">
              {[4, 8, 12, 26].map((w) => (
                <Link key={w} href={`/dasbor?weeks=${w}`} aria-current={w === weeks ? "true" : undefined} className={cn("rounded-pill px-3.5 py-1.5 text-sm", w === weeks ? "bg-ink text-paper" : "text-graphite hover:text-ink")}>
                  {w} mgg
                </Link>
              ))}
            </nav>
            {user?.role === "ADMIN" ? (
              <a href="/api/v1/reports/export?format=csv" download className={buttonClass("secondary")}>
                <Download aria-hidden="true" className="h-4 w-4" /> Rekap CSV
              </a>
            ) : null}
          </>
        }
      />

      <dl className="grid grid-cols-2 border-y border-line md:grid-cols-4">
        {facts.map((f, i) => (
          <div key={f.label} className={cn("flex flex-col gap-1 py-5", i % 2 === 1 ? "pl-5 md:pl-6" : "pr-5 md:pr-6", i > 0 && "md:border-l md:border-line md:pl-6", i === 2 && "border-t border-line md:border-t-0")}>
            <dt className="text-[13px] text-graphite">{f.label}</dt>
            <dd className="num text-[26px] leading-tight font-semibold">{f.value}</dd>
            <dd className="text-[13px] text-graphite">{f.sub}</dd>
          </div>
        ))}
      </dl>

      <Section title="Tonase per minggu" description="Masuk dihitung dari berat awal batch saat QR terbit; keluar dari berat terima di recycler.">
        <FlowChart data={points} />
      </Section>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section
          title={`Perlu Dicek (${openCount})`}
          description="Temuan aturan yang belum ditutup peninjau."
          actions={
            <ButtonLink href="/dasbor/tinjauan" variant="secondary" size="sm">
              Buka antrean
            </ButtonLink>
          }
        >
          {open.length === 0 ? (
            <p className="text-graphite">Tidak ada temuan terbuka.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {open.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-3">
                  <span className="num w-9 shrink-0 rounded-pill bg-warn-bg py-0.5 text-center text-[13px] font-semibold text-warn">{c.ruleCode}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px]">{c.ruleName}</span>
                    <span className="truncate text-[13px] text-graphite">
                      {c.objectQr ?? c.objectId}
                      {c.context ? `, ${c.context}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-[13px] text-graphite">{dateOnly(c.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Stok per unit" description="Masuk dikurangi keluar sampai hari ini, per jenis material.">
          <ul className="flex flex-col divide-y divide-line">
            {[...stockByUnit.entries()]
              .sort((a, b) => b[1].total - a[1].total)
              .map(([unitId, s]) => {
                const u = unitBy.get(unitId)!;
                return (
                  <li key={unitId} className="flex flex-col gap-2 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-medium">
                        {u.name} <span className="font-normal text-graphite">{UNIT_TYPE_LABEL[u.type]}</span>
                      </span>
                      <span className="num text-[15px] font-medium">{kg(s.total, 1)} kg</span>
                    </div>
                    <div className="flex h-2 w-full gap-[2px] overflow-hidden rounded-pill" aria-hidden="true">
                      {s.parts.sort((a, b) => b.g - a.g).map((p) => (
                        <span key={p.code} style={{ flexGrow: p.g }} className="bg-ink first:rounded-l-pill last:rounded-r-pill odd:opacity-80 even:opacity-40" />
                      ))}
                    </div>
                    <p className="text-[13px] text-graphite">{s.parts.map((p) => `${catBy.get(p.code)?.localTerm ?? p.code} ${kg(p.g, 1)} kg`).join("; ")}</p>
                  </li>
                );
              })}
          </ul>
          <Link href="/dasbor/neraca" className="text-sm text-graphite underline underline-offset-4 hover:text-ink">
            Lihat neraca per bulan
          </Link>
        </Section>
      </div>
    </>
  );
}

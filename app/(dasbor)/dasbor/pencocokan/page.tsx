import type { Metadata } from "next";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { availableLots, recommendForLot, type Recommendation } from "@/lib/matching";
import { normalizeQr } from "@/lib/qr";
import { toJsonSafe } from "@/lib/json";
import { PageHeader, Section, EmptyState, Notice } from "@/components/ui/misc";
import { Terrazzo } from "@/components/brand/terrazzo";
import { kg, rupiah } from "@/lib/format";
import { cn } from "@/lib/cn";
import { BuyerNeeds, type NeedRow } from "./buyer-needs";

export const metadata: Metadata = { title: "Pencocokan" };
export const dynamic = "force-dynamic";

const PART_LABEL = { volume: "Volume", distance: "Jarak", price: "Harga" } as const;

export default async function Pencocokan({ searchParams }: { searchParams: Promise<{ lot?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  const isAdmin = user?.role === "ADMIN";
  const lots = await availableLots({ unitId: isAdmin ? undefined : user?.unitId ?? "-" });
  const categories = await prisma.materialCategory.findMany();
  const catName = new Map(categories.map((c) => [c.code, c.localTerm ?? c.name]));
  const selectedQr = sp.lot ? normalizeQr(sp.lot) : lots[0]?.qrCode;
  const result = selectedQr ? await recommendForLot(selectedQr).catch((e: Error) => ({ error: e.message })) : null;
  const needs = isAdmin
    ? await prisma.buyerNeed.findMany({ include: { buyerUnit: { select: { name: true, isTest: true } }, category: { select: { name: true } } }, orderBy: [{ active: "desc" }, { categoryCode: "asc" }] })
    : [];
  const recyclers = isAdmin ? await prisma.unit.findMany({ where: { type: "RECYCLER" }, orderBy: { name: "asc" }, select: { id: true, name: true, isTest: true } }) : [];

  return (
    <>
      <PageHeader title="Pencocokan" lede="Rekomendasi pembeli untuk lot yang siap jual, disaring menurut jenis, grade, dan jarak, lalu diurutkan dengan skor yang dapat dijelaskan. Harga hanya ditampilkan sebagai rentang agregat." />
      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)]">
        <Section title={`Lot siap jual (${lots.length})`} description="Lot di gudang pengepul yang tidak sedang dikirim.">
          {lots.length === 0 ? (
            <EmptyState title="Belum ada lot siap jual">Gabungkan batch sejenis di aplikasi operator (alur Gabung lot) untuk membuat lot.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {lots.map((l) => (
                <li key={l.id}>
                  <Link href={`/dasbor/pencocokan?lot=${l.qrCode}`} aria-current={l.qrCode === selectedQr ? "true" : undefined} className={cn("flex items-center gap-3 rounded-2xl p-3", l.qrCode === selectedQr ? "bg-ink text-paper" : "hover:bg-concrete")}>
                    <Terrazzo seed={l.qrCode} category={l.categoryCode} className="h-11 w-11 shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{l.qrCode}</span>
                      <span className={cn("truncate text-[13px]", l.qrCode === selectedQr ? "text-[#b9d3c6]" : "text-graphite")}>
                        {catName.get(l.categoryCode)}, grade {l.grade}, {l.unitName}
                      </span>
                    </span>
                    <span className="num shrink-0 text-[15px] font-medium">{kg(l.weightG, 0)} kg</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={selectedQr ? `Rekomendasi untuk ${selectedQr}` : "Rekomendasi"} description={result && "weights" in result && result.weights ? `Skor = ${result.weights.volume} × volume + ${result.weights.distance} × jarak + ${result.weights.price} × harga (konfigurasi aturan v${result.ruleVersion}).` : undefined}>
          {!result ? (
            <p className="text-graphite">Pilih lot di sebelah kiri.</p>
          ) : "error" in result ? (
            <Notice tone="bad">{result.error}</Notice>
          ) : result.recommendations.length === 0 ? (
            <EmptyState title="Belum ada pembeli yang cocok">{result.note}</EmptyState>
          ) : (
            <ol className="flex flex-col gap-4">
              {(toJsonSafe(result.recommendations) as Recommendation[]).map((r, i) => (
                <li key={r.buyerNeedId} className={cn("flex flex-col gap-4 rounded-3xl p-5", i === 0 ? "bg-concrete" : "ring-1 ring-line ring-inset")}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="num flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-ink text-[15px] font-semibold text-paper" aria-label={`Peringkat ${i + 1}`}>
                        {i + 1}
                      </span>
                      <div className="flex flex-col">
                        <span className="text-[18px] font-semibold">{r.buyerUnit}</span>
                        <span className="flex items-center gap-1 text-[14px] text-graphite">
                          <MapPin aria-hidden="true" className="h-3.5 w-3.5" /> {r.buyerRegion}, {r.distanceKm.toLocaleString("id-ID")} km
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="num text-[28px] leading-none font-semibold">{Math.round(r.score * 100)}</span>
                      <span className="text-[12px] text-graphite">skor dari 100</span>
                    </div>
                  </div>
                  <dl className="grid grid-cols-3 gap-4">
                    {(Object.keys(PART_LABEL) as (keyof typeof PART_LABEL)[]).map((k) => (
                      <div key={k} className="flex flex-col gap-1.5">
                        <dt className="flex justify-between text-[13px] text-graphite">
                          {PART_LABEL[k]} <span className="num">{Math.round(r.parts[k] * 100)}%</span>
                        </dt>
                        <dd className="h-1.5 overflow-hidden rounded-pill bg-concrete-2">
                          <span className="block h-full rounded-pill bg-ink" style={{ width: `${Math.round(r.parts[k] * 100)}%` }} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <ul className="flex flex-col gap-1 text-[14px]">
                    {r.reasons.map((reason) => (
                      <li key={reason} className="flex gap-2">
                        <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                        {reason}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-3 text-[14px]">
                    <div className="flex flex-col gap-1">
                      <span className="text-graphite">{r.combinedLots.length > 1 ? `Gabungan ${r.combinedLots.length} lot, ${kg(r.volumeG, 0)} kg` : `Volume ${kg(r.volumeG, 0)} kg`}</span>
                      {r.combinedLots.length > 1 ? (
                        <span className="flex flex-wrap gap-x-3 gap-y-1">
                          {r.combinedLots.map((c) => (
                            <Link key={c.qrCode} href={`/dasbor/paspor/${c.qrCode}`} className="num underline underline-offset-4">
                              {c.qrCode} ({kg(c.weightG, 0)} kg, {c.unitName})
                            </Link>
                          ))}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="text-[12px] text-graphite">Harga acuan {r.priceRef.buyers} pembeli</span>
                      <span className="num font-medium">
                        {r.priceRef.minPerKg === r.priceRef.maxPerKg ? rupiah(r.priceRef.minPerKg) : `${rupiah(r.priceRef.minPerKg)}–${rupiah(r.priceRef.maxPerKg)}`} per kg
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>

      {isAdmin ? <BuyerNeeds needs={toJsonSafe<NeedRow[]>(needs)} recyclers={recyclers} categories={categories.map((c) => ({ code: c.code, name: c.name }))} /> : null}
    </>
  );
}

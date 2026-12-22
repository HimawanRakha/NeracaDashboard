import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Search } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { normalizeQr, qrKind } from "@/lib/qr";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/status";
import { Terrazzo } from "@/components/brand/terrazzo";
import { buttonClass } from "@/components/ui/button";
import { kg, dateOnly, STATUS_LABEL } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Paspor" };
export const dynamic = "force-dynamic";

const STATUSES = ["VERIFIED", "PENDING", "NEEDS_REVIEW", "REJECTED"] as const;

export default async function PasporList({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; kategori?: string; jenis?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  const q = (sp.q ?? "").trim();
  if (q) {
    const code = normalizeQr(q);
    if (qrKind(code)) {
      const exists = qrKind(code) === "LOT" ? await prisma.lot.findUnique({ where: { qrCode: code }, select: { id: true } }) : await prisma.batch.findUnique({ where: { qrCode: code }, select: { id: true } });
      if (exists) redirect(`/dasbor/paspor/${code}`);
    }
  }
  const jenis = sp.jenis === "lot" ? "lot" : "batch";
  const status = STATUSES.find((s) => s === sp.status);
  const unitScope = user?.role === "OPERATOR" && user.unitId ? user.unitId : null;

  const categories = await prisma.materialCategory.findMany({ orderBy: { code: "asc" } });
  const batchWhere: Prisma.BatchWhereInput = {
    testRunId: null,
    ...(status ? { status } : {}),
    ...(sp.kategori ? { categoryCode: sp.kategori } : {}),
    ...(q ? { qrCode: { contains: q.toUpperCase() } } : {}),
    ...(unitScope ? { OR: [{ originUnitId: unitScope }, { currentUnitId: unitScope }, { handoffs: { some: { OR: [{ fromUnitId: unitScope }, { toUnitId: unitScope }] } } }] } : {}),
  };
  const lotWhere: Prisma.LotWhereInput = {
    testRunId: null,
    ...(status ? { status } : {}),
    ...(sp.kategori ? { categoryCode: sp.kategori } : {}),
    ...(q ? { qrCode: { contains: q.toUpperCase() } } : {}),
    ...(unitScope ? { OR: [{ unitId: unitScope }, { currentUnitId: unitScope }] } : {}),
  };
  const [batches, lots, batchCount, lotCount] = await Promise.all([
    jenis === "batch" ? prisma.batch.findMany({ where: batchWhere, include: { category: true, originUnit: true, currentUnit: true }, orderBy: { createdAt: "desc" }, take: 100 }) : [],
    jenis === "lot" ? prisma.lot.findMany({ where: lotWhere, include: { category: true, unit: true, currentUnit: true, _count: { select: { members: true } } }, orderBy: { createdAt: "desc" }, take: 100 }) : [],
    prisma.batch.count({ where: batchWhere }),
    prisma.lot.count({ where: lotWhere }),
  ]);
  const rows =
    jenis === "batch"
      ? batches.map((b) => ({ qr: b.qrCode, cat: b.categoryCode, catName: b.category.localTerm ?? b.category.name, grade: b.grade, weightG: b.initialWeightG, origin: b.originUnit.name, current: b.currentUnit.name, status: b.status, at: b.createdAt, members: null as number | null }))
      : lots.map((l) => ({ qr: l.qrCode, cat: l.categoryCode, catName: l.category.localTerm ?? l.category.name, grade: null as string | null, weightG: l.weightG, origin: l.unit.name, current: l.currentUnit.name, status: l.status, at: l.createdAt, members: l._count.members }));

  const link = (p: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const merged = { q: q || undefined, status: sp.status, kategori: sp.kategori, jenis: sp.jenis, ...p };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, v);
    const s = u.toString();
    return `/dasbor/paspor${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Paspor" lede="Setiap karung dan lot punya paspor: dari mana asalnya, siapa yang menimbang, berapa beratnya di setiap titik, dan apakah lolos aturan." />
      <form action="/dasbor/paspor" className="flex flex-col gap-3 pb-6 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Cari kode QR</span>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-graphite" />
          <input name="q" defaultValue={q} placeholder="Ketik atau tempel kode, misalnya NRC-B-7K3QX9" className="h-13 w-full rounded-pill border border-line bg-paper pr-4 pl-12 text-[16px] focus:border-ink focus:outline-none" autoComplete="off" />
        </label>
        {sp.jenis ? <input type="hidden" name="jenis" value={sp.jenis} /> : null}
        <button type="submit" className={buttonClass("primary", "lg")}>
          Buka paspor
        </button>
      </form>

      <div className="flex flex-col gap-3 border-b border-line pb-4 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Jenis objek" className="flex self-start rounded-pill bg-concrete p-1">
          {(
            [
              ["batch", `Batch (${batchCount})`],
              ["lot", `Lot (${lotCount})`],
            ] as const
          ).map(([k, label]) => (
            <Link key={k} href={link({ jenis: k === "batch" ? undefined : k })} aria-current={jenis === k ? "page" : undefined} className={cn("rounded-pill px-4 py-2 text-sm", jenis === k ? "bg-ink text-paper" : "text-graphite hover:text-ink")}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={link({ status: undefined })} className={cn("rounded-pill px-3.5 py-1.5 ring-1 ring-inset", !status ? "bg-ink text-paper ring-ink" : "ring-line hover:ring-ink")}>
            Semua status
          </Link>
          {STATUSES.map((s) => (
            <Link key={s} href={link({ status: s })} className={cn("rounded-pill px-3.5 py-1.5 ring-1 ring-inset", status === s ? "bg-ink text-paper ring-ink" : "ring-line hover:ring-ink")}>
              {STATUS_LABEL[s]}
            </Link>
          ))}
          <span className="mx-1 hidden w-px self-stretch bg-line lg:block" aria-hidden="true" />
          {categories.map((c) => (
            <Link key={c.code} href={link({ kategori: sp.kategori === c.code ? undefined : c.code })} className={cn("flex items-center gap-1.5 rounded-pill py-1.5 pr-3.5 pl-1.5 ring-1 ring-inset", sp.kategori === c.code ? "bg-ink text-paper ring-ink" : "ring-line hover:ring-ink")}>
              <Terrazzo seed={c.code} category={c.code} width={40} height={40} className="h-5 w-5 rounded-full" />
              {c.localTerm ?? c.name}
            </Link>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="pt-8">
          <EmptyState title="Tidak ada paspor yang cocok">Ubah saringan atau periksa kembali kode QR pada stiker.</EmptyState>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[14px]">
            <caption className="sr-only">Daftar paspor {jenis}</caption>
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-3 pr-4 font-normal">Kode</th>
                <th className="py-3 pr-4 font-normal">Jenis</th>
                <th className="py-3 pr-4 text-right font-normal">Berat (kg)</th>
                <th className="py-3 pr-4 font-normal">{jenis === "lot" ? "Dibuat di" : "Asal"}</th>
                <th className="py-3 pr-4 font-normal">Lokasi sekarang</th>
                <th className="py-3 pr-4 font-normal">Status</th>
                <th className="py-3 font-normal">Tanggal</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.qr} className="group border-b border-line hover:bg-concrete/60">
                  <td className="py-2.5 pr-4">
                    <Link href={`/dasbor/paspor/${r.qr}`} className="flex items-center gap-3 font-medium group-hover:underline">
                      <Terrazzo seed={r.qr} category={r.cat} className="h-8 w-8 shrink-0" />
                      {r.qr}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-4">
                    {r.catName}
                    {r.grade ? `, ${r.grade}` : ""}
                    {r.members !== null ? `, ${r.members} batch` : ""}
                  </td>
                  <td className="num py-2.5 pr-4 text-right">{kg(r.weightG)}</td>
                  <td className="py-2.5 pr-4">{r.origin}</td>
                  <td className="py-2.5 pr-4">{r.current}</td>
                  <td className="py-2.5 pr-4">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="py-2.5 whitespace-nowrap text-graphite">{dateOnly(r.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

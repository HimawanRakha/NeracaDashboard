import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { balanceRows } from "@/lib/balance";
import { monthRange, recentMonths } from "@/lib/period";
import { PageHeader, Section, EmptyState } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/status";
import { Terrazzo } from "@/components/brand/terrazzo";
import { buttonClass } from "@/components/ui/button";
import { kg, pct, UNIT_TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Neraca unit" };
export const dynamic = "force-dynamic";

function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
}

export default async function Neraca({ searchParams }: { searchParams: Promise<{ unit?: string; bulan?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  const isOperator = user?.role === "OPERATOR";
  const units = await prisma.unit.findMany({ where: isOperator ? { id: user?.unitId ?? "-" } : { isTest: false }, orderBy: [{ type: "asc" }, { code: "asc" }] });
  const unit = units.find((u) => u.id === sp.unit) ?? units[0];
  if (!unit) return <EmptyState title="Belum ada unit">Tambahkan unit di halaman Pengaturan.</EmptyState>;

  const n = sp.bulan === "12" ? 12 : 6;
  const months = recentMonths(n);
  const start = monthRange(months[0]).start;
  const end = monthRange(months[months.length - 1]).end;
  const [rows, before, categories] = await Promise.all([
    balanceRows({ unitId: unit.id, from: start, to: end, includeTest: unit.isTest }),
    balanceRows({ unitId: unit.id, to: start, includeTest: unit.isTest }),
    prisma.materialCategory.findMany({ orderBy: { code: "asc" } }),
  ]);

  const catCodes = categories.map((c) => c.code).filter((c) => rows.some((r) => r.categoryCode === c) || before.some((r) => r.categoryCode === c));
  const opening = new Map<string, number>();
  for (const r of before) opening.set(r.categoryCode, (opening.get(r.categoryCode) ?? 0) + r.inG - r.outG);

  type Cell = { inG: number; outG: number; openG: number; closeG: number; flag: boolean };
  const table = new Map<string, Map<string, Cell>>();
  for (const code of catCodes) {
    const cat = categories.find((c) => c.code === code)!;
    let stock = opening.get(code) ?? 0;
    const byMonth = new Map<string, Cell>();
    for (const m of months) {
      const r = rows.find((x) => x.month === m && x.categoryCode === code);
      const inG = r?.inG ?? 0;
      const outG = r?.outG ?? 0;
      const openG = Math.max(0, stock);
      const basis = inG + openG;
      const flag = outG > basis + Math.round((basis * cat.toleranceBp) / 10_000);
      stock = stock + inG - outG;
      byMonth.set(m, { inG, outG, openG, closeG: stock, flag });
    }
    table.set(code, byMonth);
  }
  const catBy = new Map(categories.map((c) => [c.code, c]));
  const stockCodes = catCodes.filter((c) => Math.abs(table.get(c)?.get(months[months.length - 1])?.closeG ?? 0) >= 100);
  const totalStock = catCodes.reduce((s, c) => s + (table.get(c)?.get(months[months.length - 1])?.closeG ?? 0), 0);
  const exportQs = `unitId=${unit.id}&from=${months[0]}&to=${months[months.length - 1]}${unit.isTest ? "&includeTest=1" : ""}`;

  return (
    <>
      <PageHeader
        title="Neraca unit"
        lede={`${unit.name}, ${UNIT_TYPE_LABEL[unit.type].toLowerCase()} di ${unit.region}. Masuk dan keluar per jenis per bulan; stok berjalan dihitung dari seluruh riwayat.`}
        actions={
          <>
            <a href={`/api/v1/reports/export?format=csv&${exportQs}`} download className={buttonClass("secondary")}>
              <Download aria-hidden="true" className="h-4 w-4" /> CSV
            </a>
            <a href={`/api/v1/reports/export?format=json&${exportQs}`} download className={buttonClass("secondary")}>
              <Download aria-hidden="true" className="h-4 w-4" /> JSON
            </a>
          </>
        }
      />
      <form className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-end" action="/dasbor/neraca">
        {!isOperator ? (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Unit
            <select name="unit" defaultValue={unit.id} className="h-11 min-w-72 rounded-xl border border-line bg-paper px-3 text-[15px]">
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({UNIT_TYPE_LABEL[u.type]})
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Rentang
          <select name="bulan" defaultValue={String(n)} className="h-11 rounded-xl border border-line bg-paper px-3 text-[15px]">
            <option value="6">6 bulan terakhir</option>
            <option value="12">12 bulan terakhir</option>
          </select>
        </label>
        <button type="submit" className={buttonClass("primary")}>
          Tampilkan
        </button>
      </form>

      <Section title="Stok sekarang" description={`Total ${kg(totalStock, 1)} kg di gudang menurut catatan timbangan.`}>
        {stockCodes.length === 0 ? (
          <p className="text-graphite">{catCodes.length === 0 ? "Unit ini belum mencatat aliran material." : "Gudang kosong: semua material yang masuk sudah dikirim."}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            {stockCodes.map((c) => {
              const g = table.get(c)?.get(months[months.length - 1])?.closeG ?? 0;
              return (
                <li key={c} className="flex flex-col gap-2">
                  <Terrazzo seed={`${unit.code}-${c}`} category={c} width={120} height={60} className="h-14 w-full" />
                  <span className="text-[13px] text-graphite">{catBy.get(c)?.localTerm ?? catBy.get(c)?.name}</span>
                  <span className={cn("num text-[20px] leading-none font-semibold", g < -100 && "text-bad")}>{kg(g, 1)} kg</span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {catCodes.length > 0 ? (
        <Section title="Masuk dan keluar per bulan" description="Tanda Perlu Dicek mengikuti aturan V2: keluar melebihi masuk ditambah stok awal dan toleransi jenis.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-[14px]">
              <thead>
                <tr className="border-b border-line text-left text-graphite">
                  <th className="py-2.5 pr-4 font-normal">Jenis</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Stok awal (kg)</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Masuk (kg)</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Keluar (kg)</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Stok akhir (kg)</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Toleransi</th>
                  <th className="py-2.5 font-normal">V2</th>
                </tr>
              </thead>
              {[...months].reverse().filter((m) => catCodes.some((c) => { const x = table.get(c)!.get(m)!; return x.inG !== 0 || x.outG !== 0; })).map((m) => (
                <tbody key={m}>
                  <tr>
                    <th colSpan={7} scope="rowgroup" className="pt-5 pb-1.5 text-left text-[15px] font-semibold">
                      {monthLabel(m)}
                    </th>
                  </tr>
                  {catCodes.map((c) => {
                    const cell = table.get(c)!.get(m)!;
                    if (cell.inG === 0 && cell.outG === 0 && cell.openG < 100) return null;
                    return (
                      <tr key={c} className="border-b border-line">
                        <td className="py-2 pr-4">
                          <span className="flex items-center gap-2.5">
                            <Terrazzo seed={c} category={c} className="h-5 w-5" />
                            {catBy.get(c)?.localTerm ?? catBy.get(c)?.name}
                          </span>
                        </td>
                        <td className="num py-2 pr-4 text-right text-graphite">{kg(cell.openG)}</td>
                        <td className="num py-2 pr-4 text-right">{kg(cell.inG)}</td>
                        <td className="num py-2 pr-4 text-right">{kg(cell.outG)}</td>
                        <td className={cn("num py-2 pr-4 text-right font-medium", cell.closeG < -100 && "text-bad")}>{kg(cell.closeG)}</td>
                        <td className="num py-2 pr-4 text-right text-graphite">{pct(catBy.get(c)?.toleranceBp ?? 0)}</td>
                        <td className="py-2">{cell.flag ? <StatusBadge status="NEEDS_REVIEW" /> : <StatusBadge status="PASS" label="Seimbang" />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
          <p className="text-[13px] text-graphite">
            Masuk = berat awal setoran ditambah berat terima dari unit lain. Keluar = berat kirim. Data uji laboratorium dipisahkan.{" "}
            <Link href="/dasbor/paspor" className="underline underline-offset-4">
              Telusuri batch
            </Link>
          </p>
        </Section>
      ) : null}
    </>
  );
}

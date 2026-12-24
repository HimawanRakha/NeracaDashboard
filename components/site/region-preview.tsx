import { CircleAlert } from "lucide-react";
import { depositsByMonth, lastMonths, regionSummary } from "@/lib/region";
import { memo } from "@/lib/memo";
import { MATERIALS } from "@/lib/materials";
import { monthName, share, tonOrKg } from "@/lib/format";

const load = memo(300_000, async () => {
  const months = lastMonths(4);
  const [rows, sum] = await Promise.all([depositsByMonth({ months }), regionSummary({ months: months.slice(-1) })]);
  return { months, rows, sum };
});

/** Cuplikan dasbor daerah untuk halaman depan, memakai data yang sama dengan dasbor aslinya. */
export async function RegionPreview() {
  const { months, rows, sum } = await load();
  const byMonth = months.map((m) => ({ m, total: rows.filter((r) => r.month === m).reduce((a, r) => a + r.grams, 0), parts: MATERIALS.map((x) => ({ code: x.code, color: x.color, name: x.short, g: rows.filter((r) => r.month === m && r.code === x.code).reduce((a, r) => a + r.grams, 0) })) }));
  const max = Math.max(1, ...byMonth.map((b) => b.total));
  return (
    <figure className="rounded-[32px] bg-white p-6 shadow-lift ring-1 ring-line sm:p-8">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 pb-6"><span className="judul-3">Setoran per jenis</span><span className="text-[14px] text-slate">Kota Surabaya, 4 bulan terakhir</span></figcaption>
      <ul className="flex flex-col gap-4">
        {byMonth.map((b) => (
          <li key={b.m} className="grid grid-cols-[48px_1fr_72px] items-center gap-3">
            <span className="text-[14px] text-slate">{monthName(b.m, "short")}</span>
            <span className="flex h-5 gap-0.5" role="img" aria-label={b.parts.map((p) => `${p.name} ${tonOrKg(p.g)}`).join(", ")}>{b.parts.map((p) => <span key={p.code} className="h-full first:rounded-l-[4px] last:rounded-r-[4px]" style={{ width: `${(p.g / max) * 100}%`, background: p.color }} title={`${p.name}: ${tonOrKg(p.g)}`} />)}</span>
            <span className="num text-right text-[14px] font-semibold">{tonOrKg(b.total)}</span>
          </li>
        ))}
      </ul>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 pt-5 text-[13.5px] text-slate">{MATERIALS.map((m) => <li key={m.code} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: m.color }} aria-hidden />{m.short}</li>)}</ul>
      <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5">
        <div><dd className="num text-[22px] font-bold tracking-[-0.03em]">{share(sum.scaleShare)}</dd><dt className="text-[13.5px] text-slate">dari timbangan</dt></div>
        <div><dd className="num text-[22px] font-bold tracking-[-0.03em]">{sum.activeSuppliers}</dd><dt className="text-[13.5px] text-slate">pemasok aktif</dt></div>
        <div><dd className="num flex items-center gap-1.5 text-[22px] font-bold tracking-[-0.03em]"><CircleAlert className="size-4.5 text-amber" aria-hidden />{sum.openFlags}</dd><dt className="text-[13.5px] text-slate">perlu ditinjau</dt></div>
      </dl>
    </figure>
  );
}

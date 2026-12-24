import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHead, Figure, Section } from "@/components/app/app-head";
import { CustomerActions } from "@/components/seller/customer-actions";
import { MaterialImage, Tag } from "@/components/ui/bits";
import { cn } from "@/lib/cn";
import { customerDetail } from "@/lib/customers";
import { dateOnly, kg, rupiah, tonOrKg } from "@/lib/format";
import { material } from "@/lib/materials";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Nasabah" };
const KIND: Record<string, string> = { SETOR: "Setoran", TARIK: "Ditarik tunai", KOREKSI: "Koreksi" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { unit } = await pageUnit("PEMASOK");
  const c = await customerDetail(unit.id, (await params).id).catch(() => null);
  if (!c) notFound();
  return (
    <>
      <AppHead back={{ href: "/kelola/nasabah", label: "Semua nasabah" }} title={c.name}><span className="num">No. {c.number}, bergabung {dateOnly(c.joinedAt)}{c.phone ? `, ${c.phone}` : ""}</span></AppHead>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-7 rounded-[32px] rounded-tr-[96px] bg-lime-soft p-6 sm:p-9">
        <div><p className="text-slate">Tabungan</p><p className="num text-[clamp(2.6rem,6vw,4rem)] leading-none font-bold tracking-[-0.055em]">{rupiah(c.savingsRp)}</p></div>
        <div className="flex flex-wrap gap-2.5"><CustomerActions c={{ id: c.id, name: c.name, phone: c.phone, savingsRp: c.savingsRp }} /></div>
      </div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-5 pt-9 sm:grid-cols-3"><Figure value={tonOrKg(c.totalG)} label="disetor sejak awal" /><Figure value={c.deposits} label="kali setor" /><Figure value={rupiah(c.totalRp)} label="nilai semua setoran" /></dl>
      <div className="grid gap-x-14 lg:grid-cols-2">
        <Section title="Setoran" className="pt-14 first:pt-14">
          <ul className="border-t border-line">
            {c.recent.slice(0, 12).map((d) => (
              <li key={d.id} className="border-b border-line"><Link href={`/struk/${d.code}`} className="-mx-3 flex min-h-16 items-center gap-4 rounded-2xl px-3 py-2 hover:bg-mist"><span className={cn("h-10 w-13 shrink-0", d.voided && "opacity-50 grayscale")}><MaterialImage code={d.lines[0]?.materialCode ?? "PLASTIK_CAMPUR"} sizes="56px" /></span><span className="min-w-0 flex-1"><span className={cn("block font-semibold", d.voided && "line-through")}>{dateOnly(d.at)}</span><span className="block truncate text-[14.5px] text-slate">{d.lines.map((l) => material(l.materialCode).short).join(", ")}</span></span>{d.voided ? <Tag tone="merah">Batal</Tag> : <span className="num text-right"><b className="block">{kg(d.totalG)} kg</b><span className="text-[14.5px] text-slate">{rupiah(d.totalRp)}</span></span>}</Link></li>
            ))}
          </ul>
          {c.recent.length ? null : <p className="pt-3 text-slate">Belum ada setoran.</p>}
        </Section>
        <Section title="Buku tabungan" className="pt-14 first:pt-14">
          <ul className="border-t border-line">
            {c.savings.slice(0, 12).map((s) => <li key={s.id} className="num flex min-h-16 items-center justify-between gap-4 border-b border-line py-2"><span><span className="block font-semibold">{KIND[s.kind] ?? s.kind}</span><span className="block text-[14.5px] text-slate">{dateOnly(s.at)}{s.note ? `, ${s.note}` : ""}</span></span><span className="text-right"><b className={cn("block", s.deltaRp > 0 ? "text-leaf-deep" : "text-ink")}>{s.deltaRp > 0 ? "+" : "−"}{rupiah(Math.abs(s.deltaRp))}</b><span className="text-[14.5px] text-slate">sisa {rupiah(s.balanceRp)}</span></span></li>)}
          </ul>
          {c.savings.length ? null : <p className="pt-3 text-slate">Belum ada catatan tabungan.</p>}
        </Section>
      </div>
    </>
  );
}

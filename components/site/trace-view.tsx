import Link from "next/link";
import { ArrowDown, ArrowRight, CircleCheck, PackageCheck, Recycle, ShieldCheck, Truck } from "lucide-react";
import type { Party, Trace, TraceHop } from "@/lib/trace";
import { dateOnly, dateTime, gapText, kg, share, tonOrKg } from "@/lib/format";
import { DEPOSIT_SOURCE_LABEL, ORDER_LABEL, UNIT_TYPE_LABEL } from "@/lib/labels";
import { MaterialImage, SourceTag, Tag } from "@/components/ui/bits";
import { UNIT_ICON } from "./trace-journey";

function PartyLine({ u, label, base }: { u: Party; label: string; base: string | null }) {
  const Icon = UNIT_ICON[u.type] ?? Truck;
  const inner = <><span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-pine shadow-soft"><Icon className="size-5" aria-hidden /></span><span className="min-w-0"><span className="block text-[14px] text-slate">{label}</span><span className="block truncate font-semibold">{u.name}</span><span className="block text-[14px] text-slate">{UNIT_TYPE_LABEL[u.type]}, {u.district}</span></span></>;
  return u.type === "RECYCLER" || !base ? <div className="flex items-center gap-4">{inner}</div> : <Link href={`${base}/${u.code}`} className="flex items-center gap-4 hover:text-leaf">{inner}</Link>;
}

/** Satu resi asal dalam satu baris; rinciannya ada di halaman resi itu sendiri. */
function ParentRow({ h }: { h: TraceHop }) {
  const Icon = UNIT_ICON[h.from.type] ?? Truck;
  const sent = h.items.reduce((a, i) => a + (i.sentG ?? 0), 0), got = h.items.reduce((a, i) => a + (i.receivedG ?? 0), 0);
  const worst = h.items.find((i) => i.flagged) ?? h.items[0];
  return (
    <li className="border-b border-line-strong/60 last:border-0">
      <Link href={`/lacak/${h.code}`} className="group grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-4 sm:grid-cols-[48px_minmax(0,1.3fr)_1fr_auto]">
        <span className="grid size-12 place-items-center rounded-full bg-white text-pine shadow-soft"><Icon className="size-5" aria-hidden /></span>
        <span className="min-w-0"><span className="block truncate font-semibold group-hover:text-leaf">{h.from.name}</span><span className="num block text-[14px] text-slate">{h.code}, {dateOnly(h.receivedAt ?? h.sentAt)}</span></span>
        <span className="num text-[15.5px] max-sm:col-span-2 max-sm:col-start-2 max-sm:row-start-2"><b>{kg(sent, 1)} kg</b> <ArrowRight className="mx-1 inline size-3.5 text-slate" aria-label="diterima" /> <b>{h.receivedAt ? `${kg(got, 1)} kg` : "belum"}</b></span>
        {worst?.gapBp == null ? <Tag>Menunggu</Tag> : <Tag tone={worst.flagged ? "merah" : "hijau"}>{gapText(worst.gapBp)}</Tag>}
      </Link>
    </li>
  );
}

function Hop({ h, main, blind }: { h: TraceHop; main?: boolean; blind?: boolean }) {
  return (
    <div className={main ? "rounded-[32px] bg-lime-soft p-6 sm:p-8" : "rounded-[28px] bg-mist p-5 sm:p-6"}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-5">
        {main ? <p className="font-semibold">Resi ini</p> : <Link href={`/lacak/${h.code}`} className="num font-semibold text-leaf underline-offset-4 hover:underline">{h.code}</Link>}
        <p className="text-[14.5px] text-slate">{h.receivedAt ? `Diterima ${dateOnly(h.receivedAt)}` : h.sentAt ? `Berangkat ${dateOnly(h.sentAt)}` : `Dibuat ${dateOnly(h.createdAt)}`}</p>
      </div>
      <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]"><PartyLine u={h.from} label="Dikirim oleh" base="/pemasok" /><ArrowRight className="size-5 text-slate max-md:ml-4 max-md:rotate-90" aria-hidden /><PartyLine u={h.to} label="Diterima oleh" base="/pemasok" /></div>
      <ul className="mt-6 flex flex-col gap-3">
        {h.items.map((i) => (
          <li key={i.materialCode} className="grid grid-cols-[52px_1fr] items-center gap-x-4 gap-y-3 rounded-[22px] bg-white p-4 sm:grid-cols-[60px_1.2fr_1fr_1fr_auto]">
            <span className="h-11"><MaterialImage code={i.materialCode} sizes="64px" /></span>
            <span className="font-semibold">{i.name}</span>
            <Weight label="Saat dikirim" g={i.sentG} source={i.sentSource} empty={blind ? "Dibuka setelah diterima" : undefined} />
            <Weight label="Saat diterima" g={i.receivedG} source={i.receivedSource} />
            <span className="max-sm:col-span-2">{i.gapBp == null ? <Tag>Menunggu</Tag> : <Tag tone={i.flagged ? "merah" : "hijau"} title={`Batas ${gapText(i.toleranceBp).replace("+", "")}`}>Selisih {gapText(i.gapBp)}</Tag>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Weight = ({ label, g, source, empty = "Belum ditimbang" }: { label: string; g: number | null; source: string | null; empty?: string }) => (
  <span className="max-sm:col-span-2 max-sm:flex max-sm:items-center max-sm:justify-between"><span className="block text-[13.5px] text-slate">{label}</span>{g == null ? <span className="text-slate">{empty}</span> : <span className="num flex items-center gap-2 text-[18px] font-bold tracking-[-0.02em]">{kg(g, 1)} kg<SourceTag source={source} compact /></span>}</span>
);

/** Isi lengkap satu resi: status, dua kali timbang, rantai resi, dan asal setorannya. */
export function TraceView({ t }: { t: Trace }) {
  const steps = [{ icon: ShieldCheck, label: "Disetujui", at: t.createdAt }, { icon: Truck, label: "Dikirim", at: t.sentAt }, { icon: PackageCheck, label: "Diterima", at: t.receivedAt }];
  return (
    <div className="flex flex-col gap-14">
      <ol className="grid grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.label} className="relative flex flex-col items-center gap-2 text-center">
            {i ? <span aria-hidden className={`absolute top-6 right-1/2 h-1 w-full ${s.at ? "bg-brand" : "bg-ghost"}`} /> : null}
            <span className={`z-10 grid size-12 place-items-center rounded-full ${s.at ? "bg-leaf text-white" : "bg-ghost text-slate"}`}><s.icon className="size-5" aria-hidden /></span>
            <span className="font-semibold">{s.label}</span><span className="text-[13.5px] text-slate">{s.at ? dateTime(s.at) : "Belum"}</span>
          </li>
        ))}
      </ol>

      <section className="flex flex-col gap-3" aria-label="Rantai resi">
        <Hop h={t} main blind={t.blind} />
        {t.parents.length ? <>
          <p className="flex items-center gap-2 pt-6 text-[17px] font-semibold"><ArrowDown className="size-5 text-leaf" aria-hidden />Barangnya berasal dari {t.parents.length} resi sebelumnya</p>
          <ul className="rounded-[28px] bg-mist px-5 sm:px-7">{t.parents.map((p) => <ParentRow key={p.code} h={p} />)}</ul>
        </> : null}
        {t.children.length ? <><p className="pt-6 text-[17px] font-semibold">Dijual lagi lewat</p><ul className="flex flex-wrap gap-2">{t.children.map((c) => <li key={c.code}><Link href={`/lacak/${c.code}`} className="num flex min-h-11 items-center gap-2 rounded-full bg-mist px-4 font-semibold hover:bg-ghost">{c.code}<span className="font-medium text-slate">{tonOrKg(c.grams)} ke {c.to.name}</span></Link></li>)}</ul></> : null}
      </section>

      {t.origins.length ? (
        <section>
          <h2 className="judul-2 pb-2">Asal setoran</h2>
          <p className="pb-6 text-slate">{share(t.scaleShare)} beratnya dari timbangan terhubung. Nama penyetor tidak ditampilkan.</p>
          <ul className="grid gap-x-10 md:grid-cols-2">
            {t.origins.map((o) => (
              <li key={`${o.unit.code}${o.source}${o.sourceLabel ?? ""}`} className="flex items-center gap-4 border-b border-line py-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mint text-leaf"><Recycle className="size-5" aria-hidden /></span>
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{o.unit.name}</p><p className="text-[14px] text-slate">{DEPOSIT_SOURCE_LABEL[o.source] ?? o.source}{o.sourceLabel ? `: ${o.sourceLabel}` : ""}, {o.deposits} catatan, {dateOnly(o.from)}{dateOnly(o.from) === dateOnly(o.to) ? "" : ` sampai ${dateOnly(o.to)}`}</p></div>
                <p className="num text-right"><b className="block text-[17px]">{o.grams == null ? share(o.share) : tonOrKg(o.grams)}</b>{o.grams == null ? null : <span className="text-[13.5px] text-slate">{share(o.share)}</span>}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : <p className="flex items-center gap-2 text-slate"><CircleCheck className="size-5" aria-hidden />{ORDER_LABEL[t.orderStatus] ?? ""}. Asal setoran tampil setelah barangnya dikirim.</p>}
    </div>
  );
}

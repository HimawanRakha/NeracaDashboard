import Link from "next/link";
import { Camera } from "lucide-react";
import { AppHead, Section } from "@/components/app/app-head";
import { Ago, MaterialImage, MoistureTag, Shares, SourceTag, Tag, TierTag } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { dateOnly, dateTime, deltaWeight, kg, rupiah, tonOrKg } from "@/lib/format";
import { ENGINE_LABEL, MOVE_LABEL } from "@/lib/labels";
import { itemColor, material, type MaterialCode } from "@/lib/materials";
import type { StockDetail } from "@/lib/stock-detail";
import { PhotoThumbs } from "@/components/quality/photo-thumbs";
import { OpnameButton, PriceButton } from "./stock-actions";

function CheckRows({ rows }: { rows: StockDetail["checks"] }) {
  return <ul className="flex flex-col">{rows.map((c) => <li key={c.id} className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line py-2.5 last:border-0"><span className="w-28 text-[15px] font-semibold">{dateOnly(c.finishedAt)}</span><TierTag tier={c.tier} cleanPct={c.cleanPct} /><MoistureTag pct={c.moisturePct} /><span className="text-[14.5px] text-slate">{c.engine ? ENGINE_LABEL[c.engine] : ""}{c.corrected ? ", dikoreksi petugas" : ""}</span></li>)}</ul>;
}

export function StockDetailView({ d, code, base, showBuy = true }: { d: StockDetail; code: MaterialCode; base: string; showBuy?: boolean }) {
  const m = material(code), s = d.item;
  const free = Math.max(0, s.stockG - s.reservedG);
  const fresh = s.qualityAt && Date.now() - s.qualityAt.getTime() < 21 * 86_400_000;
  return (
    <>
      <AppHead back={{ href: `${base}/stok`, label: "Semua stok" }} title={m.name} />
      <div className="grid items-center gap-x-12 gap-y-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="mx-auto h-56 w-full max-w-[420px] md:h-72"><MaterialImage code={code} sizes="420px" priority /></div>
        <div>
          <p className="num text-[clamp(3rem,7vw,4.6rem)] leading-none font-bold tracking-[-0.055em]">{tonOrKg(s.stockG)}</p>
          <div aria-hidden className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded-full bg-ghost">{s.stockG ? <><span className="bg-brand" style={{ width: `${(free / s.stockG) * 100}%` }} /><span className="bg-ink" style={{ width: `${(s.reservedG / s.stockG) * 100}%` }} /></> : null}</div>
          <p className="num flex flex-wrap gap-x-6 gap-y-1 pt-3 text-[15px] text-slate"><span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-brand" aria-hidden />Bebas {tonOrKg(free)}</span><span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-ink" aria-hidden />Dipesan {tonOrKg(s.reservedG)}</span></p>
          <p className="num flex flex-wrap items-baseline gap-x-3 pt-6">{s.sellPriceRp ? <><b className="text-[26px] tracking-[-0.04em]">{rupiah(s.sellPriceRp)}</b><span className="text-slate">per kg, mulai {kg(s.minOrderG, 0)} kg</span></> : <span className="text-slate">Belum ada harga jual</span>}{s.sellPriceRp && !s.listed ? <Tag>Tidak tampil di pasar</Tag> : null}</p>
          <div className="flex gap-2.5 pt-6 max-sm:[&>button]:flex-1 max-sm:[&>button]:px-4"><PriceButton item={s} range={d.range} showBuy={showBuy} /><OpnameButton item={s} /></div>
        </div>
      </div>

      <Section title="Profil kualitas" className="pt-16" action={<ButtonLink href={`${base}/stok/${m.slug}/mutu`} variant={fresh ? "garis" : "utama"} icon={Camera}>Foto sampel</ButtonLink>}>
        {s.tier ? (
          <div className="grid gap-x-14 gap-y-7 rounded-[28px] bg-mist p-6 sm:p-8 md:grid-cols-[auto_minmax(0,1fr)]">
            <div><p className="num text-[64px] leading-none font-bold tracking-[-0.055em]">{s.cleanPct}<span className="text-[34px]">%</span></p><p className="pt-1 text-slate">bersih</p><div className="flex flex-wrap gap-1.5 pt-4"><TierTag tier={s.tier} className="bg-white" /><MoistureTag pct={s.moisturePct} /></div><p className="pt-4 text-[14.5px] text-slate">Sampel <Ago at={s.qualityAt} /></p><PhotoThumbs ids={d.checks[0]?.photos ?? []} title={`Sampel ${m.short}, ${dateOnly(s.qualityAt)}`} className="pt-3" /></div>
            <div className="flex flex-col gap-6">
              {s.colors.length ? <div><h3 className="pb-2.5 text-[15px] font-semibold">Warna</h3><Shares items={s.colors} colors={s.colors.map((c) => itemColor(c.name))} /></div> : null}
              {s.brands.length ? <div><h3 className="pb-2.5 text-[15px] font-semibold">Merek terbanyak</h3><Shares items={s.brands} /></div> : null}
              {!s.colors.length && !s.brands.length ? <CheckRows rows={d.checks.slice(0, 4)} /> : null}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[28px] bg-mist p-6 sm:p-8"><p className="max-w-[46ch] flex-1 text-slate">Belum ada foto sampel. Stok yang mutunya jelas lebih mudah dipilih pembeli.</p></div>
        )}
        {d.checks.length > 1 && (s.colors.length || s.brands.length) ? <div className="pt-3"><CheckRows rows={d.checks.slice(0, 4)} /></div> : null}
      </Section>

      <Section title="Pergerakan stok" className="pt-16">
        {d.moves.length ? (
          <ul className="border-t border-line">
            {d.moves.map((x) => {
              const label = x.refCode && x.refType === "SHIPMENT" ? <Link href={`/lacak/${x.refCode}`} className="num inline-block py-0.5 text-leaf underline-offset-4 hover:underline">{x.refCode}</Link> : x.refCode && x.refType === "DEPOSIT" ? <Link href={`/struk/${x.refCode}`} className="num inline-block py-0.5 text-leaf underline-offset-4 hover:underline">{x.refCode}</Link> : x.count > 1 ? `${x.count} setoran` : x.note;
              return (
                <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line py-3 sm:grid-cols-[minmax(0,1fr)_170px_130px_110px]">
                  <span className="min-w-0"><span className="font-semibold">{MOVE_LABEL[x.kind]}</span><span className="block truncate text-[14.5px] text-slate">{label}</span></span>
                  <span className="text-[14.5px] text-slate max-sm:order-3 max-sm:col-span-2">{x.count > 1 ? dateOnly(x.at) : dateTime(x.at)}</span>
                  <span className={cn("num flex items-center justify-end gap-2 font-bold", x.deltaG > 0 ? "text-leaf-deep" : "text-ink")}>{deltaWeight(x.deltaG)}<SourceTag source={x.weightSource} compact /></span>
                  <span className="num text-right text-[15px] text-slate max-sm:hidden">sisa {kg(x.balanceG, 1)}</span>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-slate">Belum ada pergerakan.</p>}
      </Section>
    </>
  );
}

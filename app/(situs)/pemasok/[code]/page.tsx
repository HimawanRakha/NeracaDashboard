import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, MapPin } from "lucide-react";
import { SellerStock } from "@/components/market/seller-stock";
import { PinMapLazy } from "@/components/map/pin-map-lazy";
import { MonthBars } from "@/components/charts/month-bars";
import { ScoreRing, Tag, VerifiedMark } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { ClosingCta } from "@/components/site/heads";
import { getSessionUser } from "@/lib/auth";
import { dateOnly, gapText, kg, monthName, tonOrKg } from "@/lib/format";
import { UNIT_TYPE_LABEL } from "@/lib/labels";
import { sellerProfile } from "@/lib/market";
import { viewerOf } from "@/lib/viewer";

type P = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await sellerProfile(decodeURIComponent((await params).code).toUpperCase());
  return p ? { title: p.unit.name, description: `Stok, mutu, dan keandalan ${p.unit.name} di ${p.unit.district}, Surabaya.` } : { title: "Pemasok tidak ditemukan" };
}

export default async function PemasokPage({ params }: P) {
  const user = await getSessionUser();
  const p = await sellerProfile(decodeURIComponent((await params).code).toUpperCase(), Boolean(user));
  if (!p) notFound();
  const viewer = await viewerOf(user);
  const { unit, reliability: r } = p;
  const total = p.months.reduce((a, m) => a + m.grams, 0);
  return (
    <>
      <div className="wadah pt-8 sm:pt-12">
        <Link href="/pasar" className="inline-flex min-h-10 items-center text-[15px] font-medium text-slate hover:text-ink">Pasar stok</Link>
        <div className="grid gap-10 pt-3 lg:grid-cols-[1.25fr_1fr] lg:items-center">
          <div className="flex flex-col gap-4">
            <h1 className="judul-1 text-pine">{unit.name} <VerifiedMark verified={Boolean(unit.verifiedAt)} className="size-[0.6em]" /></h1>
            <ul className="flex flex-wrap items-center gap-2">
              <li><Tag tone="gelap">{UNIT_TYPE_LABEL[unit.type]}</Tag></li>
              <li><Tag icon={MapPin}>{unit.district}</Tag></li>
              {unit.openHours ? <li><Tag icon={Clock}>{unit.openHours}</Tag></li> : null}
              {unit.isSample ? <li><Tag>Data contoh</Tag></li> : null}
            </ul>
            {unit.about ? <p className="max-w-[56ch] text-[17px] text-slate">{unit.about}</p> : null}
          </div>
          <section aria-labelledby="andal" className="flex items-center gap-6">
            <ScoreRing score={r.score} size={112} />
            <div className="min-w-0 flex-1">
              <h2 id="andal" className="pb-2 font-semibold">Nilai keandalan</h2>
              <ul className="flex flex-col gap-2">
                {r.parts.map((x) => (
                  <li key={x.key} title={x.text} className="grid grid-cols-[1fr_84px] items-center gap-3 text-[14.5px]">
                    <span><span className="block leading-tight">{x.label}</span><span className="text-[13px] text-slate">{x.text}</span></span>
                    <span className="h-2 overflow-hidden rounded-full bg-ghost" role="img" aria-label={`${x.points} dari ${x.max}`}><span className="block h-full rounded-full bg-brand" style={{ width: `${(x.points / x.max) * 100}%` }} /></span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>

      <section className="wadah pt-14" aria-labelledby="stok"><h2 id="stok" className="judul-2 pb-4">Stok per jenis</h2><SellerStock offers={p.offers} viewer={viewer} photos={p.photos} /></section>

      <section className="wadah grid gap-12 pt-20 lg:grid-cols-2">
        <div>
          <h2 className="judul-3">Barang masuk per bulan</h2>
          <p className="pb-5 text-[15px] text-slate">{tonOrKg(total)} dalam {p.months.length} bulan</p>
          <MonthBars data={p.months.map((m) => ({ label: monthName(m.month, "short"), full: monthName(m.month), value: m.grams }))} />
        </div>
        <div><h2 className="judul-3 pb-5">Lokasi</h2><PinMapLazy pins={[{ id: unit.id, lat: unit.lat, lng: unit.lng, label: unit.name }]} zoom={14} className="h-[260px]" /><p className="pt-3 text-[15px] text-slate">{unit.address}</p></div>
      </section>

      {p.shipments.length ? (
        <section className="wadah pt-20">
          <h2 className="judul-3 pb-3">Kiriman terakhir</h2>
          <ul>
            {p.shipments.map((s) => (
              <li key={s.code} className="border-b border-line last:border-0">
                <Link href={`/lacak/${s.code}`} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 rounded-2xl px-2 py-3.5 transition-colors hover:bg-mist sm:grid-cols-[150px_1fr_160px_110px]">
                  <span className="num font-semibold">{s.code}</span>
                  <span className="truncate text-[15px] text-slate max-sm:col-span-2 max-sm:row-start-2">ke {s.buyer.name}, {dateOnly(s.receivedAt)}</span>
                  <span className="num text-right text-[15px] max-sm:hidden">{s.items.map((i) => `${kg(i.receivedG, 0)} kg ${i.name}`).join(", ")}</span>
                  <span className="justify-self-end">{s.items.some((i) => i.flagged) ? <Tag tone="merah">Selisih {gapText(s.items.find((i) => i.flagged)!.gapBp)}</Tag> : <Tag tone="hijau">Berat cocok</Tag>}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {viewer.role ? <div className="pt-16" /> : <ClosingCta title={`Pesan stok ${unit.name}`} image="truk" action={<><ButtonLink href="/daftar/pengepul" size="l" arrow>Daftar sebagai pembeli</ButtonLink><ButtonLink href="/pasar" size="l" variant="putih">Lihat pemasok lain</ButtonLink></>} />}
    </>
  );
}

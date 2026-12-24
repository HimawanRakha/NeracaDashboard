import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, ClipboardCheck, Factory, MapPinned, PackageCheck, QrCode, Repeat2, Search, ShoppingCart, Sparkles, Warehouse } from "lucide-react";
import { RouteMap } from "@/components/map/route-map";
import { ClosingCta, GhostHead } from "@/components/site/heads";
import { IconPoints, MiniSteps } from "@/components/site/icon-points";
import { RoleHero } from "@/components/site/role-hero";
import { MaterialImage, MoistureTag, ScoreRing, Tag, TierTag, VerifiedMark } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { kmText, rupiah, tonOrKg } from "@/lib/format";
import { district } from "@/lib/geo";
import { sellerProfile } from "@/lib/market";
import { activeRules } from "@/lib/rules";
import { material } from "@/lib/materials";
import { publicOffers, sampleRecommendation, SHOWCASE_NEED } from "@/lib/showcase";

export const metadata: Metadata = { title: "Untuk pengepul dan recycler", description: "Cari stok per jenis, dapatkan gabungan pemasok dan rute termurah, dan lacak asal materialnya." };

export default async function UntukPembeli() {
  const [rec, offers, rules] = await Promise.all([sampleRecommendation(), publicOffers(), activeRules()]);
  const plan = rec.plans[0];
  const at = district(SHOWCASE_NEED.district)!;
  // Contoh kartu: stok kardus dari pemasok dengan nilai keandalan tertinggi.
  const best = [...offers].filter((o) => o.sellerType !== "PENGEPUL" && o.moisturePct != null && o.cleanPct != null).sort((a, b) => b.reliability - a.reliability)[0];
  const profile = best ? await sellerProfile(best.sellerCode) : null;
  return (
    <>
      <RoleHero eyebrow="Untuk pengepul dan recycler" title="Bahan baku yang jelas mutunya dan asalnya" image="truk" action={<><ButtonLink href="/pasar" size="l" arrow>Cari stok</ButtonLink><ButtonLink href="/rekomendasi" size="l" variant="putih">Coba rekomendasi</ButtonLink></>}>
        Tulis jenis dan beratnya. Sistem menggabungkan beberapa pemasok dan menyusun rute jemput dengan biaya terkecil.
      </RoleHero>

      {plan ? (
        <section className="mt-20 bg-mist sm:mt-28">
          <div className="wadah grid gap-10 py-20 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <Reveal><RouteMap origin={{ id: "gudang", label: `Gudang di ${SHOWCASE_NEED.district}`, ...at }} stops={plan.stops.map((s) => ({ id: s.id, label: rec.suppliers[s.id].name, lat: rec.suppliers[s.id].lat, lng: rec.suppliers[s.id].lng }))} others={rec.others.map((o) => ({ id: o.id, label: o.name, lat: o.lat, lng: o.lng }))} /></Reveal>
            <Reveal delay={90} className="flex flex-col items-start gap-5">
              <h2 className="judul-2">{tonOrKg(SHOWCASE_NEED.needG)} dari {plan.stops.length} pemasok, sekali jalan</h2>
              <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-5">
                <div><dt className="text-[14.5px] text-slate">Barang</dt><dd className="num text-[22px] font-bold tracking-[-0.03em]">{rupiah(plan.goodsRp)}</dd></div>
                <div><dt className="text-[14.5px] text-slate">Ongkos jemput</dt><dd className="num text-[22px] font-bold tracking-[-0.03em]">{rupiah(plan.transportRp)}</dd></div>
                <div><dt className="text-[14.5px] text-slate">Jarak</dt><dd className="num text-[22px] font-bold tracking-[-0.03em]">{kmText(plan.distanceKm)}</dd></div>
                {rec.manualRp && rec.manualRp > plan.totalRp ? <div><dt className="text-[14.5px] text-slate">Lebih hemat dari urutan terdekat</dt><dd className="num text-[22px] font-bold tracking-[-0.03em] text-leaf">{rupiah(rec.manualRp - plan.totalRp)}</dd></div> : null}
              </dl>
              <ButtonLink href="/rekomendasi" size="l" arrow>Hitung kebutuhanku</ButtonLink>
            </Reveal>
          </div>
        </section>
      ) : null}

      {best && profile ? (
        <section className="wadah pt-24 sm:pt-32">
          <GhostHead ghost="Mutu tertulis" title="Tahu isinya sebelum truk berangkat">Setiap stok membawa hasil penilaian sampel, kadar air untuk kardus, dan nilai keandalan pemasoknya.</GhostHead>
          <Reveal className="mt-12 grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
            <div className="mx-auto h-[300px] w-full max-w-[420px]"><MaterialImage code={best.materialCode} sizes="420px" className="paralaks-balik" /></div>
            <div className="flex flex-col gap-6">
              <div><p className="text-[24px] font-semibold tracking-[-0.03em]">{material(best.materialCode).name}</p><Link href={`/pemasok/${best.sellerCode}`} className="inline-flex min-h-11 items-center gap-1.5 text-slate hover:text-ink">{best.sellerName}<VerifiedMark verified={best.verified} />, {best.district}<ArrowRight className="size-4" aria-hidden /></Link></div>
              <div className="flex flex-wrap gap-2"><TierTag tier={best.tier} cleanPct={best.cleanPct} /><MoistureTag pct={best.moisturePct} /></div>
              <div className="flex items-center gap-6 border-t border-line pt-6">
                <ScoreRing score={profile.reliability.score} size={92} />
                <ul className="grid flex-1 gap-2.5">{profile.reliability.parts.map((p) => <li key={p.key} className="grid grid-cols-[1fr_96px] items-center gap-3 text-[15px]"><span>{p.label}</span><span className="h-2 overflow-hidden rounded-full bg-ghost" role="img" aria-label={`${p.points} dari ${p.max}`}><span className="block h-full rounded-full bg-brand" style={{ width: `${(p.points / p.max) * 100}%` }} /></span></li>)}</ul>
              </div>
            </div>
          </Reveal>
        </section>
      ) : null}

      <section className="wadah pt-24 sm:pt-32">
        <h2 className="judul-2 pb-12">Dari cari sampai terima</h2>
        <MiniSteps items={[
          { icon: Search, title: "Cari", text: "Lihat stok dan harga tanpa akun." },
          { icon: ShoppingCart, title: "Pesan", text: "Daftar saat memesan. Pemasok menyetujui, resi QR terbit." },
          { icon: MapPinned, title: "Jemput", text: "Urutan jalannya sudah tersusun di rencana." },
          { icon: PackageCheck, title: "Terima", text: "Pindai resi, timbang, bayar sesuai berat diterima." },
        ]} />
      </section>

      <section className="wadah grid gap-5 pt-24 sm:pt-32 lg:grid-cols-2">
        <Reveal className="flex flex-col gap-6 rounded-[36px] rounded-tl-[110px] bg-lime-soft px-8 py-12 sm:px-12">
          <span className="grid size-14 place-items-center rounded-full bg-white text-leaf"><Warehouse className="size-6" aria-hidden /></span>
          <h2 className="judul-2 text-pine">Pengepul</h2>
          <IconPoints cols="grid-cols-1" items={[{ icon: Repeat2, title: "Jual lagi ke recycler", text: "Resi barunya merujuk ke resi pembelianmu." }, { icon: ClipboardCheck, title: "Catat barang dari luar", text: "Diberi label sumber supaya asalnya tetap jujur." }]} />
          <ButtonLink href="/daftar/pengepul" size="l" arrow className="mt-auto self-start">Daftar sebagai pengepul</ButtonLink>
        </Reveal>
        <Reveal delay={90} className="flex flex-col gap-6 rounded-[36px] rounded-tr-[110px] bg-mist px-8 py-12 sm:px-12">
          <span className="grid size-14 place-items-center rounded-full bg-white text-leaf"><Factory className="size-6" aria-hidden /></span>
          <h2 className="judul-2 text-pine">Recycler</h2>
          <IconPoints cols="grid-cols-1" items={[{ icon: QrCode, title: "Asal material per resi", text: "Bukti sampai bank sampah asalnya." }, { icon: CalendarClock, title: "Pesan stok yang akan masuk", text: "Perkiraan dihitung dari riwayat setoran." }]} />
          <ButtonLink href="/daftar/recycler" size="l" arrow className="mt-auto self-start">Daftar sebagai recycler</ButtonLink>
        </Reveal>
      </section>

      <section className="wadah pt-24 sm:pt-32">
        <GhostHead ghost="Biaya" title="Bayar setelah barangnya diterima">Mencari stok dan menghitung rekomendasi tidak dipungut biaya.</GhostHead>
        <Reveal className="mt-12 grid gap-x-14 gap-y-10 lg:grid-cols-2">
          <div className="border-t-2 border-ink pt-6"><p className="num text-[clamp(3.4rem,7vw,5.4rem)] leading-none font-bold tracking-[-0.06em] text-leaf">{(rules.serviceFeeBp / 100).toLocaleString("id-ID")}%</p><h3 className="judul-3 flex flex-wrap items-center gap-3 pt-4">Biaya layanan<Tag tone="limau">Tarif awal</Tag></h3><p className="max-w-[44ch] pt-1.5 text-slate">Dari nilai barang, untuk setiap pesanan yang selesai diterima.</p></div>
          <div className="border-t-2 border-ink pt-6"><p className="text-[clamp(3.4rem,7vw,5.4rem)] leading-none font-bold tracking-[-0.06em] text-leaf">Gratis</p><h3 className="judul-3 flex flex-wrap items-center gap-3 pt-4">Langganan rekomendasi<Tag tone="limau">Selama uji coba</Tag></h3><p className="max-w-[44ch] pt-1.5 text-slate">Gabungan pemasok, perkiraan stok, dan nilai keandalan. Tarif setelah uji coba belum ditetapkan.</p></div>
        </Reveal>
      </section>

      <ClosingCta image="langkah/rute" title="Butuh berapa kilo minggu ini?" action={<><ButtonLink href="/pasar" size="l" arrow>Cari stok</ButtonLink><ButtonLink href="/rekomendasi" size="l" variant="putih" icon={Sparkles}>Coba rekomendasi</ButtonLink></>} />
    </>
  );
}

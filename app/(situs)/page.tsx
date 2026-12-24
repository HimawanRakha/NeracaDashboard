import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Boxes, ChartNoAxesColumn, MapPin, QrCode, Scale, Sparkles, Truck } from "lucide-react";
import { ClosingCta, GhostHead } from "@/components/site/heads";
import { HeroSearch } from "@/components/site/hero-search";
import { PriceCalculator } from "@/components/site/price-calculator";
import { StepsScroll } from "@/components/site/steps";
import { TraceBox } from "@/components/site/trace-box";
import { TraceJourney } from "@/components/site/trace-journey";
import { RegionPreview } from "@/components/site/region-preview";
import { RouteMap } from "@/components/map/route-map";
import { MaterialImage, SampleBadge } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { CountUp, Reveal } from "@/components/ui/reveal";
import { kmText, monthName, rupiah, tonOrKg } from "@/lib/format";
import { GAMBAR } from "@/lib/gambar";
import { district } from "@/lib/geo";
import { liveNumbers } from "@/lib/live";
import { material } from "@/lib/materials";
import { publicOffers, publicPrices, publicSummary, sampleRecommendation, sampleTrace, SHOWCASE_NEED } from "@/lib/showcase";

export default async function Beranda() {
  const [live, summary, prices, offers, rec, trace] = await Promise.all([liveNumbers(), publicSummary(), publicPrices(), publicOffers(), sampleRecommendation(), sampleTrace()]);
  const clean = offers.filter((o) => o.materialCode === "PET_BENING" && o.cleanPct != null).sort((a, b) => b.cleanPct! - a.cleanPct!)[0];
  const plan = rec.plans[0];
  const at = district(SHOWCASE_NEED.district)!;
  const ton = live.monthG >= 1_000_000;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="wadah flex flex-col items-center pt-8 text-center sm:pt-12">
          <p className="flex h-10 animate-naik items-center gap-2 rounded-full bg-white px-4 text-[14px] font-medium shadow-soft ring-1 ring-line">
            <Scale className="size-4 text-leaf" aria-hidden /><ArrowRight className="size-3.5 text-slate" aria-hidden /><Boxes className="size-4 text-leaf" aria-hidden />
            <span className="whitespace-nowrap">Pasar sampah terpilah {live.hasSample ? "(data contoh)" : "Surabaya"}</span>
            <ArrowRight className="hidden size-3.5 text-slate sm:block" aria-hidden /><QrCode className="hidden size-4 text-leaf sm:block" aria-hidden />
          </p>
          <h1 className="judul-1 mt-5 max-w-[1040px] animate-naik text-pine [animation-delay:60ms]">Jual beli sampah terpilah per jenis, dengan jejak yang bisa dicek</h1>
          <p className="mt-5 max-w-[56ch] animate-naik text-[17px] text-slate [animation-delay:120ms] sm:text-[18px]">Bank sampah dan TPS3R menjual, pengepul dan recycler membeli. Setiap kiriman membawa satu resi QR.</p>
          <div className="mt-7 flex w-full animate-naik flex-wrap items-center justify-center gap-3 [animation-delay:180ms]">
            <HeroSearch />
            <ButtonLink href="/daftar/pemasok" variant="putih" size="m" arrow className="h-[56px]">Daftarkan bank sampah</ButtonLink>
          </div>
        </div>

        <div className="relative mx-auto mt-2 w-full max-w-[1500px] sm:-mt-2">
          <div className="hero-turun relative">
            <Image src={GAMBAR.hero.src} width={GAMBAR.hero.width} height={GAMBAR.hero.height} alt="Ilustrasi 3D bank sampah: meja timbang, tumpukan botol dan kardus yang sudah dipres, dan truk pengangkut" priority sizes="(min-width:1500px) 1500px, 100vw" className="hidden h-auto w-full animate-muncul sm:block" />
            <Image src={GAMBAR["hero-hp"].src} width={GAMBAR["hero-hp"].width} height={GAMBAR["hero-hp"].height} alt="Ilustrasi 3D bank sampah" priority sizes="100vw" className="h-auto w-[112%] max-w-none -translate-x-[5%] animate-muncul sm:hidden" />
            <HeroChip className="top-[78%] left-[41%]" icon={Scale} label="Timbangan terhubung" />
            {clean ? <HeroChip className="top-[50%] left-[59%]" icon={Sparkles} label={`PET bening, ${clean.cleanPct}% bersih`} /> : null}
            <HeroChip className="top-[70%] left-[76%]" icon={QrCode} label="Satu kiriman, satu resi" />
          </div>
          <div className="pointer-events-none absolute bottom-[12%] left-[3%] hidden flex-col items-center gap-2 text-center text-[15px] font-medium xl:flex">
            <span className="grid size-11 place-items-center rounded-full bg-white text-leaf shadow-lift"><MapPin className="size-5" aria-hidden /></span>Kota Surabaya
          </div>
        </div>
      </section>

      {/* Angka langsung */}
      <section aria-label="Angka hari ini" className="wadah">
        <Reveal className="grid grid-cols-2 gap-y-8 border-t border-line pt-8 lg:grid-cols-[repeat(4,1fr)_auto] lg:items-end">
          <Stat label={`Tercatat ${monthName(live.month).split(" ")[0]}`}><CountUp value={ton ? live.monthG / 1e6 : live.monthG / 1000} digits={ton ? 1 : 0} suffix={ton ? " ton" : " kg"} /></Stat>
          <Stat label="Pemasok aktif"><CountUp value={live.suppliers} /></Stat>
          <Stat label="Kiriman ber-resi"><CountUp value={live.shipments} /></Stat>
          <Stat label="Dari timbangan terhubung"><CountUp value={Math.round(live.scaleShare * 100)} suffix="%" /></Stat>
          <ButtonLink href="/data-daerah" variant="halus" size="s" arrow className="col-span-2 justify-self-start lg:col-span-1 lg:justify-self-end">Lihat data daerah</ButtonLink>
        </Reveal>
      </section>

      {/* Stok hari ini: gaya potongan material tanpa kotak */}
      <section className="wadah pt-28" aria-labelledby="stok-hari-ini">
        <GhostHead ghost="Stok hari ini" title="Enam jenis, harga terbuka" action={<ButtonLink href="/pasar" variant="gelap" arrow>Buka pasar stok</ButtonLink>}>
          <span id="stok-hari-ini">Siapa pun bisa melihat stok dan harga tanpa akun.</span>
        </GhostHead>
        <ul className="mt-12 grid grid-cols-2 gap-x-4 gap-y-12 sm:grid-cols-3">
          {summary.map((s, i) => {
            const m = material(s.code);
            return (
              <Reveal as="li" key={s.code} delay={(i % 3) * 90}>
                <Link href={`/pasar?jenis=${m.slug}`} className="group flex flex-col items-center rounded-[32px] text-center">
                  <span className={`${i % 2 ? "paralaks" : "paralaks-balik"} h-[150px] w-full sm:h-[230px]`}><MaterialImage code={s.code} sizes="(min-width:1024px) 380px, 45vw" className="transition-transform duration-500 ease-out-soft group-hover:scale-[1.05]" /></span>
                  <span className="pt-8 text-[18px] font-semibold tracking-[-0.02em] sm:text-[21px]">{m.name}</span>
                  <span className="num pt-0.5 text-[15px] text-slate">{s.priceFromRp ? <>mulai <b className="text-leaf">{rupiah(s.priceFromRp)}</b>/kg</> : "belum ada stok"}</span>
                  <span className="num text-[14px] text-slate">{s.suppliers ? `${tonOrKg(s.totalG)} di ${s.suppliers} pemasok` : m.examples}</span>
                </Link>
              </Reveal>
            );
          })}
        </ul>
      </section>

      {/* Cara kerja */}
      <section className="wadah pt-28" id="cara-kerja">
        <Reveal className="mx-auto flex max-w-[640px] flex-col items-center gap-3 text-center"><h2 className="judul-2">Dari meja timbang sampai pabrik</h2><p className="text-[17px] text-slate">Empat langkah, satu catatan yang sama untuk semua pihak.</p></Reveal>
        <div className="pt-8 lg:pt-0"><StepsScroll /></div>
      </section>

      {/* Untuk pemasok */}
      <section className="mt-24 bg-mist">
        <div className="wadah grid gap-12 py-24 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
          <Reveal className="flex flex-col items-start gap-5">
            <p className="font-semibold text-leaf">Untuk bank sampah dan TPS3R</p>
            <h2 className="judul-2">Berapa harga stokmu di daerah ini?</h2>
            <p className="max-w-[44ch] text-[17px] text-slate">Rentang harga diambil dari transaksi yang sudah selesai di Surabaya. Timbangan digital bisa menyusul, beratnya boleh diketik dulu.</p>
            <ButtonLink href="/daftar/pemasok" size="l" arrow className="mt-2">Daftarkan bank sampah</ButtonLink>
          </Reveal>
          <Reveal delay={100} className="rounded-[32px] bg-white p-5 shadow-soft sm:p-8"><PriceCalculator prices={prices} /></Reveal>
        </div>
      </section>

      {/* Untuk pembeli */}
      {plan ? (
        <section className="wadah grid gap-12 py-28 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <Reveal className="order-2 lg:order-1">
            <RouteMap origin={{ id: "gudang", label: `Gudang di ${SHOWCASE_NEED.district}`, ...at }} stops={plan.stops.map((s) => ({ id: s.id, label: rec.suppliers[s.id].name, lat: rec.suppliers[s.id].lat, lng: rec.suppliers[s.id].lng }))} others={rec.others.map((o) => ({ id: o.id, label: o.name, lat: o.lat, lng: o.lng }))} />
          </Reveal>
          <Reveal delay={80} className="order-1 flex flex-col items-start gap-5 lg:order-2">
            <p className="font-semibold text-leaf">Untuk pengepul dan recycler</p>
            <h2 className="judul-2">Tulis kebutuhanmu, rutenya disusun otomatis</h2>
            <p className="max-w-[46ch] text-[17px] text-slate">Contoh: {tonOrKg(SHOWCASE_NEED.needG)} {material(SHOWCASE_NEED.materialCode).short} untuk gudang di {SHOWCASE_NEED.district}.</p>
            <ol className="w-full">
              {plan.stops.map((s) => (
                <li key={s.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                  <span className="num grid size-7 shrink-0 place-items-center rounded-full bg-leaf text-[13px] font-bold text-white">{s.seq}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{rec.suppliers[s.id].name}</span>
                  <span className="num font-semibold">{tonOrKg(s.weightG)}</span>
                </li>
              ))}
            </ol>
            <dl className="flex flex-wrap gap-x-8 gap-y-3">
              <div><dt className="text-[14px] text-slate">Total sampai gudang</dt><dd className="num text-[24px] font-bold tracking-[-0.03em]">{rupiah(plan.totalRp)}</dd></div>
              <div><dt className="text-[14px] text-slate">Jarak</dt><dd className="num text-[24px] font-bold tracking-[-0.03em]">{kmText(plan.distanceKm)}</dd></div>
              {rec.manualRp && rec.manualRp > plan.totalRp ? <div><dt className="text-[14px] text-slate">Lebih hemat dari urutan terdekat</dt><dd className="num text-[24px] font-bold tracking-[-0.03em] text-leaf">{rupiah(rec.manualRp - plan.totalRp)}</dd></div> : null}
            </dl>
            <ButtonLink href="/rekomendasi" size="l" arrow className="mt-1">Coba rekomendasi</ButtonLink>
          </Reveal>
        </section>
      ) : null}

      {/* Lacak resi */}
      <section className="bg-mist">
        <div className="wadah py-24">
          <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
            <Reveal className="flex flex-col items-start gap-5">
              <h2 className="judul-2">Satu resi, terlihat sampai asalnya</h2>
              <p className="max-w-[44ch] text-[17px] text-slate">Masukkan kode di stiker, atau pindai QR-nya dengan kamera HP. Tanpa akun, dan data nasabah tidak ikut tampil.</p>
              <TraceBox example={trace?.code} />
            </Reveal>
            <Reveal delay={80}><Image src={GAMBAR.truk.src} width={GAMBAR.truk.width} height={GAMBAR.truk.height} alt="" sizes="(min-width:1024px) 560px, 90vw" className="paralaks-balik mx-auto h-auto w-full max-w-[560px]" /></Reveal>
          </div>
          {trace ? <Reveal className="mt-10"><TraceJourney trace={trace} /></Reveal> : null}
        </div>
      </section>

      {/* Untuk pemerintah */}
      <section className="wadah grid gap-12 py-28 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
        <Reveal className="flex flex-col items-start gap-5">
          <p className="font-semibold text-leaf">Untuk pemerintah daerah</p>
          <h2 className="judul-2">Laporan kota tanpa input ulang</h2>
          <p className="max-w-[44ch] text-[17px] text-slate">DLH melihat aliran per jenis, stok pemasok, dan selisih resi yang perlu ditinjau. Laporannya siap untuk SIPSN.</p>
          <ButtonLink href="/daftar/pemerintah" size="l" arrow className="mt-2">Minta akses dasbor</ButtonLink>
        </Reveal>
        <Reveal delay={80}><RegionPreview /></Reveal>
      </section>

      <ClosingCta image="langkah/timbang" title="Mulai dari stok yang sudah ada di gudangmu" action={<><ButtonLink href="/daftar/pemasok" size="l" arrow>Daftarkan bank sampah</ButtonLink><ButtonLink href="/pasar" size="l" variant="putih" icon={Truck}>Cari stok</ButtonLink><ButtonLink href="/daftar/pemerintah" size="l" variant="putih" icon={ChartNoAxesColumn}>Minta akses dasbor</ButtonLink></>}>
        Pendaftaran lembaga gratis. {live.hasSample ? <SampleBadge className="ml-1 align-middle" /> : null}
      </ClosingCta>
    </>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return <p className="flex flex-col-reverse"><span className="text-[14.5px] text-slate">{label}</span><span className="text-[clamp(1.7rem,3vw,2.4rem)] leading-tight font-bold tracking-[-0.045em]">{children}</span></p>;
}

function HeroChip({ icon: Icon, label, className }: { icon: typeof Scale; label: string; className: string }) {
  return (
    <p className={`absolute hidden animate-naik items-center gap-2.5 rounded-full bg-white/92 py-1.5 pr-4 pl-1.5 text-[14px] font-semibold shadow-lift backdrop-blur-md [animation-delay:500ms] md:flex ${className}`}>
      <span className="grid size-8 place-items-center rounded-full bg-leaf text-white"><Icon className="size-4" aria-hidden /></span>{label}
    </p>
  );
}

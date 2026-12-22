import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Camera, CopyX, Hand, LockKeyhole, Printer, RefreshCcw, Scale, ScanLine, Search, ShoppingBag } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import type { RoleName } from "@/lib/access";
import { marketOverview } from "@/lib/market/overview";
import { cameraAgrees, material } from "@/lib/market/catalog";
import { rupiah } from "@/lib/format";
import { LandingFooter, LandingHeader } from "@/components/landing/landing-chrome";
import { RealScale } from "@/components/landing/real-scale";
import { CameraScene, type CameraSceneItem } from "@/components/landing/camera-scene";
import { CameraAnim, PayAnim, PickupAnim, ScaleAnim } from "@/components/landing/feature-anims";

export const metadata: Metadata = {
  title: { absolute: "CycleSale: pasar sampah terpilah yang beratnya terbukti" },
  description: "Pengepul dan recycler membeli material terpilah dari TPS3R dan bank sampah. Ditimbang timbangan pintar, dicek kamera, dan ditimbang ulang saat diambil.",
};
export const dynamic = "force-dynamic";

const FEATURES = [
  { Anim: ScaleAnim, title: "Ditimbang timbangan pintar", text: "Berat dicatat langsung dari alat saat angkanya diam, bukan diketik kasir." },
  { Anim: CameraAnim, title: "Jenisnya dicek kamera", text: "Foto karung dibaca kamera. Bila ragu, operator yang memilih jenisnya." },
  { Anim: PickupAnim, title: "Pesan, lalu ambil di TPS", text: "Pilih toko terdekat, pilih tanggal, dan ambil sendiri tanpa ongkos kirim." },
  { Anim: PayAnim, title: "Bayar sesuai berat akhir", text: "Karung ditimbang lagi di kasir di depan Anda. Yang dibayar berat saat itu." },
];

function priceFrom(min: number | null) {
  return min === null ? "Sedang kosong" : `mulai ${rupiah(min)}/kg`;
}

export default async function Beranda() {
  const user = await getSessionUser();
  const role = (user?.role as RoleName) ?? null;
  const o = await marketOverview();
  const f = o.featured;
  const fm = f ? material(f.category) : null;

  // Adegan kamera: satu karung yang kamera yakini, satu karung yang membuat kamera ragu. Angka dari barang asli.
  const camItems: CameraSceneItem[] = [];
  if (f?.cvTop?.length && fm) camItems.push({ code: f.category, top: f.cvTop.slice(0, 3).map((t) => ({ label: material(t.label).label, p: t.p })), auto: true, chosen: fm.label });
  const doubtItem = o.items.find((i) => i.cvTop?.length && !cameraAgrees(i.cvTop, i.category).agrees);
  if (doubtItem?.cvTop?.length)
    camItems.push({ code: doubtItem.category, top: doubtItem.cvTop.slice(0, 3).map((t) => ({ label: material(t.label).label, p: t.p })), auto: false, chosen: material(doubtItem.category).label });

  const camPct = o.items.length ? Math.round((100 * o.items.filter((i) => cameraAgrees(i.cvTop, i.category).agrees).length) / o.items.length) : 0;

  // Karung yang bergantian ditimbang di animasi: satu per jenis, berat asli dari etalase.
  const seenCat = new Set<string>();
  const weighed = o.items
    .filter((i) => (seenCat.has(i.category) ? false : (seenCat.add(i.category), true)))
    .slice(0, 5)
    .map((i) => ({ g: i.weightG, color: material(i.category).color, label: material(i.category).label }));
  if (f && fm) weighed.unshift({ g: f.weightG, color: fm.color, label: fm.label });

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <LandingHeader role={role} />

      <main className="flex flex-col overflow-x-clip">
        {/* ── Pembuka: langsung ke pasar ───────────────────────────── */}
        <section id="beranda" className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-forest-2 pt-28 pb-14 text-paper md:pb-20">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/foto/toko/toko-6.webp" alt="" fetchPriority="high" className="nrc-settle absolute inset-0 -z-10 h-full w-full object-cover object-[50%_60%]" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(6,35,29,0.6)_0%,transparent_22%,rgba(6,35,29,0.35)_50%,rgba(6,35,29,0.92)_100%)]" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(6,35,29,0.6)_0%,transparent_60%)]" />

          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-7 px-5 md:px-8">
            <h1 className="h-hero max-w-[12ch] lg:max-w-[16ch]">Beli sampah terpilah yang beratnya sudah terbukti.</h1>
            <p className="max-w-[56ch] text-[17px] leading-relaxed text-[#e6f0ea] md:text-[18px]">
              CycleSale adalah pasar online untuk pengepul dan recycler. Botol, kardus, plastik keras, dan logam dijual langsung oleh TPS3R dan bank sampah di Sidoarjo.
            </p>

            <div className="flex w-full max-w-[940px] flex-col gap-3 md:flex-row md:items-center">
              <Link
                href="/pasar"
                className="flex h-16 shrink-0 items-center justify-center gap-3 rounded-pill bg-lime px-9 text-[19px] font-bold text-forest shadow-[0_18px_44px_-16px_rgba(227,239,38,0.6)] transition-colors hover:bg-paper md:h-[72px] md:px-11 md:text-[21px]"
              >
                <ShoppingBag aria-hidden="true" className="h-6 w-6" /> Buka pasar
              </Link>
              <form action="/cari" role="search" className="flex h-16 w-full items-center gap-2 rounded-pill bg-paper p-1.5 md:h-[72px] md:flex-1">
                <label htmlFor="cari-beranda" className="sr-only">
                  Cari barang di pasar
                </label>
                <Search aria-hidden="true" className="ml-3.5 h-5 w-5 shrink-0 text-graphite" />
                <input id="cari-beranda" name="q" type="search" placeholder="Cari botol, kardus, logam" className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-mute" />
                <button type="submit" className="flex h-full shrink-0 cursor-pointer items-center rounded-pill bg-forest px-6 text-[16px] font-semibold text-paper hover:bg-leaf">
                  Cari
                </button>
              </form>
            </div>

            <ul className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:px-0" aria-label="Belanja per jenis">
              {o.materials.map((mt) => {
                const m = material(mt.code);
                return (
                  <li key={mt.code} className="shrink-0">
                    <Link href={`/cari?m=${mt.code}`} className="flex items-center gap-2.5 rounded-pill bg-paper/12 py-1.5 pr-4 pl-1.5 ring-1 ring-paper/25 backdrop-blur transition-colors hover:bg-paper hover:text-forest">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={mt.photo} alt="" className="h-9 w-9 rounded-full object-cover" />
                      <span className="flex flex-col leading-tight">
                        <span className="text-[14px] font-semibold">{m.short}</span>
                        <span className="num text-[12px] opacity-80">{priceFrom(mt.minPrice)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ── Apa itu CycleSale: empat fitur ──────────────────────────── */}
        <section id="fitur" className="mx-auto w-full max-w-[1400px] scroll-mt-20 px-5 pt-24 md:px-8 md:pt-32">
          <div className="grid gap-5 pb-12 lg:grid-cols-[1.1fr_1fr] lg:items-end">
            <h2 className="h-section max-w-[17ch] text-forest">Pasar sampah terpilah dengan alat yang membuktikan isinya.</h2>
            <p className="lede">TPS3R dan bank sampah memasang barang dari timbangan pintar dan kamera. Anda tinggal memilih, memesan, dan mengambil.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ Anim, title, text }) => (
              <li key={title} className="flex flex-col overflow-hidden rounded-[26px] bg-concrete">
                <div className="bg-[radial-gradient(110%_90%_at_50%_0%,#1d4a3f_0%,#0c342c_60%,#082a23_100%)] px-4 pt-5 pb-3">
                  <Anim className="mx-auto block h-auto w-full max-w-[300px]" />
                </div>
                <div className="flex flex-col gap-2 p-6">
                  <h3 className="text-[19px] leading-snug font-semibold text-forest">{title}</h3>
                  <p className="text-[15px] leading-relaxed text-graphite">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Timbangan pintar dan kamera: dua adegan bergambar yang seirama ── */}
        <section aria-label="Cara barang diperiksa" className="pt-24 md:pt-32">
          <div className="panel-forest relative overflow-hidden">
            <div className="mx-auto flex max-w-[1400px] flex-col gap-24 px-5 py-20 md:gap-32 md:px-8 md:py-28">
              <div id="timbangan" className="grid scroll-mt-24 gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-16">
                <div className="flex flex-col gap-8">
                  <h2 className="h-section max-w-[14ch]">Beratnya dari timbangan, bukan dari kira-kira.</h2>
                  <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
                    {[
                      { icon: Scale, t: "Dikunci saat angka diam", d: "Berat baru dicatat setelah karung tenang di atas papan, bukan saat masih bergoyang." },
                      { icon: Printer, t: "Label QR tercetak", d: "Satu label untuk satu karung. Pindai labelnya untuk melihat asal dan beratnya." },
                      { icon: LockKeyhole, t: "Tidak bisa diketik ulang", d: "Kasir tidak bisa mengubah angka. Satu bacaan hanya bisa dipakai untuk satu karung." },
                      { icon: RefreshCcw, t: "Ditimbang lagi saat diambil", d: "Di kasir, karung ditimbang ulang di depan Anda dan dibayar sesuai berat akhir." },
                    ].map((x) => (
                      <li key={x.t} className="flex flex-col gap-2 border-t border-paper/15 pt-5">
                        <x.icon aria-hidden="true" className="h-6 w-6 text-lime" />
                        <span className="text-[17px] font-semibold">{x.t}</span>
                        <span className="text-[15px] leading-relaxed text-[#b9d3c6]">{x.d}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="relative">
                  <div className="relative overflow-hidden rounded-[32px] bg-[radial-gradient(120%_80%_at_50%_0%,#2f5a4c_0%,#123f35_45%,#0a2b24_100%)] ring-1 ring-paper/10">
                    <RealScale weights={weighed.length ? weighed : [{ g: 12430, color: "#2c64cf", label: "Botol plastik bening" }]} className="relative block h-auto w-full" />
                  </div>
                  {o.kpi.medianDeltaPct !== null ? (
                    <div className="relative mx-3 -mt-4 flex items-center gap-5 rounded-[22px] md:mx-8 md:-mt-10 bg-paper p-5 text-forest shadow-[0_24px_50px_-24px_rgba(0,0,0,0.6)]">
                      <span className="flex shrink-0 items-baseline gap-1">
                        <span className="big-num text-[40px]">{o.kpi.medianDeltaPct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}</span>
                        <span className="text-[17px] font-semibold">%</span>
                      </span>
                      <span className="text-[15px] leading-snug text-graphite">
                        Selisih umum antara berat di etalase dan berat saat diambil, dari {o.kpi.ordersDone} pesanan 8 minggu terakhir.
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              {camItems.length ? (
                <div id="kamera" className="grid scroll-mt-24 gap-12 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-16">
                  <div className="flex flex-col gap-8 lg:order-2">
                    <h2 className="h-section max-w-[14ch]">Jenisnya dicek kamera, diputuskan operator.</h2>
                    <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
                      {[
                        { icon: Camera, t: "Difoto saat ditimbang", d: "Karung difoto dengan ponsel kasir tepat saat berada di atas timbangan." },
                        { icon: ScanLine, t: "Jenisnya ditebak dari foto", d: "Kamera mengenali botol, kaleng, kardus, dan jeriken di dalam foto." },
                        { icon: Hand, t: "Ragu, operator memilih", d: "Bila kamera kurang yakin, operator yang menentukan. Halaman barang menuliskannya." },
                        { icon: CopyX, t: "Foto kembar ditolak", d: "Foto yang sama tidak bisa dipakai untuk dua karung yang berbeda." },
                      ].map((x) => (
                        <li key={x.t} className="flex flex-col gap-2 border-t border-paper/15 pt-5">
                          <x.icon aria-hidden="true" className="h-6 w-6 text-lime" />
                          <span className="text-[17px] font-semibold">{x.t}</span>
                          <span className="text-[15px] leading-relaxed text-[#b9d3c6]">{x.d}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="relative lg:order-1">
                    <div className="relative overflow-hidden rounded-[32px] bg-[radial-gradient(120%_80%_at_50%_0%,#2f5a4c_0%,#123f35_45%,#0a2b24_100%)] ring-1 ring-paper/10">
                      <CameraScene items={camItems} className="relative block h-auto w-full" />
                    </div>
                    {o.items.length ? (
                      <div className="relative mx-3 -mt-4 flex items-center gap-5 rounded-[22px] md:mx-8 md:-mt-10 bg-paper p-5 text-forest shadow-[0_24px_50px_-24px_rgba(0,0,0,0.6)]">
                        <span className="flex shrink-0 items-baseline gap-1">
                          <span className="big-num text-[40px]">{camPct}</span>
                          <span className="text-[17px] font-semibold">%</span>
                        </span>
                        <span className="text-[15px] leading-snug text-graphite">Karung di pasar saat ini yang jenisnya terpilih otomatis oleh kamera. Sisanya dipilih operator.</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* ── Ajakan ───────────────────────────────────────────────── */}
        <section aria-labelledby="ajakan-judul" className="px-5 pt-28 pb-6 md:px-8 md:pt-36">
          <div className="relative isolate mx-auto flex min-h-[420px] max-w-[1400px] flex-col justify-end overflow-hidden rounded-[36px] p-7 text-paper md:p-14">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/foto/toko/toko-7.webp" alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover" />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgba(6,35,29,0.95)_10%,rgba(6,35,29,0.4)_75%)]" />
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex max-w-2xl flex-col gap-4">
                <h2 id="ajakan-judul" className="h-section">
                  Cari material untuk gudang atau pabrik Anda.
                </h2>
                <p className="text-[17px] text-[#dce9e2]">Lihat semua barang tanpa masuk. Untuk memesan, masuk dengan akun pengepul atau recycler.</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-3">
                <Link href="/pasar" className="flex h-14 items-center gap-2.5 rounded-pill bg-lime px-7 text-[17px] font-semibold whitespace-nowrap text-forest hover:bg-paper">
                  <ShoppingBag aria-hidden="true" className="h-5 w-5" /> Buka pasar
                </Link>
                {!user ? (
                  <Link href="/login?callbackUrl=%2Fpasar" className="flex h-14 items-center rounded-pill px-7 text-[17px] font-medium whitespace-nowrap text-paper ring-1 ring-paper/50 hover:bg-paper/10">
                    Masuk sebagai pembeli
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </main>

      <div className="pt-20">
        <LandingFooter />
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, LayoutGrid, MapPin, Navigation, PackageCheck, Scale, Search } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buyerOrigin } from "@/lib/market/queries";
import { marketOverview } from "@/lib/market/overview";
import { distanceKm, km, material } from "@/lib/market/catalog";
import { kg, rupiah, tonOrKg, UNIT_TYPE_LABEL } from "@/lib/format";
import { ListingCard } from "@/components/market/bits";
import { MaterialIcon, materialTint } from "@/components/market/material-icon";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Pasar" };
export const dynamic = "force-dynamic";

function SectionHead({ title, href, more = "Lihat semua" }: { title: string; href?: string; more?: string }) {
  return (
    <div className="flex items-end justify-between gap-4 pb-4">
      <h2 className="text-[20px] font-semibold text-forest md:text-[24px]">{title}</h2>
      {href ? (
        <Link href={href} className="flex h-9 shrink-0 items-center gap-0.5 rounded-pill pr-2.5 pl-3.5 text-[14px] font-medium text-forest ring-1 ring-line hover:bg-mint-2">
          {more} <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      ) : null}
    </div>
  );
}

/** Sapaan menurut jam di Sidoarjo (WIB). */
function greeting() {
  const h = (new Date().getUTCHours() + 7) % 24;
  return h < 4 ? "Selamat malam" : h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam";
}

/** Stiker bulat yang menyembul di pojok kanan atas kartu. */
function Seal({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute -top-3 -right-2.5 z-10 flex h-[66px] w-[66px] rotate-[8deg] flex-col items-center justify-center rounded-full text-center shadow-[0_10px_22px_-10px_rgba(12,52,44,0.7)] ring-[3px] ring-paper",
        className,
      )}
    >
      {children}
    </span>
  );
}

export default async function PasarHome() {
  const user = await getSessionUser();
  const origin = await buyerOrigin(user?.role === "BUYER" ? user.unitId : null);
  const o = await marketOverview(origin);
  const role = user?.role ?? null;
  const inCart = role === "BUYER" ? new Set((await prisma.cartItem.findMany({ where: { userId: user!.id }, select: { batch: { select: { qrCode: true } } } })).map((c) => c.batch.qrCode)) : new Set<string>();
  const cart = (qr: string) => ({ role, inCart: inCart.has(qr) });

  const newest = o.items.slice(0, 10);
  const nearby = origin ? [...o.items].sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9)).slice(0, 8) : [];
  const clean = o.items.filter((i) => i.grade === "A").slice(0, 8);
  const stores = [...o.activeStores]
    .map((s) => ({ ...s, dist: origin ? distanceKm(origin, { lat: s.lat, lng: s.lng }) : null }))
    .sort((a, b) => (a.dist !== null && b.dist !== null ? a.dist - b.dist : b.totalG - a.totalG));
  const mostStock = [...o.materials].sort((a, b) => b.weightG - a.weightG)[0];
  const msm = material(mostStock.code);

  return (
    <main className="flex w-full flex-col">
      {/* ── Kartu sapaan dengan kategori ───────────────────────── */}
      <section aria-labelledby="sapaan" className="px-3 pt-3 md:px-5 md:pt-5">
        <div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[30px] bg-[radial-gradient(120%_140%_at_85%_0%,#1d5a49_0%,#0c342c_48%,#082a23_100%)] text-paper">
          <svg aria-hidden="true" viewBox="0 0 400 400" className="pointer-events-none absolute -top-24 -left-24 h-[340px] w-[340px] opacity-[0.07]" fill="none">
            <path d="M200 40a160 160 0 1 1-150 104" stroke="#e3ef26" strokeWidth="34" strokeLinecap="round" />
          </svg>
          <div className="relative flex flex-col gap-4 px-5 pt-6 pb-5 md:px-8 md:pt-8 md:pb-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-2">
              <p className="text-[15px] text-[#b9d3c6]">
                {greeting()}
                {origin ? `, ${origin.name}` : ""}
              </p>
              <h1 id="sapaan" className="text-[32px] leading-[1.05] font-semibold tracking-[-0.03em] md:text-[44px]">
                Mau beli material apa hari ini?
              </h1>
            </div>
            {origin ? (
              <p className="flex w-fit shrink-0 items-center gap-1.5 rounded-pill bg-paper/10 px-3 py-1.5 text-[13px] ring-1 ring-paper/15">
                <Navigation aria-hidden="true" className="h-4 w-4 text-lime" /> Jarak dihitung dari gudang Anda
              </p>
            ) : null}
            <form action="/cari" role="search" className="flex w-full items-center gap-2 rounded-pill bg-paper p-1.5 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.6)] lg:hidden">
              <label htmlFor="cari-pasar" className="sr-only">
                Cari barang atau toko
              </label>
              <Search aria-hidden="true" className="ml-3 h-5 w-5 shrink-0 text-graphite" />
              <input id="cari-pasar" name="q" type="search" placeholder="Cari botol bening, kardus, nama TPS" className="h-11 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-mute" />
              <button type="submit" className="flex h-11 shrink-0 cursor-pointer items-center rounded-pill bg-lime px-5 text-[15px] font-semibold text-forest hover:bg-[#eef56a]">
                Cari
              </button>
            </form>
          </div>

          {/* Kategori di dalam kartu sapaan */}
          <div className="relative mx-2 mb-2 rounded-[24px] bg-paper px-3 pt-4 pb-4 text-forest md:mx-3 md:mb-3 md:px-6 md:pt-5">
            <div className="flex items-center justify-between gap-3 pb-4">
              <h2 className="text-[17px] font-semibold">Belanja per jenis</h2>
              <Link href="/cari" className="flex items-center gap-0.5 text-[14px] font-medium text-leaf hover:text-forest">
                Semua barang <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
            <ul className="grid grid-cols-4 gap-x-1 gap-y-5 sm:grid-cols-7">
              {o.materials.map((mt) => {
                const m = material(mt.code);
                return (
                  <li key={mt.code}>
                    <Link href={`/cari?m=${mt.code}`} className="group flex flex-col items-center gap-2 rounded-[18px] px-1 py-1 text-center">
                      <span className="relative flex h-[62px] w-[62px] items-center justify-center rounded-full transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none md:h-[72px] md:w-[72px]" style={{ background: materialTint(mt.code) }}>
                        <MaterialIcon code={mt.code} className="h-10 w-10 md:h-12 md:w-12" />
                        {mt.count ? (
                          <span className="num absolute -top-1 -right-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-forest px-1.5 text-[11px] font-bold text-lime ring-2 ring-paper" aria-label={`${mt.count} karung`}>
                            {mt.count}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-[13px] leading-tight font-medium md:text-[14px]">{m.short}</span>
                      <span className="num -mt-1 text-[11px] whitespace-nowrap text-graphite md:text-[12px]">{mt.minPrice === null ? "Kosong" : `mulai ${rupiah(mt.minPrice)}`}</span>
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link href="/cari" className="group flex flex-col items-center gap-2 rounded-[18px] px-1 py-1 text-center">
                  <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-forest transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none md:h-[72px] md:w-[72px]">
                    <LayoutGrid aria-hidden="true" className="h-7 w-7 text-lime" />
                  </span>
                  <span className="text-[13px] leading-tight font-medium md:text-[14px]">Semua</span>
                  <span className="num -mt-1 text-[11px] whitespace-nowrap text-graphite md:text-[12px]">{o.items.length} karung</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-10 px-3 pt-6 md:px-5 md:pt-8">
        {/* ── Sorotan: tiga kartu dengan stiker bulat di pojok ─────── */}
        <section aria-label="Sorotan hari ini" className="no-scrollbar -mx-3 flex snap-x snap-mandatory gap-4 overflow-x-auto px-3 pt-3 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
          <div className="relative w-[82%] shrink-0 snap-start md:w-auto">
            <Link href="/cari" className="flex h-full min-h-[196px] flex-col gap-2 rounded-[26px] bg-lime p-5 text-forest">
              <p className="pr-12 text-[20px] leading-tight font-semibold">Siap diambil besok</p>
              <p className="text-[13.5px] text-forest/80">
                {tonOrKg(o.stockG)} di {o.activeStores.length} toko. Pesan hari ini, tanpa ongkos kirim.
              </p>
              <span className="mt-auto flex items-end justify-between gap-3">
                <span className="flex items-center gap-1.5 rounded-pill bg-forest px-4 py-2 text-[13px] font-medium whitespace-nowrap text-paper">
                  Belanja <ArrowRight aria-hidden="true" className="h-4 w-4 text-lime" />
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/foto/barang/pet-bening-2.webp" alt="" className="h-[64px] w-[80px] shrink-0 rounded-[16px] object-cover 2xl:h-[76px] 2xl:w-[96px]" />
              </span>
            </Link>
            <Seal className="bg-forest text-lime">
              <PackageCheck aria-hidden="true" className="h-4 w-4" />
              <span className="text-[11px] leading-tight font-semibold">
                Ambil
                <br />
                besok
              </span>
            </Seal>
          </div>
          <div className="relative w-[82%] shrink-0 snap-start md:w-auto">
            <Link href={`/cari?m=${mostStock.code}`} className="flex h-full min-h-[196px] flex-col gap-2 rounded-[26px] bg-mint p-5 text-forest">
              <p className="pr-12 text-[20px] leading-tight font-semibold">{msm.label}</p>
              <p className="text-[13.5px] text-forest/80">
                Stok terbanyak hari ini: {kg(mostStock.weightG, 0)} kg dari {mostStock.count} karung.
              </p>
              <span className="mt-auto flex items-end justify-between gap-3">
                <span className="flex items-center gap-1.5 rounded-pill bg-forest px-4 py-2 text-[13px] font-medium whitespace-nowrap text-paper">
                  Lihat barang <ArrowRight aria-hidden="true" className="h-4 w-4 text-lime" />
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mostStock.photo} alt="" className="h-[64px] w-[80px] shrink-0 rounded-[16px] object-cover 2xl:h-[76px] 2xl:w-[96px]" />
              </span>
            </Link>
            {mostStock.minPrice !== null ? (
              <Seal className="bg-flake-red text-paper">
                <span className="text-[10px] leading-none font-medium">mulai</span>
                <span className="num text-[13px] leading-tight font-bold">{mostStock.minPrice.toLocaleString("id-ID")}</span>
                <span className="text-[10px] leading-none font-medium">per kg</span>
              </Seal>
            ) : null}
          </div>
          <div className="relative w-[82%] shrink-0 snap-start md:w-auto">
            <Link href="/#timbangan" className="panel-forest flex h-full min-h-[196px] flex-col gap-2 rounded-[26px] p-5">
              <p className="pr-12 text-[20px] leading-tight font-semibold">Bayar sesuai berat akhir</p>
              <p className="text-[13.5px] text-[#b9d3c6]">Setiap karung ditimbang lagi di kasir saat Anda mengambilnya.</p>
              <span className="mt-auto text-[13px] font-medium text-lime underline underline-offset-4">Cara kerjanya</span>
            </Link>
            <Seal className="bg-lime text-forest">
              {o.kpi.okPct === null ? (
                <Scale aria-hidden="true" className="h-6 w-6" />
              ) : (
                <>
                  <span className="num text-[17px] leading-none font-bold">{o.kpi.okPct}%</span>
                  <span className="pt-0.5 text-[10px] leading-none font-semibold">sesuai</span>
                </>
              )}
            </Seal>
          </div>
        </section>

        {/* ── Dekat Anda ───────────────────────────────────────── */}
        {nearby.length ? (
          <section aria-label="Paling dekat dengan gudang Anda">
            <SectionHead title="Paling dekat dengan Anda" href="/cari?urut=dekat" />
            <ul className="no-scrollbar -mx-3 flex snap-x gap-4 overflow-x-auto px-3 pt-3 pb-1">
              {nearby.map((it) => (
                <li key={it.qr} className="flex w-[46%] shrink-0 snap-start sm:w-[30%] lg:w-[28%] xl:w-[22%] 2xl:w-[18%]">
                  <ListingCard item={it} cart={cart(it.qr)} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* ── Baru masuk ───────────────────────────────────────── */}
        <section aria-label="Baru masuk">
          <SectionHead title="Baru masuk" href={origin ? "/cari?urut=baru" : "/cari"} />
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 pt-2 sm:grid-cols-3 md:gap-x-5 md:gap-y-6 xl:grid-cols-4 2xl:grid-cols-5">
            {newest.map((it, i) => (
              <li key={it.qr} className={cn("flex", i >= 6 && "hidden xl:flex", i >= 8 && "xl:hidden 2xl:flex")}>
                <ListingCard item={it} cart={cart(it.qr)} />
              </li>
            ))}
          </ul>
        </section>

        {/* ── Toko ─────────────────────────────────────────────── */}
        <section aria-label="Toko">
          <SectionHead title={origin ? "Toko terdekat" : "Toko dengan stok terbanyak"} href="/peta" more="Semua toko" />
          <ul className="no-scrollbar -mx-3 flex snap-x gap-4 overflow-x-auto px-3 pt-3 pb-1">
            {stores.map((s) => (
              <li key={s.code} className="relative w-[72%] shrink-0 snap-start sm:w-[42%] lg:w-[34%] xl:w-[27%] 2xl:w-[23%]">
                {s.dist !== null ? (
                  <Seal className="h-[58px] w-[58px] bg-paper text-forest ring-2 ring-line">
                    <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-leaf" />
                    <span className="num text-[12px] leading-tight font-bold">{km(s.dist)}</span>
                  </Seal>
                ) : null}
                <Link href={`/toko/${s.code}`} className="flex h-full flex-col overflow-hidden rounded-[24px] bg-paper ring-1 ring-line hover:shadow-[0_16px_34px_-20px_rgba(12,52,44,0.45)]">
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.photoUrl ?? "/foto/toko/toko-1.webp"} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <span className="text-[12px] text-graphite">
                      {UNIT_TYPE_LABEL[s.type]}, {s.region}
                    </span>
                    <span className="text-[16px] leading-snug font-semibold text-forest">{s.name}</span>
                    <span className="flex h-2 gap-[2px] overflow-hidden rounded-pill" aria-hidden="true">
                      {s.stock.map((x) => (
                        <span key={x.code} className="h-full" style={{ flexGrow: x.weightG, flexBasis: 0, background: material(x.code).color }} />
                      ))}
                    </span>
                    <span className="mt-auto flex items-center gap-1.5 text-[13px] text-graphite">
                      <PackageCheck aria-hidden="true" className="h-4 w-4 text-leaf" />
                      <span>
                        <span className="num font-medium text-ink">{kg(s.totalG, 0)} kg</span> dari {s.totalCount} karung
                      </span>
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Harga hari ini ─────────────────────────────────── */}
        <section aria-labelledby="harga" className="rounded-[28px] bg-concrete p-5 md:p-6">
          <h2 id="harga" className="text-[20px] font-semibold text-forest md:text-[22px]">
            Harga per kg hari ini
          </h2>
          <p className="pt-1 pb-4 text-[14px] text-graphite">Dari karung yang sedang dijual. Arah harga dihitung 8 minggu terakhir.</p>
          <ul className="grid rounded-[20px] bg-paper px-4 2xl:grid-cols-2 2xl:gap-x-10 [&>li]:border-b [&>li]:border-line 2xl:[&>li:nth-last-child(-n+2)]:border-b-0 [&>li:last-child]:border-b-0">
            {o.materials.map((mt) => {
              const m = material(mt.code);
              const flat = mt.changePct === null || Math.abs(mt.changePct) < 1;
              const Icon = flat ? ArrowRight : mt.changePct! > 0 ? ArrowUpRight : ArrowDownRight;
              return (
                <li key={mt.code}>
                  <Link href={`/cari?m=${mt.code}`} className="flex items-center gap-3 py-3 hover:text-leaf">
                    <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: m.color }} />
                    <span className="flex-1 text-[15px]">{m.label}</span>
                    <span className="num text-right text-[15px] font-semibold">
                      {mt.minPrice === null ? "–" : mt.minPrice === mt.maxPrice ? rupiah(mt.minPrice) : `${rupiah(mt.minPrice!)}–${mt.maxPrice!.toLocaleString("id-ID")}`}
                    </span>
                    <span className="hidden w-24 items-center justify-end gap-1 text-[13px] text-graphite sm:flex">
                      <Icon aria-hidden="true" className="h-4 w-4" />
                      {mt.changePct === null ? "–" : flat ? "stabil" : `${Math.abs(mt.changePct).toLocaleString("id-ID", { maximumFractionDigits: 0 })}%`}
                      <span className="sr-only">{flat ? "" : mt.changePct! > 0 ? "naik" : "turun"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ── Kualitas bersih ──────────────────────────────────── */}
        {clean.length ? (
          <section aria-label="Kualitas bersih">
            <SectionHead title="Kualitas bersih, siap olah" href="/cari?k=A" />
            <ul className="no-scrollbar -mx-3 flex snap-x gap-4 overflow-x-auto px-3 pt-3 pb-1">
              {clean.map((it) => (
                <li key={it.qr} className="flex w-[46%] shrink-0 snap-start sm:w-[30%] lg:w-[28%] xl:w-[22%] 2xl:w-[18%]">
                  <ListingCard item={it} cart={cart(it.qr)} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  );
}

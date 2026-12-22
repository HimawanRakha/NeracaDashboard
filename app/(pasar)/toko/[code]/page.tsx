import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Clock, ExternalLink, MapPin, Scale, Store } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buyerOrigin, listings, storeByCode } from "@/lib/market/queries";
import { distanceKm, km, material, MATERIALS } from "@/lib/market/catalog";
import { kg, relative, UNIT_TYPE_LABEL } from "@/lib/format";
import { ListingCard } from "@/components/market/bits";
import { AddToCart } from "@/components/market/add-to-cart";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const s = await storeByCode(code);
  return { title: s?.name ?? "Toko" };
}

export default async function StorePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ m?: string }> }) {
  const [{ code }, { m }] = await Promise.all([params, searchParams]);
  const store = await storeByCode(code);
  if (!store) notFound();
  const user = await getSessionUser();
  const origin = await buyerOrigin(user?.role === "BUYER" ? user.unitId : null);
  const items = await listings({ store: code }, origin);
  const inCart = user?.role === "BUYER" ? new Set((await prisma.cartItem.findMany({ where: { userId: user.id }, select: { batch: { select: { qrCode: true } } } })).map((c) => c.batch.qrCode)) : new Set<string>();
  const totalG = items.reduce((s, i) => s + i.weightG, 0);
  const dist = origin && store.lat !== null && store.lng !== null ? distanceKm(origin, { lat: store.lat, lng: store.lng }) : null;

  // Kelompok per material; material yang dicari dari peta tampil paling atas.
  const groups = MATERIALS.map((x) => ({ m: x, items: items.filter((i) => i.category === x.code) }))
    .filter((g) => g.items.length)
    .sort((a, b) => (a.m.code === m ? -1 : b.m.code === m ? 1 : b.items.reduce((s, i) => s + i.weightG, 0) - a.items.reduce((s, i) => s + i.weightG, 0)));

  return (
    <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-8 px-3 pt-3 md:px-5 md:pt-5">
      <div className="wash-spring grid grid-cols-1 gap-3 rounded-[28px] p-2.5 md:grid-cols-[1.15fr_1fr] md:gap-6 md:rounded-[36px] md:p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={store.photoUrl ?? "/foto/toko/toko-1.webp"} alt={`Foto ${store.name}`} className="aspect-[16/10] w-full rounded-[22px] object-cover md:aspect-auto md:h-full md:max-h-[380px] md:rounded-[28px]" />
        <div className="flex flex-col gap-3 px-3 pt-2 pb-4 md:justify-center md:py-6 md:pr-6">
          <p className="flex w-fit items-center gap-1.5 rounded-pill bg-paper/80 px-3 py-1 text-[13px] text-forest ring-1 ring-line">
            <BadgeCheck aria-hidden="true" className="h-4 w-4 text-leaf" /> {UNIT_TYPE_LABEL[store.type]} dengan timbangan pintar
          </p>
          <h1 className="text-[28px] leading-tight font-semibold text-forest md:text-[38px]" style={{ letterSpacing: "-0.8px" }}>
            {store.name}
          </h1>
          <p className="flex items-start gap-2 text-[15px] text-graphite">
            <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> {store.address ?? store.region}
            {dist !== null ? `, ${km(dist)} dari ${origin?.name}` : ""}
          </p>
          {store.openHours ? (
            <p className="flex items-center gap-2 text-[15px] text-graphite">
              <Clock aria-hidden="true" className="h-4 w-4 shrink-0" /> {store.openHours}
            </p>
          ) : null}
          {store.station ? (
            <p className="flex items-start gap-2 text-[15px] text-graphite">
              <Scale aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> Timbangan {store.station.id}, {store.weighed30} kali menimbang dalam 30 hari, terakhir terhubung {relative(store.station.lastSeenAt)}
            </p>
          ) : null}
          <dl className="grid grid-cols-2 gap-2 pt-1">
            <div className="flex flex-col-reverse rounded-[18px] bg-paper/80 px-4 py-3 ring-1 ring-line">
              <dt className="text-[13px] text-graphite">karung siap diambil</dt>
              <dd className="num text-[22px] font-semibold text-forest">{items.length}</dd>
            </div>
            <div className="flex flex-col-reverse rounded-[18px] bg-paper/80 px-4 py-3 ring-1 ring-line">
              <dt className="text-[13px] text-graphite">total berat</dt>
              <dd className="num text-[22px] font-semibold text-forest">{kg(totalG, 1)} kg</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href={`/peta${m ? `?m=${m}` : ""}`} className="flex h-11 items-center gap-2 rounded-pill bg-forest px-5 text-[15px] font-medium text-paper hover:bg-leaf">
              <Store aria-hidden="true" className="h-4 w-4 text-lime" /> Semua toko
            </Link>
            {store.lat !== null ? (
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${store.lat},${store.lng}`} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-pill bg-paper px-5 text-[15px] text-forest ring-1 ring-line hover:bg-mint-2">
                Rute <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                <span className="sr-only">(membuka Google Maps di tab baru)</span>
              </a>
            ) : null}
          </div>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-[28px] bg-concrete p-8 text-graphite">Belum ada barang yang dijual di sini. Coba lagi setelah operator menimbang barang baru.</div>
      ) : (
        groups.map((g) => {
          const w = g.items.reduce((s, i) => s + i.weightG, 0);
          const notInCart = g.items.filter((i) => !inCart.has(i.qr)).map((i) => i.qr);
          return (
            <section key={g.m.code} aria-labelledby={`g-${g.m.code}`} className="flex flex-col gap-4 px-1 md:px-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <h2 id={`g-${g.m.code}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[20px] font-semibold text-forest md:text-[22px]">
                  <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full" style={{ background: material(g.m.code).color }} />
                  {g.m.label}
                  <span className="num text-[16px] font-normal text-graphite">
                    {g.items.length} karung, {kg(w, 1)} kg
                  </span>
                </h2>
                {g.items.length > 1 && notInCart.length ? (
                  <AddToCart qrs={notInCart} role={user?.role ?? null} returnTo={`/toko/${code}`} label={`Masukkan semua ${g.m.short.toLowerCase()}`} size="md" variant="secondary" />
                ) : null}
              </div>
              <ul className="grid grid-cols-2 gap-x-3 gap-y-5 pt-2 sm:grid-cols-3 md:gap-x-5 md:gap-y-6 xl:grid-cols-4 2xl:grid-cols-5">
                {g.items.map((it) => (
                  <li key={it.qr} className="flex">
                    <ListingCard item={it} showStore={false} cart={{ role: user?.role ?? null, inCart: inCart.has(it.qr) }} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, ExternalLink, Map, MapPin, Scale } from "lucide-react";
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
    <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-8 px-4 py-6 md:px-6 md:py-8">
      <div className="grid gap-5 md:grid-cols-[1.2fr_1fr] md:items-end">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={store.photoUrl ?? "/foto/toko/toko-1.webp"} alt={`Foto ${store.name}`} className="aspect-[2/1] w-full rounded-3xl object-cover" />
        <div className="flex flex-col gap-3">
          <p className="text-[14px] text-graphite">{UNIT_TYPE_LABEL[store.type]}</p>
          <h1 className="text-[32px] leading-tight font-semibold md:text-[40px]">{store.name}</h1>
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
            <p className="flex items-center gap-2 text-[15px] text-graphite">
              <Scale aria-hidden="true" className="h-4 w-4 shrink-0" /> Timbangan {store.station.id}, {store.weighed30} kali menimbang dalam 30 hari, terakhir terhubung {relative(store.station.lastSeenAt)}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href={`/?m=${m ?? ""}`} className="flex h-11 items-center gap-2 rounded-pill px-5 text-[15px] ring-1 ring-ink hover:bg-concrete">
              <Map aria-hidden="true" className="h-4 w-4" /> Lihat di peta
            </Link>
            {store.lat !== null ? (
              <a href={`https://www.openstreetmap.org/directions?route=%3B${store.lat}%2C${store.lng}#map=16/${store.lat}/${store.lng}`} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-pill px-5 text-[15px] ring-1 ring-ink hover:bg-concrete">
                Rute <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                <span className="sr-only">(membuka OpenStreetMap di tab baru)</span>
              </a>
            ) : null}
          </div>
        </div>
      </div>

      <p className="text-[17px]">
        <span className="num font-semibold">{items.length} karung</span>, total <span className="num font-semibold">{kg(totalG, 1)} kg</span> siap diambil.
      </p>

      {groups.length === 0 ? (
        <div className="rounded-3xl bg-concrete p-8 text-graphite">Belum ada barang yang dijual di sini. Coba lagi setelah operator menimbang barang baru.</div>
      ) : (
        groups.map((g) => {
          const w = g.items.reduce((s, i) => s + i.weightG, 0);
          const notInCart = g.items.filter((i) => !inCart.has(i.qr)).map((i) => i.qr);
          return (
            <section key={g.m.code} aria-labelledby={`g-${g.m.code}`} className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <h2 id={`g-${g.m.code}`} className="flex items-center gap-2 text-[22px] font-semibold">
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
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4 xl:grid-cols-5">
                {g.items.map((it) => (
                  <li key={it.qr} className="flex">
                    <ListingCard item={it} showStore={false} />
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

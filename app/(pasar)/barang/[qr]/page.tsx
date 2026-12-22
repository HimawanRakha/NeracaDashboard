import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Camera, Clock, MapPin, QrCode, Scale, Store, UserCheck } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buyerOrigin, listingDetail, listings } from "@/lib/market/queries";
import { cameraAgrees, gradeLabel, GRADES, km, material, SALE_STATE_LABEL } from "@/lib/market/catalog";
import { dateTime, kg, rupiah } from "@/lib/format";
import { ListingCard, MaterialTag, Photo } from "@/components/market/bits";
import { AddToCart } from "@/components/market/add-to-cart";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ qr: string }> }): Promise<Metadata> {
  const { qr } = await params;
  const item = await listingDetail(qr, null);
  return { title: item ? `${material(item.category).label} ${kg(item.weightG, 1)} kg` : "Barang" };
}

export default async function ItemPage({ params }: { params: Promise<{ qr: string }> }) {
  const { qr } = await params;
  const user = await getSessionUser();
  const origin = await buyerOrigin(user?.role === "BUYER" ? user.unitId : null);
  const item = await listingDetail(qr, origin);
  if (!item) notFound();
  const m = material(item.category);
  const cam = cameraAgrees(item.cvTop, item.category);
  const camLabel = cam.label ? material(cam.label).label.toLowerCase() : null;
  const inCart = user?.role === "BUYER" ? Boolean(await prisma.cartItem.findFirst({ where: { userId: user.id, batch: { qrCode: qr } } })) : false;
  const more = (await listings({ store: item.store.code }, origin)).filter((x) => x.qr !== qr).slice(0, 4);
  const available = item.saleState === "TERSEDIA";

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-8 px-4 py-6 md:px-6 md:py-8">
      <Link href={`/cari?m=${item.category}`} className="flex items-center gap-2 self-start text-[15px] text-graphite hover:text-ink">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> {m.label}
      </Link>

      <div className="grid gap-6 md:grid-cols-[1.15fr_1fr] md:gap-10">
        <div className="relative">
          <Photo src={item.photo} alt={`Foto ${m.label} ${kg(item.weightG, 1)} kg dari ${item.store.name}`} className="aspect-[4/3] w-full rounded-3xl" />
          {!available ? <span className="absolute top-4 left-4 rounded-pill bg-ink px-4 py-2 text-[14px] font-medium text-paper">{SALE_STATE_LABEL[item.saleState]}</span> : null}
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <MaterialTag code={item.category} long className="text-[15px] text-graphite" />
            <h1 className="num text-[34px] leading-none font-semibold md:text-[44px]">{kg(item.weightG, 2)} kg</h1>
            <p className="text-[16px]">
              Kualitas <strong className="font-medium">{gradeLabel(item.grade).toLowerCase()}</strong>
              <span className="text-graphite">: {GRADES.find((g) => g.code === item.grade)?.hint.toLowerCase()}</span>
            </p>
            <p className="text-[14px] text-graphite">Contoh isi: {m.examples.toLowerCase()}.</p>
          </div>

          <div className="flex flex-col gap-1 rounded-3xl bg-concrete p-5">
            <p className="text-[14px] text-graphite">Perkiraan harga</p>
            <p className="num text-[32px] leading-tight font-semibold">{rupiah(item.total)}</p>
            <p className="num text-[15px] text-graphite">{rupiah(item.pricePerKg)} per kg</p>
            <p className="mt-2 text-[14px] text-graphite">Bayar di TPS saat diambil. Kasir menimbang ulang; Anda membayar sesuai berat saat itu.</p>
          </div>

          {available ? (
            <AddToCart qrs={[item.qr]} role={user?.role ?? null} inCart={inCart} returnTo={`/barang/${item.qr}`} />
          ) : (
            <p className="rounded-2xl bg-concrete px-4 py-3 text-[15px] text-graphite">Barang ini sedang {SALE_STATE_LABEL[item.saleState].toLowerCase()}. Lihat barang lain dari toko yang sama di bawah.</p>
          )}

          <Link href={`/toko/${item.store.code}`} className="flex items-center gap-3 rounded-2xl p-3 ring-1 ring-line transition-colors hover:bg-concrete">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.store.photoUrl ?? "/foto/toko/toko-1.webp"} alt="" className="h-14 w-14 rounded-xl object-cover" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-1.5 text-[15px] font-medium">
                <Store aria-hidden="true" className="h-4 w-4" /> {item.store.name}
              </span>
              <span className="flex items-center gap-1.5 truncate text-[13px] text-graphite">
                <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {item.store.address ?? item.store.region}
                {item.distanceKm !== null ? `, ${km(item.distanceKm)}` : ""}
              </span>
              {item.store.openHours ? (
                <span className="flex items-center gap-1.5 text-[13px] text-graphite">
                  <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {item.store.openHours}
                </span>
              ) : null}
            </span>
          </Link>
        </div>
      </div>

      <section aria-labelledby="bukti" className="flex flex-col gap-4">
        <h2 id="bukti" className="text-[22px] font-semibold">
          Kenapa angkanya bisa dipercaya
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          <li className="flex flex-col gap-2 rounded-3xl bg-ok-bg p-5">
            <span className="flex items-center gap-2 font-medium text-ok">
              <Scale aria-hidden="true" className="h-5 w-5" /> Ditimbang timbangan pintar
            </span>
            <p className="text-[15px]">
              <span className="num font-semibold">{kg(item.weightG, 2)} kg</span> dikirim langsung oleh timbangan {item.station} (bacaan #{item.readingSeq}) pada {dateTime(item.weighedAt)}. Operator tidak bisa mengetik angka berat.
            </p>
          </li>
          <li className={cam.agrees ? "flex flex-col gap-2 rounded-3xl bg-ok-bg p-5" : "flex flex-col gap-2 rounded-3xl bg-idle-bg p-5"}>
            <span className={cam.agrees ? "flex items-center gap-2 font-medium text-ok" : "flex items-center gap-2 font-medium text-idle"}>
              {cam.agrees ? <Camera aria-hidden="true" className="h-5 w-5" /> : <UserCheck aria-hidden="true" className="h-5 w-5" />}
              {cam.agrees ? "Jenis dicek kamera" : "Jenis dipastikan operator"}
            </span>
            <p className="text-[15px]">
              {cam.agrees
                ? `Kamera mengenali foto ini sebagai ${m.label.toLowerCase()} dengan keyakinan ${Math.round((cam.p ?? 0) * 100)}%.`
                : cam.p !== null
                  ? `Kamera belum yakin (${Math.round(cam.p * 100)}% ${camLabel}). Operator memeriksa langsung dan memilih ${m.label.toLowerCase()}.`
                  : `Foto belum diperiksa kamera. Operator memilih ${m.label.toLowerCase()} saat menimbang.`}
            </p>
            {item.cvModel === "contoh-seed" ? <p className="text-[12px] text-graphite">Nilai kamera pada data contoh ini adalah ilustrasi.</p> : null}
          </li>
          <li className="flex flex-col gap-2 rounded-3xl bg-concrete p-5">
            <span className="flex items-center gap-2 font-medium">
              <QrCode aria-hidden="true" className="h-5 w-5" /> Tercatat sampai diambil
            </span>
            <p className="text-[15px]">
              Karung ini berlabel <span className="font-medium">{item.qr}</span>. Saat diambil, kasir menimbang ulang dan mencatat selisihnya, jadi berat yang Anda bayar sama dengan yang Anda bawa pulang.
            </p>
          </li>
        </ul>
      </section>

      {more.length ? (
        <section aria-labelledby="lainnya" className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-4">
            <h2 id="lainnya" className="text-[22px] font-semibold">
              Barang lain di {item.store.name}
            </h2>
            <Link href={`/toko/${item.store.code}`} className="shrink-0 text-[15px] underline underline-offset-4">
              Lihat toko
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {more.map((x) => (
              <li key={x.qr} className="flex">
                <ListingCard item={x} showStore={false} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

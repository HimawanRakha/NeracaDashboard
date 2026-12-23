import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, Camera, Clock, MapPin, QrCode, Scale, ShoppingCart, Truck, UserCheck, Wallet } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buyerOrigin, listingDetail, listings } from "@/lib/market/queries";
import { cameraAgrees, GRADES, km, material, SALE_STATE_LABEL } from "@/lib/market/catalog";
import { dateTime, kg, rupiah, UNIT_TYPE_LABEL } from "@/lib/format";
import { ListingCard, Photo } from "@/components/market/bits";
import { AddToCart } from "@/components/market/add-to-cart";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ qr: string }> }): Promise<Metadata> {
  const { qr } = await params;
  const item = await listingDetail(qr, null);
  return { title: item ? `${material(item.category).label} ${kg(item.weightG, 1)} kg` : "Barang" };
}

export default async function ItemPage({ params }: { params: Promise<{ qr: string }> }) {
  const { qr } = await params;
  const user = await getSessionUser();
  const role = user?.role ?? null;
  const origin = await buyerOrigin(role === "BUYER" ? user!.unitId : null);
  const item = await listingDetail(qr, origin);
  if (!item) notFound();
  const m = material(item.category);
  const cam = cameraAgrees(item.cvTop, item.category);
  const camLabel = cam.label ? material(cam.label).label.toLowerCase() : null;
  const cartQrs = role === "BUYER" ? new Set((await prisma.cartItem.findMany({ where: { userId: user!.id }, select: { batch: { select: { qrCode: true } } } })).map((c) => c.batch.qrCode)) : new Set<string>();
  const inCart = cartQrs.has(qr);
  const more = (await listings({ store: item.store.code }, origin)).filter((x) => x.qr !== qr).slice(0, 4);
  const available = item.saleState === "TERSEDIA";
  const grade = GRADES.find((g) => g.code === item.grade);

  const proofs = [
    {
      ok: true,
      icon: Scale,
      title: "Ditimbang timbangan pintar",
      text: `${kg(item.weightG, 2)} kg dikirim langsung oleh timbangan ${item.station} (bacaan #${item.readingSeq}) pada ${dateTime(item.weighedAt)}. Kasir tidak bisa mengetik angka berat.`,
      note: null as string | null,
    },
    {
      ok: cam.agrees,
      icon: cam.agrees ? Camera : UserCheck,
      title: cam.agrees ? "Jenis dicek kamera" : "Jenis dipastikan operator",
      text: cam.agrees
        ? `Kamera mengenali foto ini sebagai ${m.label.toLowerCase()} dengan keyakinan ${Math.round((cam.p ?? 0) * 100)}%.`
        : cam.p !== null
          ? `Kamera belum yakin (${Math.round(cam.p * 100)}% ${camLabel}). Operator memeriksa langsung dan memilih ${m.label.toLowerCase()}.`
          : `Foto belum diperiksa kamera. Operator memilih ${m.label.toLowerCase()} saat menimbang.`,
      note: item.cvModel === "contoh-seed" ? "Nilai kamera pada data contoh ini adalah ilustrasi." : null,
    },
    {
      ok: true,
      icon: QrCode,
      title: "Ditimbang ulang saat diambil",
      text: `Karung berlabel ${item.qr}. Di kasir beratnya ditimbang lagi, jadi yang Anda bayar sama dengan yang Anda bawa pulang.`,
      note: null,
    },
  ];

  const buy = available ? (
    <AddToCart qrs={[item.qr]} role={role} inCart={inCart} returnTo={`/barang/${item.qr}`} variant="lime" />
  ) : (
    <p className="rounded-2xl bg-concrete px-4 py-3 text-[15px] text-graphite">Barang ini sedang {SALE_STATE_LABEL[item.saleState].toLowerCase()}. Lihat barang lain dari toko yang sama di bawah.</p>
  );

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-10 px-3 pt-3 md:px-6 md:pt-8">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1.05fr_1fr] md:gap-10">
        {/* ── Foto ─────────────────────────────────────────────── */}
        <div className="flex flex-col gap-3 md:sticky md:top-24 md:self-start">
          <div className="wash-spring relative rounded-[32px] p-2.5 md:p-3">
            <Photo src={item.photo} alt={`Foto ${m.label} ${kg(item.weightG, 1)} kg dari ${item.store.name}`} className="aspect-square w-full rounded-[26px] md:aspect-[4/3.4]" />
            <Link href={`/cari?m=${item.category}`} className="glass absolute top-5 left-5 flex h-11 w-11 items-center justify-center rounded-full text-forest md:top-6 md:left-6" aria-label={`Kembali ke ${m.label}`}>
              <ArrowLeft aria-hidden="true" className="h-5 w-5" />
            </Link>
            {role === "BUYER" ? (
              <Link href="/keranjang" className="glass absolute top-5 right-5 flex h-11 w-11 items-center justify-center rounded-full text-forest md:top-6 md:right-6" aria-label={`Keranjang, ${cartQrs.size} barang`}>
                <ShoppingCart aria-hidden="true" className="h-5 w-5" />
                {cartQrs.size ? <span className="num absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-pill bg-flake-red px-1 text-[11px] font-semibold text-paper">{cartQrs.size}</span> : null}
              </Link>
            ) : null}
            {!available ? <span className="absolute bottom-6 left-6 rounded-pill bg-forest px-4 py-2 text-[14px] font-medium text-lime">{SALE_STATE_LABEL[item.saleState]}</span> : null}
            <span className="glass absolute right-6 bottom-6 flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-[13px] font-medium text-forest">
              <Scale aria-hidden="true" className="h-4 w-4 text-leaf" /> {item.station}
            </span>
          </div>
        </div>

        {/* ── Keterangan ───────────────────────────────────────── */}
        <div className="flex flex-col gap-6 px-2 md:px-0">
          <div className="flex flex-col gap-2">
            <span className="flex w-fit items-center gap-1.5 rounded-pill bg-mint px-3 py-1 text-[13px] font-medium text-leaf">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} /> {m.short}
            </span>
            <h1 className="text-[26px] leading-tight font-semibold text-forest md:text-[34px]" style={{ letterSpacing: "-0.8px" }}>
              {m.label}, {kg(item.weightG, 2)} kg
            </h1>
            <p className="text-[15px] text-graphite">Contoh isi: {m.examples.toLowerCase()}.</p>
          </div>

          {/* Toko */}
          <div className="flex items-center gap-3 rounded-[22px] p-3 ring-1 ring-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.store.photoUrl ?? "/foto/toko/toko-1.webp"} alt="" className="h-12 w-12 shrink-0 rounded-2xl object-cover" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-1.5 text-[15px] font-semibold text-forest">
                <span className="truncate">{item.store.name}</span>
                <BadgeCheck aria-label="Toko dengan timbangan pintar" className="h-4 w-4 shrink-0 text-leaf" />
              </span>
              <span className="truncate text-[13px] text-graphite">
                {UNIT_TYPE_LABEL[item.store.type]}, {item.store.region}
                {item.distanceKm !== null ? `, ${km(item.distanceKm)}` : ""}
              </span>
            </span>
            <Link href={`/toko/${item.store.code}`} className="shrink-0 rounded-pill bg-forest px-4 py-2 text-[14px] font-medium text-paper hover:bg-leaf">
              Lihat toko
            </Link>
          </div>

          {/* Kualitas, ditampilkan seperti pilihan ukuran tetapi hanya keterangan */}
          <div className="flex flex-col gap-2.5">
            <p className="text-[15px] font-medium text-forest">Kualitas</p>
            <ul className="flex gap-2" aria-label="Tingkat kualitas">
              {GRADES.map((g) => (
                <li
                  key={g.code}
                  aria-current={g.code === item.grade ? "true" : undefined}
                  className={cn("rounded-pill px-4 py-2 text-[14px]", g.code === item.grade ? "bg-lime font-semibold text-forest" : "bg-concrete text-graphite")}
                >
                  {g.label}
                </li>
              ))}
            </ul>
            <p className="text-[14px] text-graphite">{grade?.hint}.</p>
          </div>

          {/* Harga dan tombol, di desktop */}
          <div className="hidden flex-col gap-4 rounded-[28px] bg-concrete p-6 md:flex">
            <div className="flex items-end justify-between gap-4">
              <div className="flex flex-col">
                <span className="text-[14px] text-graphite">Perkiraan harga</span>
                <span className="num text-[34px] leading-tight font-semibold text-forest">{rupiah(item.total)}</span>
              </div>
              <span className="num pb-1.5 text-[15px] text-graphite">{rupiah(item.pricePerKg)} per kg</span>
            </div>
            {buy}
          </div>

          <ul className="grid grid-cols-2 gap-2.5 text-[14px]">
            <li className="flex items-start gap-2.5 rounded-[20px] bg-mint-2 p-3.5">
              <Wallet aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-leaf" />
              <span>Bayar di toko saat diambil, sesuai berat akhir.</span>
            </li>
            <li className="flex items-start gap-2.5 rounded-[20px] bg-mint-2 p-3.5">
              <Truck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-leaf" />
              <span>Diambil sendiri, tanpa ongkos kirim.</span>
            </li>
            {item.store.openHours ? (
              <li className="flex items-start gap-2.5 rounded-[20px] bg-mint-2 p-3.5">
                <Clock aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-leaf" />
                <span>{item.store.openHours}</span>
              </li>
            ) : null}
            <li className="flex items-start gap-2.5 rounded-[20px] bg-mint-2 p-3.5">
              <MapPin aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-leaf" />
              <span>{item.store.address ?? item.store.region}</span>
            </li>
          </ul>
        </div>
      </div>

      {/* ── Bukti ──────────────────────────────────────────────── */}
      <section aria-labelledby="bukti" className="flex flex-col gap-4 px-2 md:px-0">
        <h2 id="bukti" className="text-[22px] font-semibold text-forest">
          Kenapa angkanya bisa dipercaya
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {proofs.map((p) => (
            <li key={p.title} className={cn("flex flex-col gap-3 rounded-[26px] p-5", p.ok ? "bg-mint-2 ring-1 ring-mint" : "bg-concrete")}>
              <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl", p.ok ? "bg-lime text-forest" : "bg-paper text-graphite")}>
                <p.icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="text-[17px] font-semibold text-forest">{p.title}</span>
              <p className="text-[15px] leading-relaxed text-graphite">{p.text}</p>
              {p.note ? <p className="text-[12px] text-graphite">{p.note}</p> : null}
            </li>
          ))}
        </ul>
      </section>

      {more.length ? (
        <section aria-labelledby="lainnya" className="flex flex-col gap-4 px-2 md:px-0">
          <div className="flex items-end justify-between gap-4">
            <h2 id="lainnya" className="text-[22px] font-semibold text-forest">
              Barang lain di {item.store.name}
            </h2>
            <Link href={`/toko/${item.store.code}`} className="shrink-0 text-[14px] font-medium text-leaf hover:text-forest">
              Lihat toko
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 pt-2 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4">
            {more.map((x) => (
              <li key={x.qr} className="flex">
                <ListingCard item={x} showStore={false} cart={{ role, inCart: cartQrs.has(x.qr) }} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ── Bilah beli di ponsel ──────────────────────────────── */}
      <div className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[1100] md:hidden">
        <div className="flex items-center gap-3 rounded-[28px] bg-paper/95 p-2.5 pl-5 shadow-[0_18px_40px_-16px_rgba(12,52,44,0.45)] ring-1 ring-line backdrop-blur-md">
          <span className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="text-[12px] text-graphite">Perkiraan harga</span>
            <span className="num truncate text-[19px] font-semibold text-forest">{rupiah(item.total)}</span>
          </span>
          <div className="shrink-0 [&_form]:flex-nowrap [&_p:empty]:hidden">
            {available && role && role !== "BUYER" ? (
              <span className="block max-w-[11rem] text-right text-[13px] text-graphite">Pembelian hanya untuk akun pembeli</span>
            ) : available ? (
              <AddToCart qrs={[item.qr]} role={role} inCart={inCart} returnTo={`/barang/${item.qr}`} variant="lime" size="md" compact label="Masukkan keranjang" />
            ) : (
              <span className="rounded-pill bg-concrete px-4 py-2.5 text-[14px] text-graphite">{SALE_STATE_LABEL[item.saleState]}</span>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { buyerOrigin, listings, materialFromQuery } from "@/lib/market/queries";
import { GRADES, MATERIALS, material } from "@/lib/market/catalog";
import { kg } from "@/lib/format";
import { prisma } from "@/lib/db";
import { MATERIAL_PHOTO } from "@/lib/market/overview";
import { ListingCard } from "@/components/market/bits";
import { SortSelect } from "@/components/market/sort-select";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Belanja" };
export const dynamic = "force-dynamic";

type Params = { q?: string; m?: string; k?: string; urut?: string };

function href(base: Params, patch: Partial<Params>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...patch })) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `/cari?${s}` : "/cari";
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  const origin = await buyerOrigin(user?.role === "BUYER" ? user.unitId : null);
  // Kata pencarian seperti "kardus" langsung menjadi saringan jenis.
  const guessed = !sp.m ? materialFromQuery(sp.q) : undefined;
  const m = sp.m ?? guessed;
  const q = guessed ? undefined : sp.q;
  const items = await listings({ q, material: m, grade: sp.k, sort: sp.urut ?? (origin ? "dekat" : undefined) }, origin);
  const totalG = items.reduce((s, i) => s + i.weightG, 0);
  const base: Params = { q: sp.q, m: sp.m, k: sp.k, urut: sp.urut };
  const role = user?.role ?? null;
  const inCart = role === "BUYER" ? new Set((await prisma.cartItem.findMany({ where: { userId: user!.id }, select: { batch: { select: { qrCode: true } } } })).map((c) => c.batch.qrCode)) : new Set<string>();

  const sorts = [
    ...(origin ? [{ value: "dekat", label: "Terdekat" }] : []),
    { value: origin ? "baru" : "", label: "Terbaru" },
    { value: "murah", label: "Termurah per kg" },
    { value: "berat", label: "Terberat" },
  ];

  return (
    <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-3 pt-3 md:px-5 md:pt-5">
      <div className="wash-spring flex flex-col gap-4 rounded-[28px] px-4 py-6 md:rounded-[36px] md:px-8 md:py-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[28px] leading-tight font-semibold text-forest md:text-[36px]" style={{ letterSpacing: "-0.8px" }}>
            {m ? material(m).label : "Semua barang"}
          </h1>
          <p className="text-[15px] text-graphite">
            <span className="num font-semibold text-forest">{items.length} karung</span>, total {kg(totalG, 0)} kg siap dijual. Dibayar di toko sesuai berat saat diambil.
          </p>
        </div>
        <form action="/cari" role="search" className="flex gap-2">
          {sp.m ? <input type="hidden" name="m" value={sp.m} /> : null}
          {sp.k ? <input type="hidden" name="k" value={sp.k} /> : null}
          <label className="relative flex-1">
            <span className="sr-only">Cari barang atau toko</span>
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-5 h-5 w-5 -translate-y-1/2 text-graphite" />
            <input name="q" defaultValue={sp.q} type="search" placeholder="Cari kardus, botol, nama TPS" className="h-13 w-full rounded-pill bg-paper pr-4 pl-13 text-[16px] ring-1 ring-line outline-none placeholder:text-mute focus:ring-2 focus:ring-leaf" />
          </label>
          <button type="submit" className="h-13 shrink-0 cursor-pointer rounded-pill bg-forest px-6 text-[15px] font-medium text-paper hover:bg-leaf">
            Cari
          </button>
        </form>
      </div>
      {q ? (
        <p className="px-1 text-[15px]">
          Hasil untuk “{q}”.{" "}
          <Link href={href(base, { q: undefined })} className="text-leaf underline underline-offset-4">
            Hapus pencarian
          </Link>
        </p>
      ) : null}

      <nav aria-label="Jenis material" className="no-scrollbar -mx-3 overflow-x-auto px-3 md:mx-0 md:px-0">
        <ul className="flex gap-2 pb-1 md:flex-wrap">
          <li>
            <Chip href={href(base, { m: undefined, q: guessed ? undefined : sp.q })} active={!m}>
              Semua jenis
            </Chip>
          </li>
          {MATERIALS.map((x) => (
            <li key={x.code}>
              <Chip href={href(base, { m: x.code, q: guessed ? undefined : sp.q })} active={m === x.code} color={x.color} photo={MATERIAL_PHOTO[x.code]}>
                {x.short}
              </Chip>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Kualitas" className="flex flex-wrap gap-2">
          <Chip href={href(base, { k: undefined })} active={!sp.k} small>
            Semua kualitas
          </Chip>
          {GRADES.map((g) => (
            <Chip key={g.code} href={href(base, { k: g.code })} active={sp.k === g.code} small>
              {g.label}
            </Chip>
          ))}
        </nav>
        <SortSelect options={sorts} value={sp.urut ?? (origin ? "dekat" : "")} />
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl bg-concrete p-8">
          <h2 className="text-xl font-semibold">Belum ada barang yang cocok</h2>
          <p className="text-graphite">Coba jenis atau kualitas lain, atau lihat daftar toko untuk TPS terdekat.</p>
          <Link href="/cari" className="rounded-pill bg-forest px-5 py-3 font-medium text-paper">
            Lihat semua barang
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 pt-2 sm:grid-cols-3 md:gap-x-5 md:gap-y-6 xl:grid-cols-4 2xl:grid-cols-5">
          {items.map((it) => (
            <li key={it.qr} className="flex">
              <ListingCard item={it} cart={{ role, inCart: inCart.has(it.qr) }} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function Chip({ href, active, color, photo, small, children }: { href: string; active: boolean; color?: string; photo?: string; small?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-pill whitespace-nowrap transition-colors",
        small ? "h-9 px-3.5 text-[13px]" : photo ? "h-12 pr-4 pl-1.5 text-[14px]" : "h-12 px-5 text-[14px]",
        active ? "bg-forest text-paper" : "bg-paper text-forest ring-1 ring-line hover:bg-mint-2",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" className="h-9 w-9 rounded-full object-cover" /> : null}
      {color ? <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", active && "ring-2 ring-lime")} style={{ background: color }} /> : null}
      {children}
    </Link>
  );
}

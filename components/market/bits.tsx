import Link from "next/link";
import { Camera, CircleCheck, CircleX, Hourglass, MapPin, PackageCheck, Scale, TriangleAlert, UserCheck } from "lucide-react";
import { QuickAdd } from "./quick-add";
import { cn } from "@/lib/cn";
import { cameraAgrees, gradeLabel, km, material, ORDER_STATUS, type CvTop } from "@/lib/market/catalog";
import { kg, rupiah } from "@/lib/format";
import type { Listing } from "@/lib/market/queries";

/** Titik warna material + nama. Warna tidak pernah berdiri sendiri. */
export function MaterialTag({ code, className, long = false }: { code: string; className?: string; long?: boolean }) {
  const m = material(code);
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: m.color }} />
      {long ? m.label : m.short}
    </span>
  );
}

/** Dua bukti utama sebuah barang: berat dari timbangan IoT, jenis dicek kamera (CV). */
export function VerifyChips({ cvTop, category, className }: { cvTop: CvTop; category: string; className?: string }) {
  const cam = cameraAgrees(cvTop, category);
  return (
    <span className={cn("flex flex-wrap gap-1.5 text-[12px]", className)}>
      <span className="inline-flex items-center gap-1 rounded-pill bg-ok-bg px-2 py-0.5 text-ok">
        <Scale aria-hidden="true" className="h-3.5 w-3.5" /> Ditimbang
      </span>
      {cam.agrees ? (
        <span className="inline-flex items-center gap-1 rounded-pill bg-ok-bg px-2 py-0.5 text-ok">
          <Camera aria-hidden="true" className="h-3.5 w-3.5" /> Dicek kamera
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-pill bg-idle-bg px-2 py-0.5 text-idle">
          <UserCheck aria-hidden="true" className="h-3.5 w-3.5" /> Dipilih operator
        </span>
      )}
    </span>
  );
}

export function Photo({ src, alt, className, sizes }: { src: string | null; alt: string; className?: string; sizes?: string }) {
  if (!src) {
    return (
      <div className={cn("flex items-center justify-center bg-concrete-2 text-sm text-graphite", className)} role="img" aria-label={alt}>
        Belum ada foto
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" decoding="async" sizes={sizes} className={cn("bg-concrete-2 object-cover", className)} />;
}

/** Barang yang dipasang dalam 3 hari terakhir diberi label "Baru". */
const FRESH_MS = 3 * 24 * 3600 * 1000;

/**
 * Kartu barang ala toko daring. Berat dari timbangan jadi stiker bulat di pojok kanan atas yang
 * menyembul keluar kartu; label "Baru" di kiri atas foto; bukti kamera di kiri bawah foto.
 * Pembeli mendapat tombol keranjang di samping harga.
 */
export function ListingCard({ item, showStore = true, cart }: { item: Listing; showStore?: boolean; cart?: { role: string | null; inCart: boolean } }) {
  const m = material(item.category);
  const cam = cameraAgrees(item.cvTop, item.category);
  const w = kg(item.weightG, 1);
  const title = `${m.label} ${w} kg`;
  const isNew = Date.now() - new Date(item.listedAt).getTime() < FRESH_MS;
  return (
    <div className="group relative flex w-full flex-col rounded-[24px] bg-paper p-2 ring-1 ring-line transition-shadow hover:shadow-[0_18px_36px_-20px_rgba(12,52,44,0.5)]">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 -right-2.5 z-20 flex h-[60px] w-[60px] rotate-[8deg] flex-col items-center justify-center rounded-full bg-lime text-forest shadow-[0_10px_20px_-10px_rgba(12,52,44,0.75)] ring-[3px] ring-paper transition-transform duration-300 group-hover:rotate-0 motion-reduce:transition-none"
      >
        <Scale className="h-3 w-3" />
        <span className="num text-[15px] leading-none font-bold tracking-[-0.02em]">{w}</span>
        <span className="text-[10px] leading-tight font-semibold">kg</span>
      </span>
      <div className="relative aspect-square overflow-hidden rounded-[18px] bg-mint-2">
        <Photo src={item.photo} alt={title} className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none" />
        {isNew ? <span className="absolute top-2 left-2 rounded-pill bg-flake-red px-2.5 py-1 text-[12px] font-semibold text-paper shadow-[0_6px_14px_-6px_rgba(217,64,47,0.8)]">Baru</span> : null}
        <span className="glass absolute bottom-2 left-2 flex items-center gap-1.5 rounded-pill py-1 pr-2.5 pl-1 text-[12px] font-medium text-forest">
          <span className={cn("flex h-5 w-5 items-center justify-center rounded-full", cam.agrees ? "bg-leaf text-paper" : "bg-forest/10 text-forest")}>
            {cam.agrees ? <Camera aria-hidden="true" className="h-3 w-3" /> : <UserCheck aria-hidden="true" className="h-3 w-3" />}
          </span>
          {cam.agrees ? "Dicek kamera" : "Dipilih operator"}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 px-1.5 pt-3 pb-1">
        <Link href={`/barang/${item.qr}`} className="text-[15px] leading-snug font-medium text-forest after:absolute after:inset-0 after:rounded-[24px] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-leaf">
          <MaterialTag code={item.category} long />
          <span className="sr-only">, {w} kg dari timbangan</span>
        </Link>
        <p className="text-[13px] text-graphite">Kualitas {gradeLabel(item.grade).toLowerCase()}</p>
        {showStore ? (
          <p className="flex items-center gap-1 text-[12.5px] text-graphite">
            <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-leaf" />
            <span className="truncate">
              {item.store.name}
              {item.distanceKm !== null ? `, ${km(item.distanceKm)}` : ""}
            </span>
          </p>
        ) : null}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="min-w-0">
            <p className="num text-[18px] leading-tight font-bold text-forest">{rupiah(item.total)}</p>
            <p className="num text-[12.5px] text-graphite">{rupiah(item.pricePerKg)}/kg</p>
          </div>
          {cart?.role === "BUYER" ? <QuickAdd qr={item.qr} label={title} inCart={cart.inCart} className="relative z-10 shrink-0" /> : null}
        </div>
      </div>
    </div>
  );
}

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={cn("num", className)}>{rupiah(value)}</span>;
}

const ORDER_TONE: Record<string, string> = {
  warn: "bg-warn-bg text-warn",
  ok: "bg-ok-bg text-ok",
  idle: "bg-idle-bg text-idle",
  bad: "bg-bad-bg text-bad",
};

/** Status pesanan selalu ikon + teks. */
export function OrderBadge({ status, className }: { status: string; className?: string }) {
  const s = ORDER_STATUS[status] ?? { label: status, tone: "idle" as const };
  const Icon = status === "MENUNGGU" ? Hourglass : status === "DISIAPKAN" ? PackageCheck : status === "SELESAI" ? CircleCheck : CircleX;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-[13px] font-medium whitespace-nowrap", ORDER_TONE[s.tone], className)}>
      <Icon aria-hidden="true" className="h-4 w-4" /> {s.label}
    </span>
  );
}

/** Hasil timbang ulang: sesuai bila selisih dalam toleransi material. */
export function WeighDelta({ listedG, finalG, toleranceBp }: { listedG: number; finalG: number; toleranceBp: number }) {
  const d = finalG - listedG;
  const bp = listedG ? Math.round((Math.abs(d) * 10_000) / listedG) : 0;
  const ok = bp <= toleranceBp;
  const pctTxt = (bp / 100).toLocaleString("id-ID", { maximumFractionDigits: 1 });
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[12px] font-medium", ok ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn")}>
      {ok ? <CircleCheck aria-hidden="true" className="h-3.5 w-3.5" /> : <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" />}
      {ok ? "Sesuai" : "Berbeda"} {d === 0 ? "" : `${d > 0 ? "+" : "−"}${pctTxt}%`}
    </span>
  );
}

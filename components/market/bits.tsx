import Link from "next/link";
import { Camera, CircleCheck, CircleX, Hourglass, PackageCheck, Scale, TriangleAlert, UserCheck } from "lucide-react";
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

/** Kartu barang ala katalog toko daring: foto, jenis, berat, harga, lokasi. */
export function ListingCard({ item, showStore = true }: { item: Listing; showStore?: boolean }) {
  const m = material(item.category);
  return (
    <Link href={`/barang/${item.qr}`} className="group flex flex-col overflow-hidden rounded-2xl bg-paper ring-1 ring-line transition-shadow hover:shadow-[0_6px_24px_rgba(12,52,44,0.10)] focus-visible:ring-2 focus-visible:ring-ink">
      <div className="relative aspect-[4/3] overflow-hidden">
        <Photo src={item.photo} alt={`${m.label} ${kg(item.weightG, 1)} kg`} className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none" />
        <span className="num absolute bottom-2 left-2 rounded-pill bg-ink/90 px-2.5 py-1 text-[13px] font-semibold text-paper">{kg(item.weightG, 1)} kg</span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <MaterialTag code={item.category} long className="text-[14px] font-medium" />
        <p className="text-[13px] text-graphite">Kualitas {gradeLabel(item.grade).toLowerCase()}</p>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="num text-[17px] font-semibold">{rupiah(item.total)}</span>
          <span className="num text-[13px] text-graphite">{rupiah(item.pricePerKg)} per kg</span>
        </p>
        {showStore ? (
          <p className="truncate text-[13px] text-graphite">
            {item.store.name}
            {item.distanceKm !== null ? `, ${km(item.distanceKm)}` : ""}
          </p>
        ) : null}
        <VerifyChips cvTop={item.cvTop} category={item.category} className="mt-auto pt-1" />
      </div>
    </Link>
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

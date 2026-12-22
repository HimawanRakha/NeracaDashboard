import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { dateTime, kg, rupiah } from "@/lib/format";
import { gradeLabel } from "@/lib/market/catalog";
import type { OrderView } from "@/lib/market/queries";
import { MaterialTag, Photo, WeighDelta } from "./bits";

/** Empat langkah pesanan; urutan memang berurutan, jadi diberi nomor. */
export function OrderSteps({ o }: { o: OrderView }) {
  const steps = [
    { label: "Dipesan", at: o.createdAt },
    { label: "Dikonfirmasi TPS", at: o.acceptedAt },
    { label: "Ditimbang ulang di kasir", at: o.items.some((i) => i.weighedAt) ? o.items.map((i) => i.weighedAt).filter(Boolean).sort()[0] : null },
    { label: "Selesai", at: o.completedAt },
  ];
  if (o.status === "DIBATALKAN") {
    return (
      <p className="rounded-2xl bg-bad-bg px-4 py-3 text-[15px] text-bad">
        Dibatalkan {dateTime(o.cancelledAt)}
        {o.cancelReason ? `. Alasan: ${o.cancelReason}` : ""}
      </p>
    );
  }
  return (
    <ol className="grid grid-cols-4 gap-2">
      {steps.map((s, i) => {
        const done = Boolean(s.at);
        return (
          <li key={s.label} className="flex flex-col gap-2">
            <span className={cn("h-1.5 rounded-pill", done ? "bg-ink" : "bg-concrete-2")} aria-hidden="true" />
            <span className={cn("flex items-start gap-1.5 text-[13px] leading-snug", done ? "text-ink" : "text-mute")}>
              {done ? <Check aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" /> : <span className="num shrink-0">{i + 1}.</span>}
              <span>
                {s.label}
                {s.at ? <span className="block text-[12px] text-graphite">{dateTime(s.at).replace(" WIB", "")}</span> : null}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Daftar barang pesanan bergaya struk: berat di toko, berat saat diambil, dan nilainya. */
export function OrderLines({ o, tolerance }: { o: OrderView; tolerance: Record<string, number> }) {
  return (
    <div className="overflow-hidden rounded-3xl ring-1 ring-line">
      <ul className="divide-y divide-dashed divide-line">
        {o.items.map((i) => (
          <li key={i.qr} className="flex items-center gap-3 px-4 py-3">
            <Photo src={i.photo} alt="" className="h-14 w-16 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <MaterialTag code={i.category} long className="text-[15px] font-medium" />
              <span className="text-[13px] text-graphite">
                {i.qr}, {gradeLabel(i.grade).toLowerCase()}, {rupiah(i.pricePerKg)} per kg
              </span>
              <span className="num flex flex-wrap items-center gap-2 text-[13px]">
                Di toko {kg(i.listedWeightG, 2)} kg
                {i.finalWeightG !== null ? (
                  <>
                    <span className="text-graphite">→ diambil {kg(i.finalWeightG, 2)} kg</span>
                    <WeighDelta listedG={i.listedWeightG} finalG={i.finalWeightG} toleranceBp={tolerance[i.category] ?? 300} />
                  </>
                ) : null}
              </span>
            </div>
            <span className="num shrink-0 text-right text-[16px] font-semibold">{rupiah(i.final ?? i.estimate)}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-3 border-t border-line bg-concrete/60 px-4 py-4">
        <span className="text-[15px]">
          {o.final !== null ? "Total dibayar" : "Perkiraan total"}{" "}
          <span className="num text-graphite">({kg(o.finalWeightG ?? o.listedWeightG, 2)} kg)</span>
        </span>
        <span className="num text-[24px] font-semibold">{rupiah(o.final ?? o.estimate)}</span>
      </div>
    </div>
  );
}

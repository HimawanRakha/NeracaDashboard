import type { DepositView } from "@/lib/deposits";
import { dateTime, kg, rupiah } from "@/lib/format";
import { PAY_LABEL } from "@/lib/labels";
import { cn } from "@/lib/cn";

type Struk = Omit<DepositView, "at" | "voidedAt"> & { at: Date | string; voidedAt: Date | string | null };

/** Struk setoran. Bentuknya sama di layar dan di kertas 80 mm. */
export function Receipt({ d, savingsRp, className }: { d: Struk; savingsRp?: number | null; className?: string }) {
  const typed = d.lines.some((l) => l.weightSource !== "TIMBANGAN");
  return (
    <article className={cn("text-[14.5px] leading-snug", className)}>
      <div className="text-center"><p className="text-[17px] font-bold tracking-[-0.02em]">{d.unit.name}</p><p className="mx-auto max-w-[32ch] text-slate">{d.unit.address}</p></div>
      <dl className="mt-4 flex flex-col gap-1 border-y border-dashed border-line-strong py-3">
        {([["Struk", d.code], ["Waktu", dateTime(d.at)], ...(d.customer ? [["Nasabah", `${d.customer.name} (${d.customer.number})`]] : []), ...(d.sourceLabel ? [["Asal", d.sourceLabel]] : []), ...(d.importCode ? [["Impor", d.importCode]] : [])] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-slate">{k}</dt><dd className="num text-right font-semibold">{v}</dd></div>)}
      </dl>
      <ul className="flex flex-col gap-2.5 py-3.5">
        {d.lines.map((l) => (
          <li key={l.id} className="num">
            <p className="flex justify-between gap-4 font-semibold"><span>{l.name}</span><span>{l.valueRp ? rupiah(l.valueRp) : `${kg(l.weightG)} kg`}</span></p>
            <p className="text-slate">{l.valueRp ? `${kg(l.weightG)} kg × ${rupiah(l.priceRp)}` : null}{l.weightSource !== "TIMBANGAN" ? `${l.valueRp ? " " : ""}(diketik)` : ""}</p>
          </li>
        ))}
      </ul>
      <div className="num flex items-baseline justify-between border-t border-dashed border-line-strong pt-3"><span className="font-semibold">{kg(d.totalG)} kg</span>{d.totalRp ? <span className="text-[22px] font-bold tracking-[-0.03em]">{rupiah(d.totalRp)}</span> : null}</div>
      <p className="num flex justify-between pt-1.5 text-slate"><span>{PAY_LABEL[d.payMode]}</span>{d.payMode === "TABUNGAN" && d.customer ? <span>Saldo {rupiah(savingsRp ?? d.customer.savingsRp)}</span> : null}</p>
      <p className="pt-4 text-center text-[13px] text-slate">{typed ? "Berat dari timbangan, kecuali yang ditandai diketik." : "Semua berat dari timbangan terhubung."}</p>
      {d.voidedAt ? <p className="mt-3 rounded-xl border-2 border-red py-1.5 text-center font-bold text-red">DIBATALKAN: {d.voidReason}</p> : null}
    </article>
  );
}

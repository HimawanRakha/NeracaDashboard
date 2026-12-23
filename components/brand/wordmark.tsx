import { cn } from "@/lib/cn";

/**
 * Wordmark CycleSale: tanda logo (dua panah daur ulang yang mengunci label harga berdaun) lalu nama
 * dua warna, "Cycle" hijau tua dan "Sale" hijau. Warna diambil dari berkas logo.
 * `inverted` untuk latar hijau tua: tanda diberi alas putih agar panah hijau tuanya tetap terlihat.
 */
export function Wordmark({ className, inverted = false, mark = true }: { className?: string; inverted?: boolean; mark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-[0.42em] text-[22px] leading-none", className)}>
      {mark ? (
        <span className={cn("inline-flex shrink-0 items-center justify-center", inverted && "rounded-[0.42em] bg-paper px-[0.2em] py-[0.16em]")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/cyclesale-mark.png" alt="" width={400} height={257} className={cn("w-auto", inverted ? "h-[1.2em]" : "h-[1.4em]")} />
        </span>
      ) : null}
      <span className="font-bold tracking-[-0.025em]">
        <span className={inverted ? "text-paper" : "text-[#0f4d4c]"}>Cycle</span>
        <span className={inverted ? "text-[#5ad99c]" : "text-[#04b46c]"}>Sale</span>
      </span>
    </span>
  );
}

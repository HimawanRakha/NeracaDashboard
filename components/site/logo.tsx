import Image from "next/image";
import { cn } from "@/lib/cn";

export function Logo({ className, light, compact }: { className?: string; light?: boolean; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[21px] font-bold tracking-[-0.045em]", light ? "text-white" : "text-pine", className)}>
      <Image src="/brand/cyclesale-mark.png" alt="" width={400} height={257} className={cn("h-6 w-auto", light && "brightness-0 invert")} priority />
      {compact ? <span className="sr-only">CycleSale</span> : <span>Cycle<span className={light ? "text-lime" : "text-leaf"}>Sale</span></span>}
    </span>
  );
}
